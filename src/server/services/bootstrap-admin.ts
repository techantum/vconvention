import { and, eq, isNull } from "drizzle-orm";
import { getServerEnv } from "@/config/env";
import { auth } from "@/lib/auth/auth";
import { db } from "@/lib/db/client";
import { roles, userHotelRoles } from "@/lib/db/domain-schema";
import { bootstrapAdminSchema } from "@/lib/validations/auth";
import { writeAuditLog } from "@/server/services/audit-service";
import {
  assertNoOtherSuperAdminAssignment,
  lockSuperAdminAssignmentChanges,
} from "@/server/services/super-admin-guard";

export async function bootstrapSuperAdmin() {
  const env = getServerEnv();
  if (env.NODE_ENV === "production") {
    throw new Error("Administrator bootstrap is disabled in production.");
  }

  const parsed = bootstrapAdminSchema.safeParse({
    email: env.BOOTSTRAP_ADMIN_EMAIL,
    password: env.BOOTSTRAP_ADMIN_PASSWORD,
  });
  if (!parsed.success) {
    throw new Error("Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD before seeding.");
  }

  const email = parsed.data.email.toLowerCase();
  const context = await auth.$context;
  const existing = await context.internalAdapter.findUserByEmail(email);
  let userId = existing?.user.id;
  let created = false;

  if (!userId) {
    const passwordHash = await context.password.hash(parsed.data.password);
    const createdUser = await context.internalAdapter.createUser(
      {
        email,
        name: "Super Admin",
        emailVerified: true,
        status: "active",
      },
      { method: "admin" },
    );
    await context.internalAdapter.linkAccount({
      userId: createdUser.id,
      accountId: createdUser.id,
      providerId: "credential",
      password: passwordHash,
    });
    userId = createdUser.id;
    created = true;
  }

  const [role] = await db.select().from(roles).where(eq(roles.key, "super_admin")).limit(1);
  if (!role) {
    throw new Error("Super Admin role is missing. Seed roles before bootstrapping the administrator.");
  }

  await db.transaction(async (tx) => {
    await tx
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.id, role.id))
      .for("update");
    await lockSuperAdminAssignmentChanges(tx);
    await assertNoOtherSuperAdminAssignment(tx, userId);

    const [assignment] = await tx
      .select({ id: userHotelRoles.id })
      .from(userHotelRoles)
      .where(
        and(
          eq(userHotelRoles.userId, userId),
          eq(userHotelRoles.roleId, role.id),
          isNull(userHotelRoles.hotelId),
        ),
      )
      .limit(1);

    if (!assignment) {
      await tx.insert(userHotelRoles).values({
        userId,
        roleId: role.id,
        hotelId: null,
      });
    }
  });

  if (created) {
    await writeAuditLog({
      userId,
      action: "auth.admin_bootstrapped",
      entityType: "user",
      entityId: userId,
      metadata: { email },
    });
  }

  return { userId, created };
}

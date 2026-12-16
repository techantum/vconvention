import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { roles, userHotelRoles } from "@/lib/db/domain-schema";
import { AppError } from "@/lib/utils/api";

type ManagementTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function lockSuperAdminAssignmentChanges(tx: ManagementTransaction) {
  await tx.execute(sql`select pg_advisory_xact_lock(675390)`);
}

export function assertSuperAdminIsGlobal(
  role: { key: string; isGlobal: boolean },
  hotelId: string | null,
) {
  if (role.key === "super_admin" && (!role.isGlobal || hotelId !== null)) {
    throw new AppError(
      400,
      "SUPER_ADMIN_MUST_BE_GLOBAL",
      "The Super Admin role must be global and apply to all hotels.",
    );
  }
}

export async function assertNoOtherSuperAdminAssignment(
  tx: ManagementTransaction,
  userId: string,
) {
  const [existingAssignment] = await tx
    .select({ id: userHotelRoles.id })
    .from(userHotelRoles)
    .innerJoin(roles, eq(roles.id, userHotelRoles.roleId))
    .where(and(eq(roles.key, "super_admin"), ne(userHotelRoles.userId, userId)))
    .limit(1);

  if (existingAssignment) {
    throw new AppError(
      409,
      "SUPER_ADMIN_ALREADY_ASSIGNED",
      "Only one global Super Admin account is allowed.",
    );
  }
}

import { eq } from "drizzle-orm";
import { getServerEnv } from "@/config/env";
import { closePool, db } from "@/lib/db/client";
import { hotels, permissions, rolePermissions, roles } from "@/lib/db/domain-schema";
import { allPermissionDefinitions, SYSTEM_ROLES } from "@/lib/permissions/catalog";
import { sanitizeErrorMessage } from "@/lib/utils/redact";
import { bootstrapSuperAdmin } from "@/server/services/bootstrap-admin";
import { ensureBrandingSettings } from "@/server/repositories/branding-repository";

async function seedFoundation() {
  const definitions = allPermissionDefinitions();
  const createdSystemRoleKeys = new Set<string>();

  await db.transaction(async (tx) => {
    await tx
      .insert(hotels)
      .values({
        name: "VCONVENTION Sample Hotel",
        code: "VCH-DEMO",
        email: "hotel@vconvention.local",
        phone: "+91-0000000000",
        address: "Development address",
        status: "active",
      })
      .onConflictDoNothing({ target: hotels.code });

    await tx
      .insert(permissions)
      .values(
        definitions.map((item) => ({
          key: item.key,
          resource: item.resource,
          action: item.action,
          description: item.description,
        })),
      )
      .onConflictDoNothing({ target: permissions.key });

    for (const role of SYSTEM_ROLES) {
      const [createdRole] = await tx
        .insert(roles)
        .values({
          key: role.key,
          name: role.name,
          description: role.description,
          kind: role.kind,
          isGlobal: role.isGlobal,
        })
        .onConflictDoNothing({ target: roles.key })
        .returning({ id: roles.id });
      if (createdRole) createdSystemRoleKeys.add(role.key);
    }

    const storedRoles = await tx.select().from(roles);
    const storedPermissions = await tx.select().from(permissions);
    const permissionIdByKey = new Map(storedPermissions.map((item) => [item.key, item.id]));

    for (const role of SYSTEM_ROLES) {
      if (!createdSystemRoleKeys.has(role.key)) continue;
      const stored = storedRoles.find((item) => item.key === role.key);
      if (!stored) throw new Error(`Role ${role.key} was not created.`);

      const keys =
        role.permissions === "all" ? definitions.map((item) => item.key) : [...role.permissions];
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, stored.id));
      await tx.insert(rolePermissions).values(
        keys.map((key) => {
          const permissionId = permissionIdByKey.get(key);
          if (!permissionId) throw new Error(`Permission ${key} was not created.`);
          return { roleId: stored.id, permissionId };
        }),
      );
    }
  });
}

async function main() {
  const env = getServerEnv();
  if (env.NODE_ENV === "production") {
    throw new Error("Database seeding is disabled in production.");
  }

  await seedFoundation();
  await ensureBrandingSettings();
  const admin = await bootstrapSuperAdmin();
  console.log(admin.created ? "Super Admin created." : "Super Admin already exists.");
}

main()
  .catch((error: unknown) => {
    console.error(sanitizeErrorMessage(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });

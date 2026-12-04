import { and, eq } from "drizzle-orm";
import { getServerEnv } from "@/config/env";
import { closePool, db } from "@/lib/db/client";
import {
  hotels,
  permissions,
  rolePermissions,
  roles,
  roomCategories,
  rooms,
  roomStatusHistory,
} from "@/lib/db/domain-schema";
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

    // Seed baseline M02 Room Categories & M03 Room Inventory for the demo hotel (idempotent)
    const [demoHotel] = await tx
      .select({ id: hotels.id })
      .from(hotels)
      .where(eq(hotels.code, "VCH-DEMO"))
      .limit(1);

    if (demoHotel) {
      let storedCategories = await tx
        .select({
          id: roomCategories.id,
          code: roomCategories.code,
          name: roomCategories.name,
          status: roomCategories.status,
        })
        .from(roomCategories)
        .where(eq(roomCategories.hotelId, demoHotel.id));

      if (storedCategories.length === 0) {
        const defaultCategories = [
          {
            code: "CAT-STD",
            name: "Standard",
            roomAreaSqft: 280,
            beddingConfiguration: "1 Queen Bed",
            baseRate: "3800.00",
            maxAdults: 2,
            maxChildren: 1,
          },
          {
            code: "CAT-DLX",
            name: "Deluxe",
            roomAreaSqft: 360,
            beddingConfiguration: "1 King Bed",
            baseRate: "6000.00",
            maxAdults: 2,
            maxChildren: 2,
          },
          {
            code: "CAT-STE",
            name: "Suite",
            roomAreaSqft: 560,
            beddingConfiguration: "1 King Bed + Sofa",
            baseRate: "9500.00",
            maxAdults: 3,
            maxChildren: 2,
          },
          {
            code: "CAT-VID",
            name: "Vididhillu",
            roomAreaSqft: 480,
            beddingConfiguration: "2 Queen Beds",
            baseRate: "7900.00",
            maxAdults: 4,
            maxChildren: 2,
          },
        ];

        await tx
          .insert(roomCategories)
          .values(
            defaultCategories.map((cat) => ({
              hotelId: demoHotel.id,
              ...cat,
              status: "active" as const,
            })),
          )
          .onConflictDoNothing({
            target: [roomCategories.hotelId, roomCategories.code],
          });

        storedCategories = await tx
          .select({
            id: roomCategories.id,
            code: roomCategories.code,
            name: roomCategories.name,
            status: roomCategories.status,
          })
          .from(roomCategories)
          .where(eq(roomCategories.hotelId, demoHotel.id));
      }

      const activeCategories = storedCategories.filter((c) => c.status === "active");
      const fallbackCategoryId = activeCategories[0]?.id ?? storedCategories[0]?.id;
      const findCategoryId = (name: string) =>
        activeCategories.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id ??
        storedCategories.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id ??
        fallbackCategoryId;

      const starterRooms: Array<{
        roomNumber: string;
        categoryName: string;
        floor: string;
        location: string;
        description: string;
        status: "available" | "reserved" | "occupied" | "cleaning" | "maintenance";
      }> = [
        {
          roomNumber: "101",
          categoryName: "Standard",
          floor: "1st Floor",
          location: "East Wing • Courtyard",
          description: "Standard twin room near main lobby.",
          status: "available",
        },
        {
          roomNumber: "102",
          categoryName: "Standard",
          floor: "1st Floor",
          location: "East Wing • Courtyard",
          description: "Standard queen room with balcony.",
          status: "occupied",
        },
        {
          roomNumber: "201",
          categoryName: "Deluxe",
          floor: "2nd Floor",
          location: "North Wing • City View",
          description: "Deluxe king room with work desk.",
          status: "available",
        },
        {
          roomNumber: "205",
          categoryName: "Deluxe",
          floor: "2nd Floor",
          location: "North Wing • City View",
          description: "Corner deluxe room with panoramic window.",
          status: "reserved",
        },
        {
          roomNumber: "304",
          categoryName: "Vididhillu",
          floor: "3rd Floor",
          location: "Heritage Block • Garden",
          description: "Vididhillu heritage room for wedding guests.",
          status: "cleaning",
        },
        {
          roomNumber: "402",
          categoryName: "Suite",
          floor: "4th Floor",
          location: "Executive Wing • Pool View",
          description: "Executive suite with dining lounge.",
          status: "available",
        },
      ];

      for (const roomDef of starterRooms) {
        const categoryId = findCategoryId(roomDef.categoryName);
        if (!categoryId) continue;

        const existing = await tx
          .select({ id: rooms.id })
          .from(rooms)
          .where(and(eq(rooms.hotelId, demoHotel.id), eq(rooms.roomNumber, roomDef.roomNumber)))
          .limit(1);

        if (existing.length > 0) continue;

        const [inserted] = await tx
          .insert(rooms)
          .values({
            hotelId: demoHotel.id,
            categoryId,
            roomNumber: roomDef.roomNumber,
            floor: roomDef.floor,
            location: roomDef.location,
            description: roomDef.description,
            status: roomDef.status,
          })
          .returning({ id: rooms.id });

        if (inserted) {
          await tx.insert(roomStatusHistory).values({
            hotelId: demoHotel.id,
            roomId: inserted.id,
            previousStatus: null,
            newStatus: roomDef.status,
            reason: "Initial inventory seed",
            source: "seed",
          });
        }
      }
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

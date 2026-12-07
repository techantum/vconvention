import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { dropdownGroups, dropdownOptions } from "@/lib/db/domain-schema";
import { apiSuccess, AppError, toErrorResponse } from "@/lib/utils/api";

const ITEM_TYPE_KEY = "item_type";

async function ensureItemTypeGroup() {
  const [existing] = await db
    .select()
    .from(dropdownGroups)
    .where(eq(dropdownGroups.key, ITEM_TYPE_KEY))
    .limit(1);

  if (existing) return existing;

  const [created] = await db
    .insert(dropdownGroups)
    .values({
      key: ITEM_TYPE_KEY,
      name: "Item Type",
      description: "Item types selectable in Add / Edit Asset & Amenity.",
      isActive: true,
    })
    .onConflictDoNothing({ target: dropdownGroups.key })
    .returning();

  const group =
    created ??
    (
      await db
        .select()
        .from(dropdownGroups)
        .where(eq(dropdownGroups.key, ITEM_TYPE_KEY))
        .limit(1)
    )[0];

  if (!group) {
    throw new AppError(500, "DROPDOWN_INIT_FAILED", "Could not initialize Item Type dropdown.");
  }

  const existingOptions = await db
    .select({ id: dropdownOptions.id })
    .from(dropdownOptions)
    .where(eq(dropdownOptions.groupId, group.id))
    .limit(1);

  if (existingOptions.length === 0) {
    await db
      .insert(dropdownOptions)
      .values([
        {
          groupId: group.id,
          label: "Guest Amenity",
          value: "amenity",
          sortOrder: 1,
          isActive: true,
        },
        {
          groupId: group.id,
          label: "Room Hardware / Fixed Asset",
          value: "asset",
          sortOrder: 2,
          isActive: true,
        },
      ])
      .onConflictDoNothing();
  }

  return group;
}

const createOptionSchema = z.object({
  groupId: z.uuid().optional(),
  label: z.string().trim().min(1, "Option name is required.").max(100),
  itemType: z.enum(["Asset", "Amenity"]).optional(),
  value: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .transform((v) => v.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, ""))
    .optional(),
  status: z.enum(["Active", "Inactive"]).default("Active"),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

export async function GET(request: Request) {
  try {
    await requireSession(request.headers);
    const group = await ensureItemTypeGroup();
    const url = new URL(request.url);
    const activeOnly = url.searchParams.get("activeOnly") === "true";

    const rows = await db
      .select()
      .from(dropdownOptions)
      .where(eq(dropdownOptions.groupId, group.id))
      .orderBy(asc(dropdownOptions.sortOrder), asc(dropdownOptions.label));

    const options = rows
      .filter((row) => (activeOnly ? row.isActive : true))
      .map((row) => ({
        id: row.id,
        label: row.label,
        value: row.value,
        itemType: row.itemType ?? "",
        description: "",
        status: row.isActive ? ("Active" as const) : ("Inactive" as const),
        sortOrder: row.sortOrder,
      }));

    return apiSuccess({
      categories: [
        {
          id: group.id,
          name: group.name,
          key: group.key,
          module: "Room Assets & Amenities",
          description: group.description ?? "",
          options,
        },
      ],
      options,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireSession(request.headers);
    const group = await ensureItemTypeGroup();
    const body = createOptionSchema.parse(await request.json());

    const resolvedValue =
      body.value ||
      body.label
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");

    if (!resolvedValue) {
      throw new AppError(400, "INVALID_VALUE", "Option value is invalid.");
    }

    const existing = await db
      .select({ id: dropdownOptions.id, value: dropdownOptions.value })
      .from(dropdownOptions)
      .where(eq(dropdownOptions.groupId, group.id));

    if (existing.some((opt) => opt.value.toLowerCase() === resolvedValue.toLowerCase())) {
      throw new AppError(409, "OPTION_EXISTS", "An option with this value already exists.");
    }

    const [created] = await db
      .insert(dropdownOptions)
      .values({
        groupId: group.id,
        label: body.label,
        value: resolvedValue,
        itemType: body.itemType ?? null,
        sortOrder: body.sortOrder ?? existing.length + 1,
        isActive: body.status === "Active",
      })
      .returning();

    return apiSuccess(
      {
        option: {
          id: created.id,
          label: created.label,
          value: created.value,
          itemType: created.itemType ?? "",
          description: "",
          status: created.isActive ? ("Active" as const) : ("Inactive" as const),
          sortOrder: created.sortOrder,
        },
      },
      201,
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

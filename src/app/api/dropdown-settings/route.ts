import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { dropdownGroups, dropdownOptions } from "@/lib/db/domain-schema";
import { apiSuccess, AppError, toErrorResponse } from "@/lib/utils/api";

const ITEM_TYPE_KEY = "item_type";
const INSPECTION_TYPE_KEY = "inspection_type";

async function ensureGroup(
  key: string,
  name: string,
  description: string,
  defaults: Array<{ label: string; value: string; sortOrder: number }>,
) {
  const [existing] = await db
    .select()
    .from(dropdownGroups)
    .where(eq(dropdownGroups.key, key))
    .limit(1);

  if (existing) return existing;

  const [created] = await db
    .insert(dropdownGroups)
    .values({
      key,
      name,
      description,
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
        .where(eq(dropdownGroups.key, key))
        .limit(1)
    )[0];

  if (!group) {
    throw new AppError(500, "DROPDOWN_INIT_FAILED", `Could not initialize ${name} dropdown.`);
  }

  const existingOptions = await db
    .select({ id: dropdownOptions.id })
    .from(dropdownOptions)
    .where(eq(dropdownOptions.groupId, group.id))
    .limit(1);

  if (existingOptions.length === 0 && defaults.length > 0) {
    await db
      .insert(dropdownOptions)
      .values(
        defaults.map((d) => ({
          groupId: group.id,
          label: d.label,
          value: d.value,
          sortOrder: d.sortOrder,
          isActive: true,
        })),
      )
      .onConflictDoNothing();
  }

  return group;
}

async function ensureDefaultGroups() {
  const [itemTypeGroup, inspectionTypeGroup] = await Promise.all([
    ensureGroup(
      ITEM_TYPE_KEY,
      "Item Type",
      "Item types selectable in Add / Edit Asset & Amenity.",
      [
        { label: "Guest Amenity", value: "amenity", sortOrder: 1 },
        { label: "Room Hardware / Fixed Asset", value: "asset", sortOrder: 2 },
      ],
    ),
    ensureGroup(
      INSPECTION_TYPE_KEY,
      "Inspection Type",
      "Inspection types selectable in Schedule / Edit Inspection.",
      [
        { label: "Check-in Readiness", value: "check_in_readiness", sortOrder: 1 },
        { label: "Checkout Audit", value: "checkout_audit", sortOrder: 2 },
        { label: "Routine Inspection", value: "routine_inspection", sortOrder: 3 },
        { label: "Maintenance Clearance", value: "maintenance_clearance", sortOrder: 4 },
      ],
    ),
  ]);
  return { itemTypeGroup, inspectionTypeGroup };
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
    const { itemTypeGroup, inspectionTypeGroup } = await ensureDefaultGroups();
    const url = new URL(request.url);
    const activeOnly = url.searchParams.get("activeOnly") === "true";
    const keyParam = url.searchParams.get("key") ?? ITEM_TYPE_KEY;

    const groups = [itemTypeGroup, inspectionTypeGroup];
    const allRows = await db
      .select()
      .from(dropdownOptions)
      .orderBy(asc(dropdownOptions.sortOrder), asc(dropdownOptions.label));

    const mapOption = (row: (typeof allRows)[number]) => ({
      id: row.id,
      label: row.label,
      value: row.value,
      itemType: row.itemType ?? "",
      description: "",
      status: row.isActive ? ("Active" as const) : ("Inactive" as const),
      sortOrder: row.sortOrder,
    });

    const categories = groups.map((g) => ({
      id: g.id,
      name: g.name,
      key: g.key,
      module: g.key === INSPECTION_TYPE_KEY ? "Room Operations" : "Room Assets & Amenities",
      description: g.description ?? "",
      options: allRows
        .filter((row) => row.groupId === g.id && (activeOnly ? row.isActive : true))
        .map(mapOption),
    }));

    const targetGroup =
      categories.find((c) => c.key === keyParam) ?? categories[0];

    return apiSuccess({
      categories,
      options: targetGroup?.options ?? [],
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireSession(request.headers);
    const { itemTypeGroup } = await ensureDefaultGroups();
    const body = createOptionSchema.parse(await request.json());

    let targetGroupId = itemTypeGroup.id;
    if (body.groupId) {
      const [requestedGroup] = await db
        .select({ id: dropdownGroups.id })
        .from(dropdownGroups)
        .where(eq(dropdownGroups.id, body.groupId))
        .limit(1);
      if (!requestedGroup) {
        throw new AppError(404, "GROUP_NOT_FOUND", "Dropdown category not found.");
      }
      targetGroupId = requestedGroup.id;
    }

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
      .where(eq(dropdownOptions.groupId, targetGroupId));

    if (existing.some((opt) => opt.value.toLowerCase() === resolvedValue.toLowerCase())) {
      throw new AppError(409, "OPTION_EXISTS", "An option with this value already exists.");
    }

    const [created] = await db
      .insert(dropdownOptions)
      .values({
        groupId: targetGroupId,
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

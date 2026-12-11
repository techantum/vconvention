import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { dropdownOptions, roomAssetsAmenities } from "@/lib/db/domain-schema";
import { apiSuccess, AppError, toErrorResponse } from "@/lib/utils/api";
import { requireRoutePermission } from "@/server/services/route-permission";

const updateItemSchema = z
  .object({
    hotelId: z.uuid().nullable().optional(),
    itemTypeId: z.uuid().optional(),
    kind: z.enum(["Asset", "Amenity"]).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    description: z
      .string()
      .trim()
      .max(500, "Description must be 500 characters or fewer.")
      .nullable()
      .optional()
      .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
    skuPrefix: z
      .string()
      .trim()
      .max(40)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    expectedQuantity: z.number().int().min(1, "Expected quantity must be at least 1.").max(1000).optional(),
    replacementCost: z.number().int().min(0).max(10_000_000).nullable().optional(),
    roomCategories: z.array(z.string().trim().min(1)).optional(),
    isMandatory: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided.");

export async function PATCH(request: Request, context: { params: Promise<{ itemId: string }> }) {
  try {
    const { itemId } = await context.params;
    const validId = z.uuid().parse(itemId);
    const body = updateItemSchema.parse(await request.json());

    const [existing] = await db
      .select({ id: roomAssetsAmenities.id, hotelId: roomAssetsAmenities.hotelId })
      .from(roomAssetsAmenities)
      .where(eq(roomAssetsAmenities.id, validId))
      .limit(1);

    if (!existing) {
      throw new AppError(404, "ITEM_NOT_FOUND", "Asset or amenity not found.");
    }

    const updatePermissions = ["room_assets_amenities.update", "room_operations_audits.update"];
    await requireRoutePermission(request.headers, updatePermissions, existing.hotelId ?? null);

    if (body.hotelId !== undefined && body.hotelId !== existing.hotelId) {
      await requireRoutePermission(request.headers, updatePermissions, body.hotelId ?? null);
    }

    let itemTypeFields: { itemTypeId: string; itemTypeLabel: string; kind: string } | undefined;
    if (body.itemTypeId) {
      const [option] = await db
        .select()
        .from(dropdownOptions)
        .where(eq(dropdownOptions.id, body.itemTypeId))
        .limit(1);
      if (!option) {
        throw new AppError(400, "INVALID_ITEM_TYPE", "Selected item type was not found.");
      }
      itemTypeFields = {
        itemTypeId: option.id,
        itemTypeLabel: option.label,
        kind: body.kind ?? (option.itemType || (option.value === "asset" ? "Asset" : "Amenity")),
      };
    }

    const [updated] = await db
      .update(roomAssetsAmenities)
      .set({
        ...(body.hotelId !== undefined ? { hotelId: body.hotelId } : {}),
        ...(itemTypeFields ?? (body.kind ? { kind: body.kind } : {})),
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.skuPrefix !== undefined ? { skuPrefix: body.skuPrefix } : {}),
        ...(body.expectedQuantity !== undefined ? { expectedQuantity: body.expectedQuantity } : {}),
        ...(body.replacementCost !== undefined ? { replacementCost: body.replacementCost } : {}),
        ...(body.roomCategories !== undefined ? { roomCategories: body.roomCategories } : {}),
        ...(body.isMandatory !== undefined ? { isMandatory: body.isMandatory } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(roomAssetsAmenities.id, validId))
      .returning();

    if (!updated) {
      throw new AppError(404, "ITEM_NOT_FOUND", "Asset or amenity not found.");
    }

    return apiSuccess({ item: updated });
  } catch (error) {
    return toErrorResponse(error);
  }
}

import { asc, eq, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { dropdownOptions, roomAssetsAmenities } from "@/lib/db/domain-schema";
import { apiSuccess, AppError, toErrorResponse } from "@/lib/utils/api";
import { requireRoutePermission } from "@/server/services/route-permission";

const createItemSchema = z.object({
  hotelId: z.uuid("Select a hotel.").optional().nullable(),
  itemTypeId: z.uuid("Select an item type."),
  kind: z.enum(["Asset", "Amenity"]).optional(),
  name: z.string().trim().min(1, "Item name is required.").max(120),
  description: z
    .string()
    .trim()
    .max(500, "Description must be 500 characters or fewer.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  skuPrefix: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  expectedQuantity: z.number().int().min(1, "Expected quantity must be at least 1.").max(1000).default(1),
  replacementCost: z.number().int().min(0).max(10_000_000).nullable().optional(),
  roomCategories: z.array(z.string().trim().min(1)).default([]),
  isMandatory: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const hotelIdParam = url.searchParams.get("hotelId");
    const hotelId =
      hotelIdParam && hotelIdParam !== "all" ? z.uuid().parse(hotelIdParam) : undefined;

    const { allowedHotelIds } = await requireRoutePermission(
      request.headers,
      ["room_assets_amenities.view", "room_operations_audits.view"],
      hotelId ?? null,
    );

    const items = hotelId
      ? await db
          .select()
          .from(roomAssetsAmenities)
          .where(eq(roomAssetsAmenities.hotelId, hotelId))
          .orderBy(asc(roomAssetsAmenities.name))
      : allowedHotelIds === "all"
        ? await db
            .select()
            .from(roomAssetsAmenities)
            .orderBy(asc(roomAssetsAmenities.name))
        : await db
            .select()
            .from(roomAssetsAmenities)
            .where(
              or(
                isNull(roomAssetsAmenities.hotelId),
                inArray(roomAssetsAmenities.hotelId, allowedHotelIds),
              ),
            )
            .orderBy(asc(roomAssetsAmenities.name));

    return apiSuccess({ items });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = createItemSchema.parse(await request.json());
    await requireRoutePermission(
      request.headers,
      ["room_assets_amenities.create", "room_operations_audits.create"],
      body.hotelId ?? null,
    );

    const [option] = await db
      .select()
      .from(dropdownOptions)
      .where(eq(dropdownOptions.id, body.itemTypeId))
      .limit(1);

    if (!option || !option.isActive) {
      throw new AppError(400, "INVALID_ITEM_TYPE", "Selected item type is not active.");
    }

    const kind = body.kind ?? (option.itemType || (option.value === "asset" ? "Asset" : "Amenity"));

    const [created] = await db
      .insert(roomAssetsAmenities)
      .values({
        hotelId: body.hotelId ?? null,
        itemTypeId: option.id,
        itemTypeLabel: option.label,
        kind,
        name: body.name,
        description: body.description ?? null,
        skuPrefix: body.skuPrefix ?? null,
        expectedQuantity: body.expectedQuantity,
        replacementCost: body.replacementCost ?? null,
        roomCategories: body.roomCategories,
        isMandatory: body.isMandatory,
        isActive: body.isActive,
      })
      .returning();

    return apiSuccess({ item: created }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}

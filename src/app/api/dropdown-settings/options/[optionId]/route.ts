import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { dropdownOptions } from "@/lib/db/domain-schema";
import { apiSuccess, AppError, toErrorResponse } from "@/lib/utils/api";

const updateOptionSchema = z.object({
  label: z.string().trim().min(1).max(100).optional(),
  itemType: z.enum(["Asset", "Amenity"]).optional(),
  value: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .transform((v) => v.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, ""))
    .optional(),
  status: z.enum(["Active", "Inactive"]).optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ optionId: string }> }) {
  try {
    await requireSession(request.headers);
    const { optionId } = await context.params;
    const validId = z.uuid().parse(optionId);
    const body = updateOptionSchema.parse(await request.json());

    const [updated] = await db
      .update(dropdownOptions)
      .set({
        ...(body.label !== undefined ? { label: body.label } : {}),
        ...(body.itemType !== undefined ? { itemType: body.itemType } : {}),
        ...(body.value !== undefined ? { value: body.value } : {}),
        ...(body.status !== undefined ? { isActive: body.status === "Active" } : {}),
        ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
        updatedAt: new Date(),
      })
      .where(eq(dropdownOptions.id, validId))
      .returning();

    if (!updated) {
      throw new AppError(404, "OPTION_NOT_FOUND", "Dropdown option not found.");
    }

    return apiSuccess({
      option: {
        id: updated.id,
        label: updated.label,
        value: updated.value,
        itemType: updated.itemType ?? "",
        description: "",
        status: updated.isActive ? ("Active" as const) : ("Inactive" as const),
        sortOrder: updated.sortOrder,
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ optionId: string }> }) {
  try {
    await requireSession(request.headers);
    const { optionId } = await context.params;
    const validId = z.uuid().parse(optionId);

    const [deleted] = await db
      .delete(dropdownOptions)
      .where(eq(dropdownOptions.id, validId))
      .returning({ id: dropdownOptions.id });

    if (!deleted) {
      throw new AppError(404, "OPTION_NOT_FOUND", "Dropdown option not found.");
    }

    return apiSuccess({ deletedId: deleted.id });
  } catch (error) {
    return toErrorResponse(error);
  }
}

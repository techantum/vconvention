import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { dropdownOptions } from "@/lib/db/domain-schema";
import { apiSuccess, AppError, toErrorResponse } from "@/lib/utils/api";
import { requireRoutePermission } from "@/server/services/route-permission";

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
    await requireRoutePermission(request.headers, "dropdown_settings.update");
    const { optionId } = await context.params;
    const validId = z.uuid().parse(optionId);
    const body = updateOptionSchema.parse(await request.json());

    const [current] = await db
      .select()
      .from(dropdownOptions)
      .where(eq(dropdownOptions.id, validId))
      .limit(1);

    if (!current) {
      throw new AppError(404, "OPTION_NOT_FOUND", "Dropdown option not found.");
    }

    if (body.label !== undefined || body.value !== undefined) {
      const siblings = await db
        .select({
          id: dropdownOptions.id,
          label: dropdownOptions.label,
          value: dropdownOptions.value,
        })
        .from(dropdownOptions)
        .where(eq(dropdownOptions.groupId, current.groupId));

      const nextLabel = (body.label ?? current.label).trim().toLowerCase();
      const nextValue = (body.value ?? current.value).trim().toLowerCase();
      if (
        siblings.some(
          (opt) =>
            opt.id !== validId &&
            (opt.value.trim().toLowerCase() === nextValue ||
              opt.label.trim().toLowerCase() === nextLabel),
        )
      ) {
        throw new AppError(
          409,
          "OPTION_EXISTS",
          "An option with this label or value already exists.",
        );
      }
    }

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
    await requireRoutePermission(request.headers, "dropdown_settings.delete");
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

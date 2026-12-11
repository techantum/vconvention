import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { dropdownGroups } from "@/lib/db/domain-schema";
import { apiSuccess, AppError, toErrorResponse } from "@/lib/utils/api";
import { requireRoutePermission } from "@/server/services/route-permission";

const updateGroupSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    key: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .transform((v) => v.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, ""))
      .optional(),
    module: z.string().trim().max(80).optional(),
    description: z
      .string()
      .trim()
      .max(300)
      .nullable()
      .optional()
      .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
  })
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided.");

export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    await requireRoutePermission(request.headers, "dropdown_settings.update");
    const { groupId } = await context.params;
    const validId = z.uuid().parse(groupId);
    const body = updateGroupSchema.parse(await request.json());

    const [current] = await db
      .select()
      .from(dropdownGroups)
      .where(eq(dropdownGroups.id, validId))
      .limit(1);

    if (!current) {
      throw new AppError(404, "GROUP_NOT_FOUND", "Dropdown category not found.");
    }

    if (body.key && body.key !== current.key) {
      const duplicate = await db
        .select({ id: dropdownGroups.id })
        .from(dropdownGroups)
        .where(eq(dropdownGroups.key, body.key))
        .limit(1);
      if (duplicate.length > 0) {
        throw new AppError(
          409,
          "GROUP_EXISTS",
          "A dropdown category with this key already exists.",
        );
      }
    }

    const [updated] = await db
      .update(dropdownGroups)
      .set({
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.key !== undefined ? { key: body.key } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        updatedAt: new Date(),
      })
      .where(eq(dropdownGroups.id, validId))
      .returning();

    return apiSuccess({
      category: {
        id: updated.id,
        name: updated.name,
        key: updated.key,
        module: body.module?.trim() || "Custom Dropdown",
        description: updated.description ?? "",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

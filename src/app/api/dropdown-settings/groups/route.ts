import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { dropdownGroups } from "@/lib/db/domain-schema";
import { apiSuccess, AppError, toErrorResponse } from "@/lib/utils/api";
import { requireRoutePermission } from "@/server/services/route-permission";

const createGroupSchema = z.object({
  name: z.string().trim().min(1, "Category name is required.").max(100),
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
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export async function POST(request: Request) {
  try {
    await requireRoutePermission(request.headers, "dropdown_settings.create");
    const body = createGroupSchema.parse(await request.json());

    const resolvedKey =
      body.key ||
      body.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");

    if (!resolvedKey) {
      throw new AppError(400, "INVALID_KEY", "Category key is invalid.");
    }

    const existing = await db
      .select({ id: dropdownGroups.id })
      .from(dropdownGroups)
      .where(eq(dropdownGroups.key, resolvedKey))
      .limit(1);

    if (existing.length > 0) {
      throw new AppError(409, "GROUP_EXISTS", "A dropdown category with this key already exists.");
    }

    const [created] = await db
      .insert(dropdownGroups)
      .values({
        key: resolvedKey,
        name: body.name,
        description: body.description ?? null,
        isActive: true,
      })
      .returning();

    return apiSuccess(
      {
        category: {
          id: created.id,
          name: created.name,
          key: created.key,
          module: body.module?.trim() || "Custom Dropdown",
          description: created.description ?? "",
          options: [],
        },
      },
      201,
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

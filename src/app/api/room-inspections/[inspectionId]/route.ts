import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import {
  hotels,
  roomInspectionVerificationItems,
  roomInspectionsVerifications,
} from "@/lib/db/domain-schema";
import { apiSuccess, AppError, toErrorResponse } from "@/lib/utils/api";

const updateItemSchema = z.object({
  id: z.uuid(),
  observedQuantity: z.number().int().min(0).optional(),
  conditionStatus: z.enum(["Pending", "Verified", "Damaged", "Missing"]).optional(),
  remarks: z.string().trim().max(300).nullable().optional(),
});

const patchInspectionSchema = z
  .object({
    inspectionType: z.string().trim().min(1).max(80).optional(),
    inspectedByName: z.string().trim().max(120).nullable().optional(),
    guestName: z.string().trim().max(120).nullable().optional(),
    reservationRef: z.string().trim().max(80).nullable().optional(),
    overallStatus: z
      .enum(["Pending", "In Progress", "Passed", "Issues Flagged", "Approved"])
      .optional(),
    remarks: z.string().trim().max(500).nullable().optional(),
    items: z.array(updateItemSchema).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided.");

export async function GET(
  request: Request,
  context: { params: Promise<{ inspectionId: string }> },
) {
  try {
    await requireSession(request.headers);
    const { inspectionId } = await context.params;
    const validId = z.uuid().parse(inspectionId);

    const [row] = await db
      .select({
        id: roomInspectionsVerifications.id,
        hotelId: roomInspectionsVerifications.hotelId,
        hotelName: hotels.name,
        hotelCode: hotels.code,
        roomId: roomInspectionsVerifications.roomId,
        roomNumber: roomInspectionsVerifications.roomNumber,
        categoryId: roomInspectionsVerifications.categoryId,
        categoryName: roomInspectionsVerifications.categoryName,
        inspectionType: roomInspectionsVerifications.inspectionType,
        guestName: roomInspectionsVerifications.guestName,
        reservationRef: roomInspectionsVerifications.reservationRef,
        inspectedBy: roomInspectionsVerifications.inspectedBy,
        inspectedByName: roomInspectionsVerifications.inspectedByName,
        overallStatus: roomInspectionsVerifications.overallStatus,
        remarks: roomInspectionsVerifications.remarks,
        createdAt: roomInspectionsVerifications.createdAt,
        updatedAt: roomInspectionsVerifications.updatedAt,
      })
      .from(roomInspectionsVerifications)
      .innerJoin(hotels, eq(roomInspectionsVerifications.hotelId, hotels.id))
      .where(eq(roomInspectionsVerifications.id, validId))
      .limit(1);

    if (!row) {
      throw new AppError(404, "INSPECTION_NOT_FOUND", "Room inspection not found.");
    }

    const items = await db
      .select()
      .from(roomInspectionVerificationItems)
      .where(eq(roomInspectionVerificationItems.verificationId, validId));

    return apiSuccess({
      inspection: {
        ...row,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        items,
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ inspectionId: string }> },
) {
  try {
    await requireSession(request.headers);
    const { inspectionId } = await context.params;
    const validId = z.uuid().parse(inspectionId);
    const body = patchInspectionSchema.parse(await request.json());

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(roomInspectionsVerifications)
        .set({
          ...(body.inspectionType !== undefined ? { inspectionType: body.inspectionType } : {}),
          ...(body.inspectedByName !== undefined
            ? { inspectedByName: body.inspectedByName }
            : {}),
          ...(body.guestName !== undefined ? { guestName: body.guestName } : {}),
          ...(body.reservationRef !== undefined ? { reservationRef: body.reservationRef } : {}),
          ...(body.overallStatus !== undefined ? { overallStatus: body.overallStatus } : {}),
          ...(body.remarks !== undefined ? { remarks: body.remarks } : {}),
          updatedAt: new Date(),
        })
        .where(eq(roomInspectionsVerifications.id, validId))
        .returning();

      if (!row) {
        throw new AppError(404, "INSPECTION_NOT_FOUND", "Room inspection not found.");
      }

      if (body.items && body.items.length > 0) {
        for (const item of body.items) {
          await tx
            .update(roomInspectionVerificationItems)
            .set({
              ...(item.observedQuantity !== undefined
                ? { observedQuantity: item.observedQuantity }
                : {}),
              ...(item.conditionStatus !== undefined
                ? { conditionStatus: item.conditionStatus }
                : {}),
              ...(item.remarks !== undefined ? { remarks: item.remarks } : {}),
            })
            .where(eq(roomInspectionVerificationItems.id, item.id));
        }
      }

      const items = await tx
        .select()
        .from(roomInspectionVerificationItems)
        .where(eq(roomInspectionVerificationItems.verificationId, validId));

      return {
        ...row,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        checklistTotal: items.length,
        checklistVerified: items.filter((i) => i.conditionStatus === "Verified").length,
        items,
      };
    });

    return apiSuccess({ inspection: updated });
  } catch (error) {
    return toErrorResponse(error);
  }
}

import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import {
  hotels,
  roomInspectionVerificationItems,
  roomInspectionsVerifications,
  roomStatusHistory,
  rooms,
} from "@/lib/db/domain-schema";
import { apiSuccess, AppError, toErrorResponse } from "@/lib/utils/api";
import { writeAuditLog } from "@/server/services/audit-service";
import { requireRoutePermission } from "@/server/services/route-permission";

const updateItemSchema = z.object({
  id: z.uuid(),
  observedQuantity: z.number().int().min(0).optional(),
  conditionStatus: z
    .enum(["Pending", "Verified", "Damaged", "Missing", "Not Applicable"])
    .optional(),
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
    exceptionApproved: z.boolean().optional(),
    exceptionReason: z.string().trim().max(300).nullable().optional(),
    roomStatus: z
      .enum(["available", "reserved", "occupied", "cleaning", "maintenance"])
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
        exceptionApproved: roomInspectionsVerifications.exceptionApproved,
        exceptionReason: roomInspectionsVerifications.exceptionReason,
        exceptionApprovedBy: roomInspectionsVerifications.exceptionApprovedBy,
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

    await requireRoutePermission(
      request.headers,
      [
        "room_operations_audits.view",
        "room_inspections.view",
        "asset_checklists.view",
        "amenity_checklists.view",
        "room_readiness.view",
      ],
      row.hotelId,
    );

    const items = await db
      .select()
      .from(roomInspectionVerificationItems)
      .where(eq(roomInspectionVerificationItems.verificationId, validId));

    const checklistTotal = items.length;
    const checklistVerified = items.filter(
      (i) => i.conditionStatus === "Verified" || i.conditionStatus === "Not Applicable",
    ).length;

    return apiSuccess({
      inspection: {
        ...row,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        checklistTotal,
        checklistVerified,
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
    const { inspectionId } = await context.params;
    const validId = z.uuid().parse(inspectionId);
    const body = patchInspectionSchema.parse(await request.json());

    const [target] = await db
      .select({ hotelId: roomInspectionsVerifications.hotelId })
      .from(roomInspectionsVerifications)
      .where(eq(roomInspectionsVerifications.id, validId))
      .limit(1);

    if (!target) {
      throw new AppError(404, "INSPECTION_NOT_FOUND", "Room inspection not found.");
    }

    const requiredPermissions = body.exceptionApproved
      ? [
          "room_operations_audits.approve",
          "room_inspections.approve",
          "room_readiness.update",
          "room_operations_audits.update",
        ]
      : [
          "room_operations_audits.update",
          "room_inspections.update",
          "asset_checklists.update",
          "amenity_checklists.update",
          "room_readiness.update",
        ];

    const { session } = await requireRoutePermission(
      request.headers,
      requiredPermissions,
      target.hotelId,
    );

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(roomInspectionsVerifications)
        .where(eq(roomInspectionsVerifications.id, validId))
        .limit(1);

      if (!existing) {
        throw new AppError(404, "INSPECTION_NOT_FOUND", "Room inspection not found.");
      }

      if (body.items && body.items.length > 0) {
        for (const item of body.items) {
          const shouldClearRemarks =
            item.remarks === undefined &&
            (item.conditionStatus === "Verified" || item.conditionStatus === "Not Applicable");
          await tx
            .update(roomInspectionVerificationItems)
            .set({
              ...(item.observedQuantity !== undefined
                ? { observedQuantity: item.observedQuantity }
                : {}),
              ...(item.conditionStatus !== undefined
                ? { conditionStatus: item.conditionStatus }
                : {}),
              ...(item.remarks !== undefined
                ? { remarks: item.remarks }
                : shouldClearRemarks
                  ? { remarks: null }
                  : {}),
            })
            .where(eq(roomInspectionVerificationItems.id, item.id));
        }
      }

      const items = await tx
        .select()
        .from(roomInspectionVerificationItems)
        .where(eq(roomInspectionVerificationItems.verificationId, validId));

      const explicitApprovalOrReady =
        body.overallStatus === "Approved" ||
        body.overallStatus === "Passed" ||
        body.roomStatus === "available";

      const blockingItems = items.filter(
        (item) =>
          item.conditionStatus === "Damaged" ||
          item.conditionStatus === "Missing" ||
          (item.isMandatory &&
            item.conditionStatus !== "Verified" &&
            item.conditionStatus !== "Not Applicable"),
      );

      const grantException =
        Boolean(body.exceptionApproved) && Boolean(body.exceptionReason?.trim());

      if (explicitApprovalOrReady && blockingItems.length > 0 && !grantException) {
        const names = blockingItems.map((i) => i.itemName).slice(0, 5).join(", ");
        const suffix = blockingItems.length > 5 ? "..." : "";
        throw new AppError(
          400,
          "MANDATORY_ITEMS_INCOMPLETE",
          `Incomplete, damaged, or missing items must be resolved before approving or marking the room available (or grant an authorised exception with a reason): ${names}${suffix}`,
        );
      }

      const hasFlaggedIssue = items.some(
        (item) => item.conditionStatus === "Damaged" || item.conditionStatus === "Missing",
      );
      const autoDowngradedStatus =
        body.overallStatus === undefined &&
        (existing.overallStatus === "Approved" || existing.overallStatus === "Passed") &&
        blockingItems.length > 0
          ? hasFlaggedIssue
            ? "Issues Flagged"
            : "In Progress"
          : undefined;

      const [row] = await tx
        .update(roomInspectionsVerifications)
        .set({
          ...(body.inspectionType !== undefined ? { inspectionType: body.inspectionType } : {}),
          ...(body.inspectedByName !== undefined
            ? { inspectedByName: body.inspectedByName }
            : {}),
          ...(body.guestName !== undefined ? { guestName: body.guestName } : {}),
          ...(body.reservationRef !== undefined ? { reservationRef: body.reservationRef } : {}),
          ...(body.overallStatus !== undefined
            ? { overallStatus: body.overallStatus }
            : autoDowngradedStatus !== undefined
              ? {
                  overallStatus: autoDowngradedStatus,
                  exceptionApproved: false,
                  exceptionReason: null,
                  exceptionApprovedBy: null,
                }
              : {}),
          ...(grantException
            ? {
                exceptionApproved: true,
                exceptionReason: body.exceptionReason?.trim() || null,
                exceptionApprovedBy: session.user.name || session.user.id,
              }
            : body.exceptionApproved === false
              ? {
                  exceptionApproved: false,
                  exceptionReason: null,
                  exceptionApprovedBy: null,
                }
              : {}),
          ...(body.remarks !== undefined ? { remarks: body.remarks } : {}),
          updatedAt: new Date(),
        })
        .where(eq(roomInspectionsVerifications.id, validId))
        .returning();

      if (body.roomStatus !== undefined) {
        const [currentRoom] = await tx
          .select({ status: rooms.status })
          .from(rooms)
          .where(eq(rooms.id, row.roomId))
          .limit(1);

        if (currentRoom && currentRoom.status !== body.roomStatus) {
          await tx
            .update(rooms)
            .set({ status: body.roomStatus, updatedAt: new Date() })
            .where(eq(rooms.id, row.roomId));

          await tx.insert(roomStatusHistory).values({
            hotelId: row.hotelId,
            roomId: row.roomId,
            previousStatus: currentRoom.status,
            newStatus: body.roomStatus,
            changedBy: session.user.id,
            reason: grantException
              ? `Updated from Room Readiness (Authorised Exception: ${body.exceptionReason?.trim()})`
              : "Updated from Room Readiness",
            source: "room_inspection",
          });
        }
      }

      return {
        ...row,
        ...(body.roomStatus !== undefined ? { roomStatus: body.roomStatus } : {}),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        checklistTotal: items.length,
        checklistVerified: items.filter(
          (i) => i.conditionStatus === "Verified" || i.conditionStatus === "Not Applicable",
        ).length,
        items,
      };
    });

    const auditAction = body.exceptionApproved
      ? "room_inspection.exception_approved"
      : body.overallStatus === "Approved"
        ? "room_inspection.approved"
        : body.overallStatus === "Passed"
          ? "room_inspection.passed"
          : body.overallStatus === "Issues Flagged"
            ? "room_inspection.issues_flagged"
            : body.roomStatus !== undefined
              ? "room_inspection.readiness_updated"
              : body.items && body.items.length > 0 && body.overallStatus === undefined
                ? "room_inspection.checklist_updated"
                : "room_inspection.updated";

    await writeAuditLog({
      userId: session.user.id,
      hotelId: updated.hotelId,
      action: auditAction,
      entityType: "room_inspection",
      entityId: updated.id,
      metadata: {
        roomNumber: updated.roomNumber,
        inspectionType: updated.inspectionType,
        overallStatus: updated.overallStatus,
        roomStatus: body.roomStatus ?? null,
        exceptionApproved: updated.exceptionApproved,
        exceptionReason: updated.exceptionReason,
        updatedItemsCount: body.items?.length ?? 0,
        checklistVerified: updated.checklistVerified,
        checklistTotal: updated.checklistTotal,
      },
    });

    return apiSuccess({ inspection: updated });
  } catch (error) {
    return toErrorResponse(error);
  }
}

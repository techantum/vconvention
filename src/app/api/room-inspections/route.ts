import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import {
  hotels,
  roomAssetsAmenities,
  roomCategories,
  roomInspectionVerificationItems,
  roomInspectionsVerifications,
  rooms,
} from "@/lib/db/domain-schema";
import { apiSuccess, AppError, toErrorResponse } from "@/lib/utils/api";
import { writeAuditLog } from "@/server/services/audit-service";
import { requireRoutePermission } from "@/server/services/route-permission";

const checklistItemInputSchema = z.object({
  itemId: z.uuid(),
  kind: z.string().trim().min(1),
  itemName: z.string().trim().min(1),
  expectedQuantity: z.number().int().min(1).default(1),
  observedQuantity: z.number().int().min(0).default(1),
  isMandatory: z.boolean().default(true),
  conditionStatus: z
    .enum(["Pending", "Verified", "Damaged", "Missing", "Not Applicable"])
    .default("Pending"),
  remarks: z.string().trim().max(300).nullable().optional(),
});

const createInspectionSchema = z.object({
  hotelId: z.uuid("Select a hotel."),
  roomId: z.uuid("Select a room."),
  inspectionType: z
    .string()
    .trim()
    .min(1, "Inspection type is required.")
    .max(80),
  inspectedByName: z.string().trim().max(120).optional().nullable(),
  guestName: z.string().trim().max(120).optional().nullable(),
  reservationRef: z.string().trim().max(80).optional().nullable(),
  overallStatus: z
    .enum(["Pending", "In Progress", "Passed", "Issues Flagged", "Approved"])
    .default("Pending"),
  remarks: z.string().trim().max(500).optional().nullable(),
  items: z.array(checklistItemInputSchema).optional(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const hotelIdParam = url.searchParams.get("hotelId");
    const statusParam = url.searchParams.get("status");
    const requestedHotelId =
      hotelIdParam && hotelIdParam !== "all" ? z.uuid().parse(hotelIdParam) : null;

    const { allowedHotelIds } = await requireRoutePermission(
      request.headers,
      [
        "room_operations_audits.view",
        "room_inspections.view",
        "asset_checklists.view",
        "amenity_checklists.view",
        "room_readiness.view",
      ],
      requestedHotelId,
    );

    const conditions = [];
    if (requestedHotelId) {
      conditions.push(eq(roomInspectionsVerifications.hotelId, requestedHotelId));
    } else if (allowedHotelIds !== "all") {
      conditions.push(inArray(roomInspectionsVerifications.hotelId, allowedHotelIds));
    }
    if (statusParam && statusParam !== "all") {
      conditions.push(eq(roomInspectionsVerifications.overallStatus, statusParam));
    }

    const rows = await db
      .select({
        id: roomInspectionsVerifications.id,
        hotelId: roomInspectionsVerifications.hotelId,
        hotelName: hotels.name,
        hotelCode: hotels.code,
        roomId: roomInspectionsVerifications.roomId,
        roomNumber: roomInspectionsVerifications.roomNumber,
        roomStatus: rooms.status,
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
      .innerJoin(rooms, eq(roomInspectionsVerifications.roomId, rooms.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(roomInspectionsVerifications.createdAt));

    const ids = rows.map((r) => r.id);
    const itemRows =
      ids.length > 0
        ? await db
            .select({
              id: roomInspectionVerificationItems.id,
              verificationId: roomInspectionVerificationItems.verificationId,
              itemId: roomInspectionVerificationItems.itemId,
              kind: roomInspectionVerificationItems.kind,
              itemName: roomInspectionVerificationItems.itemName,
              expectedQuantity: roomInspectionVerificationItems.expectedQuantity,
              observedQuantity: roomInspectionVerificationItems.observedQuantity,
              isMandatory: roomInspectionVerificationItems.isMandatory,
              conditionStatus: roomInspectionVerificationItems.conditionStatus,
              remarks: roomInspectionVerificationItems.remarks,
              replacementCost: roomAssetsAmenities.replacementCost,
            })
            .from(roomInspectionVerificationItems)
            .leftJoin(
              roomAssetsAmenities,
              eq(roomInspectionVerificationItems.itemId, roomAssetsAmenities.id),
            )
            .where(inArray(roomInspectionVerificationItems.verificationId, ids))
        : [];

    const itemsByInspection = new Map<string, typeof itemRows>();
    for (const item of itemRows) {
      const list = itemsByInspection.get(item.verificationId) ?? [];
      list.push(item);
      itemsByInspection.set(item.verificationId, list);
    }

    const inspections = rows.map((row) => {
      const items = itemsByInspection.get(row.id) ?? [];
      const checklistTotal = items.length;
      const checklistVerified = items.filter(
        (i) => i.conditionStatus === "Verified" || i.conditionStatus === "Not Applicable",
      ).length;
      return {
        ...row,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        checklistTotal,
        checklistVerified,
        items,
      };
    });

    return apiSuccess({ inspections });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = createInspectionSchema.parse(await request.json());
    const { session } = await requireRoutePermission(
      request.headers,
      ["room_operations_audits.create", "room_inspections.create"],
      body.hotelId,
    );

    const [room] = await db
      .select({
        id: rooms.id,
        hotelId: rooms.hotelId,
        roomNumber: rooms.roomNumber,
        categoryId: rooms.categoryId,
        categoryName: roomCategories.name,
      })
      .from(rooms)
      .innerJoin(roomCategories, eq(rooms.categoryId, roomCategories.id))
      .where(and(eq(rooms.id, body.roomId), eq(rooms.hotelId, body.hotelId)))
      .limit(1);

    if (!room) {
      throw new AppError(404, "ROOM_NOT_FOUND", "Selected room was not found for this hotel.");
    }

    const created = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(roomInspectionsVerifications)
        .values({
          hotelId: body.hotelId,
          roomId: room.id,
          roomNumber: room.roomNumber,
          categoryId: room.categoryId,
          categoryName: room.categoryName,
          inspectionType: body.inspectionType,
          guestName: body.guestName ?? null,
          reservationRef: body.reservationRef ?? null,
          inspectedBy: session.user.id,
          inspectedByName: body.inspectedByName?.trim() || session.user.name || "Admin",
          overallStatus: body.overallStatus,
          remarks: body.remarks ?? null,
        })
        .returning();

      let itemsToInsert = body.items ?? [];
      if (itemsToInsert.length === 0) {
        const categoryKey = room.categoryName.trim().toLowerCase();
        const catalog = await tx
          .select()
          .from(roomAssetsAmenities)
          .where(eq(roomAssetsAmenities.isActive, true));

        itemsToInsert = catalog
          .filter(
            (item) =>
              (!item.hotelId || item.hotelId === body.hotelId) &&
              Array.isArray(item.roomCategories) &&
              item.roomCategories.some((c) => c.trim().toLowerCase() === categoryKey),
          )
          .map((item) => ({
            itemId: item.id,
            kind: item.kind,
            itemName: item.name,
            expectedQuantity: item.expectedQuantity ?? 1,
            observedQuantity: item.expectedQuantity ?? 1,
            isMandatory: item.isMandatory,
            conditionStatus: "Pending" as const,
            remarks: null,
          }));
      }

      if (itemsToInsert.length > 0) {
        await tx.insert(roomInspectionVerificationItems).values(
          itemsToInsert.map((item) => ({
            verificationId: inserted.id,
            itemId: item.itemId,
            kind: item.kind,
            itemName: item.itemName,
            expectedQuantity: item.expectedQuantity,
            observedQuantity: item.observedQuantity,
            isMandatory: item.isMandatory,
            conditionStatus: item.conditionStatus,
            remarks: item.remarks ?? null,
          })),
        );
      }

      return inserted;
    });

    await writeAuditLog({
      userId: session.user.id,
      hotelId: created.hotelId,
      action: "room_inspection.created",
      entityType: "room_inspection",
      entityId: created.id,
      metadata: {
        roomNumber: created.roomNumber,
        inspectionType: created.inspectionType,
        overallStatus: created.overallStatus,
        inspectedByName: created.inspectedByName,
      },
    });

    return apiSuccess({ inspection: created }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}

import { asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  hotels,
  roomAssetsAmenities,
  roomInspectionVerificationItems,
  roomInspectionsVerifications,
  rooms,
} from "@/lib/db/domain-schema";
import type {
  InspectionHotelOption,
  RoomInspectionRecord,
} from "./room-inspections-client";

export async function loadInitialInspections(): Promise<RoomInspectionRecord[]> {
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

  return rows.map((row) => {
    const items = itemsByInspection.get(row.id) ?? [];
    return {
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      checklistTotal: items.length,
      checklistVerified: items.filter(
        (i) => i.conditionStatus === "Verified" || i.conditionStatus === "Not Applicable",
      ).length,
      items,
    };
  });
}

export async function loadActiveHotels(): Promise<InspectionHotelOption[]> {
  return db
    .select({ id: hotels.id, code: hotels.code, name: hotels.name })
    .from(hotels)
    .where(eq(hotels.status, "active"))
    .orderBy(asc(hotels.name));
}

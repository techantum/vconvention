import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  hotels,
  roomAssetsAmenities,
  roomInspectionVerificationItems,
  roomInspectionsVerifications,
  rooms,
} from "@/lib/db/domain-schema";
import { hasGlobalPermission, hotelIdsForPermission } from "@/lib/permissions/access";
import { loadAccessContext } from "@/server/services/access-service";
import type {
  InspectionHotelOption,
  RoomInspectionRecord,
} from "./room-inspections-client";

export async function resolveAllowedM04HotelIds(
  userId: string,
  permissions: readonly string[],
): Promise<"all" | string[]> {
  const access = await loadAccessContext(userId);
  if (!access || access.accountStatus !== "active") {
    return [];
  }

  for (const perm of permissions) {
    if (hasGlobalPermission(access, perm)) {
      return "all";
    }
  }

  const scoped = new Set<string>();
  for (const perm of permissions) {
    const ids = hotelIdsForPermission(access, perm);
    if (Array.isArray(ids)) {
      for (const id of ids) scoped.add(id);
    }
  }
  return [...scoped];
}

export async function loadInitialInspections(
  allowedHotelIds: "all" | string[] = "all",
): Promise<RoomInspectionRecord[]> {
  if (allowedHotelIds !== "all" && allowedHotelIds.length === 0) {
    return [];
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
    .where(
      allowedHotelIds !== "all"
        ? inArray(roomInspectionsVerifications.hotelId, allowedHotelIds)
        : undefined,
    )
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

export async function loadActiveHotels(
  allowedHotelIds: "all" | string[] = "all",
): Promise<InspectionHotelOption[]> {
  if (allowedHotelIds !== "all" && allowedHotelIds.length === 0) {
    return [];
  }

  return db
    .select({ id: hotels.id, code: hotels.code, name: hotels.name })
    .from(hotels)
    .where(
      allowedHotelIds !== "all"
        ? and(eq(hotels.status, "active"), inArray(hotels.id, allowedHotelIds))
        : eq(hotels.status, "active"),
    )
    .orderBy(asc(hotels.name));
}

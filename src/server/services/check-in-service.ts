import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  otaReservations,
  paymentTransactions,
  roomAllocations,
  roomBlocks,
  rooms,
  roomStatusHistory,
  walkInBookings,
} from "@/lib/db/domain-schema";
import {
  hasGlobalPermission,
  hasPermission,
  hotelIdsForPermission,
  type AccessContext,
} from "@/lib/permissions/access";
import {
  blockOverlapsStay,
  staysOverlap,
  todayIsoDate,
  type RoomStatus,
} from "@/lib/rooms/rules";
import { AppError } from "@/lib/utils/api";
import type {
  CheckInRecordKind,
  CompleteCheckInInput,
  ListCheckInsQuery,
} from "@/lib/validations/check-ins";
import { mapAllocationSourceToKeys } from "@/lib/validations/reservations";
import {
  listCheckInSourceRecords,
  type CheckInRoomCandidateRow,
} from "@/server/repositories/check-in-repository";
import { listHotels } from "@/server/repositories/hotel-repository";
import { listCategoriesByHotels, lockRoomRow } from "@/server/repositories/room-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";
import { triggerOtaAvailabilityRecalculation } from "@/server/services/ota-sync-service";
import {
  normalizePaymentCategory,
  resolveEffectiveGstFlag,
} from "@/lib/payments/payment-tax";

export type CheckInRoomReadinessKey = "ready" | "assign" | "cleaning" | "maintenance" | "occupied";
export type CheckInGuestStatusKey = "confirmed" | "checked-in";
export type CheckInActionMode = "complete_check_in" | "assign_and_check_in" | "view_details";

export type CheckInArrivalDto = {
  id: string;
  recordKind: CheckInRecordKind;
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  hotelId: string;
  hotelName: string;
  categoryId: string | null;
  categoryName: string;
  roomId: string | null;
  roomNumber: string | null;
  roomFloor: string | null;
  sourceKey: string;
  sourceLabel: string;
  checkInDate: string;
  checkOutDate: string;
  etaLabel: string;
  roomReadinessKey: CheckInRoomReadinessKey;
  roomReadinessLabel: string;
  roomReadinessTone: "success" | "warning" | "error" | "info";
  checkInStatus: CheckInGuestStatusKey;
  checkInStatusLabel: string;
  actualCheckInAt: string | null;
  totalPayable: number;
  advanceAmount: number;
  balanceDue: number;
  balanceLabel: string;
  paymentMode: string;
  idProofType: string;
  adults: number;
  children: number;
  specialRequests: string | null;
  actionMode: CheckInActionMode;
};

export type CheckInAvailableRoomDto = {
  id: string;
  hotelId: string;
  categoryId: string;
  categoryName: string;
  roomNumber: string;
  floor: string;
  status: RoomStatus;
};

async function requireActiveAccess(userId: string): Promise<AccessContext> {
  const access = await loadAccessContext(userId);
  if (!access) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }
  if (access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "This account is not active.");
  }
  return access;
}

function resolveHotelScopeForCheckIns(access: AccessContext): "all" | string[] {
  const candidates = [
    "check_ins.view",
    "reservations_check_in.view",
    "all_reservations.view",
    "walk_in_booking.view",
    "walk_in_booking.create",
    "hotels.view",
  ];
  for (const perm of candidates) {
    if (hasGlobalPermission(access, perm)) return "all";
  }
  const ids = new Set<string>();
  for (const perm of candidates) {
    const scope = hotelIdsForPermission(access, perm);
    if (Array.isArray(scope)) {
      for (const id of scope) ids.add(id);
    }
  }
  return [...ids];
}

function canPerformCheckIn(access: AccessContext, hotelId: string): boolean {
  const writePermissions = [
    "check_ins.update",
    "check_ins.create",
    "all_reservations.update",
    "all_reservations.edit",
    "walk_in_booking.create",
  ];
  return writePermissions.some((perm) => hasPermission(access, perm, hotelId));
}

function normalizeCheckInEta(rawTime: string | null | undefined, checkInDate: string, today: string): string {
  const fallback = "14:00";
  let formattedTime = fallback;

  if (rawTime && rawTime.trim()) {
    const clean = rawTime.trim();
    const amPmMatch = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (amPmMatch) {
      let hours = Number(amPmMatch[1]);
      const mins = amPmMatch[2]!;
      const meridiem = amPmMatch[3]!.toUpperCase();
      if (meridiem === "PM" && hours < 12) hours += 12;
      if (meridiem === "AM" && hours === 12) hours = 0;
      formattedTime = `${String(hours).padStart(2, "0")}:${mins}`;
    } else if (/^\d{1,2}:\d{2}/.test(clean)) {
      const [h, m] = clean.split(":");
      formattedTime = `${h!.padStart(2, "0")}:${m!.slice(0, 2)}`;
    }
  }

  if (checkInDate === today) {
    return `ETA ${formattedTime}`;
  }
  const parsed = new Date(`${checkInDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return `ETA ${formattedTime}`;
  }
  const dayMonth = parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
  return `ETA ${formattedTime} • ${dayMonth}`;
}

function formatInrAmount(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function formatCheckInDateLabel(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function assertCheckInAllowedForDate(scheduledCheckInDate: string, today: string): void {
  if (today < scheduledCheckInDate) {
    throw new AppError(
      400,
      "EARLY_CHECK_IN_NOT_ALLOWED",
      `Check-in cannot be confirmed before the scheduled check-in date (${formatCheckInDateLabel(scheduledCheckInDate)}). Today is ${formatCheckInDateLabel(today)}.`,
    );
  }
  if (today > scheduledCheckInDate) {
    throw new AppError(
      400,
      "PAST_CHECK_IN_DATE",
      `Scheduled check-in date (${formatCheckInDateLabel(scheduledCheckInDate)}) has passed. Booking dates cannot be changed automatically — update the booking date through an authorized reservation update first.`,
    );
  }
}

function computeBalanceLabel(dueAmount: number, paymentMode: string): string {
  if (dueAmount <= 0.01) return "Paid";
  if (paymentMode === "ota_prepaid") return "Paid";
  return formatInrAmount(dueAmount);
}

function computeRoomReadiness(
  roomId: string | null,
  roomStatus: RoomStatus | null,
  checkInStatus: CheckInGuestStatusKey,
): {
  roomReadinessKey: CheckInRoomReadinessKey;
  roomReadinessLabel: string;
  roomReadinessTone: "success" | "warning" | "error" | "info";
} {
  if (!roomId || !roomStatus) {
    return {
      roomReadinessKey: "assign",
      roomReadinessLabel: "Assign Room",
      roomReadinessTone: "warning",
    };
  }
  if (roomStatus === "cleaning") {
    return {
      roomReadinessKey: "cleaning",
      roomReadinessLabel: "Cleaning",
      roomReadinessTone: "warning",
    };
  }
  if (roomStatus === "maintenance") {
    return {
      roomReadinessKey: "maintenance",
      roomReadinessLabel: "Maintenance",
      roomReadinessTone: "error",
    };
  }
  if (roomStatus === "occupied") {
    if (checkInStatus === "checked-in") {
      return {
        roomReadinessKey: "occupied",
        roomReadinessLabel: "Occupied",
        roomReadinessTone: "info",
      };
    }
    return {
      roomReadinessKey: "assign",
      roomReadinessLabel: "Occupied (Reassign)",
      roomReadinessTone: "warning",
    };
  }
  return {
    roomReadinessKey: "ready",
    roomReadinessLabel: "Ready",
    roomReadinessTone: "success",
  };
}

function computeActionMode(
  checkInStatus: CheckInGuestStatusKey,
  roomId: string | null,
): CheckInActionMode {
  if (checkInStatus === "checked-in") {
    return "view_details";
  }
  if (!roomId) {
    return "assign_and_check_in";
  }
  return "complete_check_in";
}

function resolveAvailableCandidateRooms(
  roomsList: CheckInRoomCandidateRow[],
  activeAllocations: Array<{
    id: string;
    roomId: string;
    checkInDate: string;
    checkOutDate: string;
    status: string;
  }>,
  activeBlocks: Array<{
    roomId: string;
    startDate: string;
    endDate: string;
    status: string;
  }>,
  today: string,
): CheckInAvailableRoomDto[] {
  return roomsList
    .filter((room) => {
      if (room.status === "cleaning" || room.status === "maintenance" || room.status === "occupied") {
        return false;
      }
      const hasCurrentAllocation = activeAllocations.some(
        (alloc) =>
          alloc.roomId === room.id &&
          alloc.checkInDate <= today &&
          today < alloc.checkOutDate,
      );
      if (hasCurrentAllocation) return false;
      const hasCurrentBlock = activeBlocks.some(
        (blk) =>
          blk.roomId === room.id &&
          blockOverlapsStay(blk.startDate, blk.endDate, today, today),
      );
      return !hasCurrentBlock;
    })
    .map((room) => ({
      id: room.id,
      hotelId: room.hotelId,
      categoryId: room.categoryId,
      categoryName: room.categoryName,
      roomNumber: room.roomNumber,
      floor: room.floor,
      status: room.status,
    }));
}

export async function listCheckInsWorkspace(userId: string, query: ListCheckInsQuery) {
  const access = await requireActiveAccess(userId);
  const scope = resolveHotelScopeForCheckIns(access);
  const authorizedHotels =
    scope === "all"
      ? await listHotels({ status: "active" })
      : scope.length > 0
        ? await listHotels({ status: "active", ids: scope })
        : [];

  const hotelIds = authorizedHotels.map((h) => h.id);
  const selectedHotelId =
    query.hotelId && query.hotelId !== "all" && hotelIds.includes(query.hotelId)
      ? query.hotelId
      : "all";

  const [categories, sourceData] = await Promise.all([
    listCategoriesByHotels(hotelIds, true),
    listCheckInSourceRecords(hotelIds),
  ]);

  const today = todayIsoDate();
  const linkedAllocationIds = new Set<string>();
  const arrivals: CheckInArrivalDto[] = [];

  for (const row of sourceData.walkIns) {
    if (row.allocationId) {
      linkedAllocationIds.add(row.allocationId);
    }
    const checkInStatus: CheckInGuestStatusKey =
      row.bookingStatus === "checked_in" ? "checked-in" : "confirmed";
    const totalPayable = Number(row.totalPayable) || 0;
    const advanceAmount =
      row.paymentMode === "later" ? 0 : Math.max(0, Number(row.advanceAmount) || 0);
    const balanceDue = Math.max(0, Number((totalPayable - advanceAmount).toFixed(2)));
    const { sourceKey, sourceLabel } = mapAllocationSourceToKeys(
      row.allocationSource ?? "walk_in",
      row.channelName ?? "Walk-In",
    );
    const normalizedSourceLabel = sourceKey === "walk-in" ? "Walk-In" : sourceLabel;
    const readiness = computeRoomReadiness(row.roomId, row.roomStatus, checkInStatus);

    arrivals.push({
      id: row.walkInId,
      recordKind: "walk_in",
      bookingCode: row.bookingCode,
      guestName: row.guestName,
      guestPhone: row.guestPhone,
      guestEmail: row.guestEmail,
      hotelId: row.hotelId,
      hotelName: row.hotelName,
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      roomId: row.roomId,
      roomNumber: row.roomNumber,
      roomFloor: row.roomFloor,
      sourceKey,
      sourceLabel: normalizedSourceLabel,
      checkInDate: row.checkInDate,
      checkOutDate: row.checkOutDate,
      etaLabel: normalizeCheckInEta(row.hotelCheckInTime, row.checkInDate, today),
      ...readiness,
      checkInStatus,
      checkInStatusLabel: checkInStatus === "checked-in" ? "Checked-In" : "Awaiting Check-In",
      actualCheckInAt: row.actualCheckInAt ? row.actualCheckInAt.toISOString() : null,
      totalPayable,
      advanceAmount,
      balanceDue,
      balanceLabel: computeBalanceLabel(balanceDue, row.paymentMode),
      paymentMode: row.paymentMode,
      idProofType: row.idProofType,
      adults: row.adults,
      children: row.children,
      specialRequests: row.specialRequests,
      actionMode: computeActionMode(checkInStatus, row.roomId),
    });
  }

  for (const alloc of sourceData.allocations) {
    if (linkedAllocationIds.has(alloc.allocationId)) continue;
    const checkInStatus: CheckInGuestStatusKey =
      alloc.status === "checked_in" ? "checked-in" : "confirmed";
    const { sourceKey, sourceLabel } = mapAllocationSourceToKeys(alloc.source, alloc.channelName);
    const readiness = computeRoomReadiness(alloc.roomId, alloc.roomStatus, checkInStatus);
    const otaGross = Number(alloc.otaGrossAmount ?? 0) || 0;
    const isPayAtHotel = alloc.otaPaymentType === "pay_at_hotel";
    const totalPayable = otaGross;
    const advanceAmount = isPayAtHotel ? 0 : totalPayable;
    const balanceDue = isPayAtHotel ? totalPayable : 0;
    const paymentMode =
      alloc.otaPaymentType ?? (sourceKey === "walk-in" ? "upi" : "ota_prepaid");

    arrivals.push({
      id: alloc.allocationId,
      recordKind: "allocation",
      bookingCode: alloc.bookingCode,
      guestName: alloc.guestName,
      guestPhone: alloc.guestPhone ?? "",
      guestEmail: alloc.guestEmail ?? "",
      hotelId: alloc.hotelId,
      hotelName: alloc.hotelName,
      categoryId: alloc.categoryId,
      categoryName: alloc.categoryName,
      roomId: alloc.roomId,
      roomNumber: alloc.roomNumber,
      roomFloor: alloc.roomFloor,
      sourceKey,
      sourceLabel,
      checkInDate: alloc.checkInDate,
      checkOutDate: alloc.checkOutDate,
      etaLabel: normalizeCheckInEta(alloc.hotelCheckInTime, alloc.checkInDate, today),
      ...readiness,
      checkInStatus,
      checkInStatusLabel: checkInStatus === "checked-in" ? "Checked-In" : "Awaiting Check-In",
      actualCheckInAt: alloc.actualCheckInAt ? alloc.actualCheckInAt.toISOString() : null,
      totalPayable,
      advanceAmount,
      balanceDue,
      balanceLabel: computeBalanceLabel(balanceDue, paymentMode),
      paymentMode,
      idProofType: "aadhaar",
      adults: 1,
      children: 0,
      specialRequests: alloc.notes,
      actionMode: computeActionMode(checkInStatus, alloc.roomId),
    });
  }

  for (const ota of sourceData.unassignedOtas) {
    const { sourceKey, sourceLabel } = mapAllocationSourceToKeys("ota", ota.channelName);
    const totalPayable = Number(ota.grossAmount) || 0;
    const isPrepaid = ota.paymentCollectionType === "ota_prepaid";
    const advanceAmount = isPrepaid ? totalPayable : 0;
    const balanceDue = isPrepaid ? 0 : totalPayable;
    const readiness = computeRoomReadiness(null, null, "confirmed");

    arrivals.push({
      id: ota.otaReservationId,
      recordKind: "ota",
      bookingCode: ota.bookingCode,
      guestName: ota.guestName,
      guestPhone: ota.guestPhone ?? "",
      guestEmail: ota.guestEmail ?? "",
      hotelId: ota.hotelId,
      hotelName: ota.hotelName,
      categoryId: ota.categoryId,
      categoryName: ota.categoryName ?? "Standard",
      roomId: null,
      roomNumber: null,
      roomFloor: null,
      sourceKey,
      sourceLabel,
      checkInDate: ota.checkInDate,
      checkOutDate: ota.checkOutDate,
      etaLabel: normalizeCheckInEta(ota.hotelCheckInTime, ota.checkInDate, today),
      ...readiness,
      checkInStatus: "confirmed",
      checkInStatusLabel: "Awaiting Check-In",
      actualCheckInAt: null,
      totalPayable,
      advanceAmount,
      balanceDue,
      balanceLabel: computeBalanceLabel(balanceDue, ota.paymentCollectionType),
      paymentMode: ota.paymentCollectionType,
      idProofType: "aadhaar",
      adults: ota.adults,
      children: ota.children,
      specialRequests: null,
      actionMode: "assign_and_check_in",
    });
  }

  arrivals.sort((a, b) => {
    if (a.checkInStatus !== b.checkInStatus) {
      return a.checkInStatus === "confirmed" ? -1 : 1;
    }
    return a.checkInDate.localeCompare(b.checkInDate);
  });

  const sourceMap = new Map<string, string>([
    ["walk-in", "Walk-In"],
    ["direct", "Direct Web"],
    ["booking-com", "Booking.com"],
    ["makemytrip", "MakeMyTrip"],
  ]);
  for (const item of arrivals) {
    if (!sourceMap.has(item.sourceKey)) {
      sourceMap.set(item.sourceKey, item.sourceLabel);
    }
  }

  const normalizedQ = query.q.trim().toLowerCase();
  const filteredArrivals = arrivals.filter((item) => {
    if (selectedHotelId !== "all" && item.hotelId !== selectedHotelId) return false;
    if (query.categoryId && query.categoryId !== "all" && item.categoryId !== query.categoryId) {
      return false;
    }
    if (query.source && query.source !== "all" && item.sourceKey !== query.source) {
      return false;
    }
    if (query.status && query.status !== "all") {
      if (query.status === "checked-in" && item.checkInStatus !== "checked-in") return false;
      if (query.status === "ready" && (item.checkInStatus === "checked-in" || item.roomReadinessKey !== "ready")) {
        return false;
      }
      if (query.status === "assign" && (item.checkInStatus === "checked-in" || item.roomReadinessKey !== "assign")) {
        return false;
      }
      if (
        query.status === "cleaning" &&
        (item.checkInStatus === "checked-in" ||
          (item.roomReadinessKey !== "cleaning" && item.roomReadinessKey !== "maintenance"))
      ) {
        return false;
      }
    }
    if (normalizedQ) {
      const haystack =
        `${item.bookingCode} ${item.guestName} ${item.guestPhone} ${item.guestEmail} ${item.categoryName} ${item.roomNumber ?? ""} ${item.sourceLabel} ${item.hotelName}`.toLowerCase();
      if (!haystack.includes(normalizedQ)) return false;
    }
    return true;
  });

  const availableRooms = resolveAvailableCandidateRooms(
    sourceData.roomsList,
    sourceData.activeAllocations,
    sourceData.activeBlocks,
    today,
  );

  return {
    today,
    hotels: authorizedHotels.map((h) => ({
      id: h.id,
      name: h.name,
      code: h.code,
      checkInTime: h.checkInTime ?? "14:00",
    })),
    categories: categories.map((c) => ({
      id: c.id,
      hotelId: c.hotelId,
      name: c.name,
    })),
    sources: Array.from(sourceMap.entries()).map(([value, label]) => ({ value, label })),
    arrivals: filteredArrivals,
    availableRooms,
  };
}

export async function completeGuestCheckIn(userId: string, input: CompleteCheckInInput) {
  const access = await requireActiveAccess(userId);
  const checkInTimestamp = new Date();
  const today = todayIsoDate();

  const txResult = await db.transaction(async (tx) => {
    let hotelId = "";
    let existingRoomId: string | null = null;
    let existingAllocationId: string | null = null;
    let bookingCode = "";
    let guestName = "";
    let checkInDate = "";
    let checkOutDate = "";
    let channelName = "Front Desk Walk-In";

    if (input.recordKind === "walk_in") {
      const [row] = await tx
        .select()
        .from(walkInBookings)
        .where(eq(walkInBookings.id, input.recordId))
        .limit(1);
      if (!row) {
        throw new AppError(404, "NOT_FOUND", "Reservation not found.");
      }
      if (row.bookingStatus === "checked_in") {
        throw new AppError(409, "ALREADY_CHECKED_IN", "Guest is already checked in.");
      }
      if (row.bookingStatus === "cancelled" || row.bookingStatus === "checked_out") {
        throw new AppError(409, "INVALID_STATUS", "This reservation cannot be checked in.");
      }

      hotelId = row.hotelId;
      existingRoomId = row.roomId;
      existingAllocationId = row.allocationId;
      bookingCode = row.bookingCode;
      guestName = row.guestName;
      checkInDate = row.checkInDate;
      checkOutDate = row.checkOutDate;
      channelName = "Front Desk Walk-In";

      if (!canPerformCheckIn(access, hotelId)) {
        throw new AppError(403, "FORBIDDEN", "You do not have permission to complete check-ins.");
      }

      assertCheckInAllowedForDate(checkInDate, today);

      const targetRoomId = input.roomId ?? existingRoomId;
      if (!targetRoomId) {
        throw new AppError(400, "ROOM_REQUIRED", "Please select a room before check-in.");
      }

      const targetRoom = await lockRoomRow(targetRoomId, tx);
      if (!targetRoom || targetRoom.hotel_id !== hotelId || !targetRoom.is_active) {
        throw new AppError(404, "ROOM_NOT_FOUND", "Selected room was not found for this property.");
      }
      if (targetRoom.status === "maintenance" || targetRoom.status === "cleaning") {
        throw new AppError(
          409,
          "ROOM_NOT_READY",
          `Room ${targetRoom.room_number} is currently marked as ${targetRoom.status}. Select a ready room.`,
        );
      }

      const otherAllocations = await tx
        .select({
          id: roomAllocations.id,
          checkInDate: roomAllocations.checkInDate,
          checkOutDate: roomAllocations.checkOutDate,
        })
        .from(roomAllocations)
        .where(
          and(
            eq(roomAllocations.roomId, targetRoom.id),
            inArray(roomAllocations.status, ["confirmed", "checked_in"]),
            ...(existingAllocationId ? [ne(roomAllocations.id, existingAllocationId)] : []),
          ),
        );

      const overlappingAlloc = otherAllocations.find((alloc) =>
        staysOverlap(alloc.checkInDate, alloc.checkOutDate, checkInDate, checkOutDate),
      );
      if (overlappingAlloc) {
        throw new AppError(
          409,
          "ROOM_UNAVAILABLE",
          `Room ${targetRoom.room_number} is already booked (${overlappingAlloc.checkInDate} to ${overlappingAlloc.checkOutDate}).`,
        );
      }

      const activeBlocks = await tx
        .select({
          startDate: roomBlocks.startDate,
          endDate: roomBlocks.endDate,
        })
        .from(roomBlocks)
        .where(and(eq(roomBlocks.roomId, targetRoom.id), eq(roomBlocks.status, "active")));
      if (
        activeBlocks.some((blk) =>
          blockOverlapsStay(blk.startDate, blk.endDate, checkInDate, checkOutDate),
        )
      ) {
        throw new AppError(409, "ROOM_BLOCKED", `Room ${targetRoom.room_number} is blocked.`);
      }

      const currentAdvance = row.paymentMode === "later" ? 0 : Number(row.advanceAmount) || 0;
      const totalPayable = Number(row.totalPayable) || 0;
      const nextAdvance = input.collectBalance
        ? Math.min(totalPayable, currentAdvance + (input.collectedAmount || 0))
        : currentAdvance;
      const nextPaymentMode =
        input.collectBalance && input.collectedAmount > 0 && input.paymentMode !== "later"
          ? input.paymentMode
          : row.paymentMode;
      const nextPaymentCategory =
        input.collectBalance && input.collectedAmount > 0
          ? normalizePaymentCategory(input.paymentCategory ?? row.paymentCategory)
          : normalizePaymentCategory(row.paymentCategory);
      const nextGstApplicable =
        input.collectBalance && input.collectedAmount > 0
          ? resolveEffectiveGstFlag(
              nextPaymentCategory,
              input.gstApplicable ?? row.gstApplicable ?? true,
            )
          : resolveEffectiveGstFlag(nextPaymentCategory, row.gstApplicable ?? true);
      const nextTaxExemptionReason = nextGstApplicable
        ? null
        : input.taxExemptionReason?.trim() || row.taxExemptionReason || null;

      await tx
        .update(walkInBookings)
        .set({
          roomId: targetRoom.id,
          categoryId: targetRoom.category_id,
          bookingStatus: "checked_in",
          actualCheckInAt: checkInTimestamp,
          idProofType: input.idProofType ?? row.idProofType,
          paymentMode: nextPaymentMode,
          paymentCategory: nextPaymentCategory,
          gstApplicable: nextGstApplicable,
          taxExemptionReason: nextTaxExemptionReason,
          advanceAmount: nextAdvance.toFixed(2),
          updatedAt: checkInTimestamp,
        })
        .where(eq(walkInBookings.id, row.id));

      if (existingAllocationId) {
        await tx
          .update(roomAllocations)
          .set({
            roomId: targetRoom.id,
            categoryId: targetRoom.category_id,
            status: "checked_in",
            actualCheckInAt: checkInTimestamp,
            updatedAt: checkInTimestamp,
          })
          .where(eq(roomAllocations.id, existingAllocationId));
      }

      if (input.collectBalance && input.collectedAmount > 0.01) {
        const paymentCategory = normalizePaymentCategory(
          input.paymentCategory ?? row.paymentCategory,
        );
        const effectiveGstApplicable = resolveEffectiveGstFlag(
          paymentCategory,
          input.gstApplicable ?? row.gstApplicable ?? true,
        );
        const exemptionReason = effectiveGstApplicable
          ? null
          : input.taxExemptionReason?.trim() || row.taxExemptionReason || null;
        const normalizedMethod =
          input.paymentMode === "upi"
            ? "upi"
            : input.paymentMode === "edc"
              ? "card"
              : "cash";
        const isOffline = paymentCategory === "offline";
        await tx.insert(paymentTransactions).values({
          hotelId,
          walkInId: row.id,
          allocationId: existingAllocationId ?? null,
          bookingCode,
          guestName,
          paymentType: isOffline || normalizedMethod === "cash" ? "payment" : "edc",
          paymentCategory,
          method: normalizedMethod,
          flow: isOffline || normalizedMethod === "cash" ? "counter" : "terminal",
          provider: isOffline
            ? normalizedMethod === "cash"
              ? "cash-desk"
              : "offline-desk"
            : normalizedMethod === "cash"
              ? "cash-desk"
              : "edc-pending-config",
          providerReference: `CI-${bookingCode}`,
          amount: input.collectedAmount.toFixed(2),
          gstApplicable: effectiveGstApplicable,
          gstRate: "0.00",
          gstAmount: "0.00",
          taxExemptionReason: exemptionReason,
          currency: "INR",
          status: "succeeded",
          idempotencyKey: `check-in-${bookingCode}-${checkInTimestamp.getTime()}`,
          notes: input.remarks?.trim() || `Check-in balance collected (${paymentCategory})`,
          createdBy: userId,
          createdAt: checkInTimestamp,
          updatedAt: checkInTimestamp,
        });
      }

      if (existingRoomId && existingRoomId !== targetRoom.id) {
        const oldRoom = await lockRoomRow(existingRoomId, tx);
        if (oldRoom && (oldRoom.status === "reserved" || oldRoom.status === "occupied")) {
          await tx
            .update(rooms)
            .set({ status: "available", updatedAt: checkInTimestamp })
            .where(eq(rooms.id, oldRoom.id));
          await tx.insert(roomStatusHistory).values({
            hotelId,
            roomId: oldRoom.id,
            previousStatus: oldRoom.status,
            newStatus: "available",
            changedBy: userId,
            reason: `Check-In ${bookingCode} moved to Room ${targetRoom.room_number}`,
            source: "check_in",
          });
        }
      }

      if (targetRoom.status !== "occupied") {
        await tx
          .update(rooms)
          .set({ status: "occupied", updatedAt: checkInTimestamp })
          .where(eq(rooms.id, targetRoom.id));
        await tx.insert(roomStatusHistory).values({
          hotelId,
          roomId: targetRoom.id,
          previousStatus: targetRoom.status,
          newStatus: "occupied",
          changedBy: userId,
          reason: `Guest ${guestName} checked in (${bookingCode})`,
          source: "check_in",
        });
      }

      return {
        hotelId,
        categoryId: targetRoom.category_id,
        roomId: targetRoom.id,
        roomNumber: targetRoom.room_number,
        bookingCode,
        guestName,
        channelName,
      };
    }

    if (input.recordKind === "allocation") {
      const [alloc] = await tx
        .select()
        .from(roomAllocations)
        .where(eq(roomAllocations.id, input.recordId))
        .limit(1);
      if (!alloc) {
        throw new AppError(404, "NOT_FOUND", "Reservation allocation not found.");
      }
      if (alloc.status === "checked_in") {
        throw new AppError(409, "ALREADY_CHECKED_IN", "Guest is already checked in.");
      }
      if (alloc.status === "cancelled" || alloc.status === "checked_out") {
        throw new AppError(409, "INVALID_STATUS", "This reservation cannot be checked in.");
      }

      hotelId = alloc.hotelId;
      bookingCode = alloc.reservationCode;
      guestName = alloc.guestName;
      channelName = alloc.channelName ?? "Direct Booking";

      if (!canPerformCheckIn(access, hotelId)) {
        throw new AppError(403, "FORBIDDEN", "You do not have permission to complete check-ins.");
      }

      assertCheckInAllowedForDate(alloc.checkInDate, today);

      const targetRoomId = input.roomId ?? alloc.roomId;
      const targetRoom = await lockRoomRow(targetRoomId, tx);
      if (!targetRoom || targetRoom.hotel_id !== hotelId || !targetRoom.is_active) {
        throw new AppError(404, "ROOM_NOT_FOUND", "Selected room was not found.");
      }
      if (targetRoom.status === "maintenance" || targetRoom.status === "cleaning") {
        throw new AppError(
          409,
          "ROOM_NOT_READY",
          `Room ${targetRoom.room_number} is marked ${targetRoom.status}. Select a ready room.`,
        );
      }

      await tx
        .update(roomAllocations)
        .set({
          roomId: targetRoom.id,
          categoryId: targetRoom.category_id,
          status: "checked_in",
          actualCheckInAt: checkInTimestamp,
          updatedAt: checkInTimestamp,
        })
        .where(eq(roomAllocations.id, alloc.id));

      if (alloc.roomId !== targetRoom.id) {
        const oldRoom = await lockRoomRow(alloc.roomId, tx);
        if (oldRoom && (oldRoom.status === "reserved" || oldRoom.status === "occupied")) {
          await tx
            .update(rooms)
            .set({ status: "available", updatedAt: checkInTimestamp })
            .where(eq(rooms.id, oldRoom.id));
          await tx.insert(roomStatusHistory).values({
            hotelId,
            roomId: oldRoom.id,
            previousStatus: oldRoom.status,
            newStatus: "available",
            changedBy: userId,
            reason: `Check-In ${bookingCode} moved to Room ${targetRoom.room_number}`,
            source: "check_in",
          });
        }
      }

      if (targetRoom.status !== "occupied") {
        await tx
          .update(rooms)
          .set({ status: "occupied", updatedAt: checkInTimestamp })
          .where(eq(rooms.id, targetRoom.id));
        await tx.insert(roomStatusHistory).values({
          hotelId,
          roomId: targetRoom.id,
          previousStatus: targetRoom.status,
          newStatus: "occupied",
          changedBy: userId,
          reason: `Guest ${guestName} checked in (${bookingCode})`,
          source: "check_in",
        });
      }

      return {
        hotelId,
        categoryId: targetRoom.category_id,
        roomId: targetRoom.id,
        roomNumber: targetRoom.room_number,
        bookingCode,
        guestName,
        channelName,
      };
    }

    const [otaRow] = await tx
      .select()
      .from(otaReservations)
      .where(eq(otaReservations.id, input.recordId))
      .limit(1);
    if (!otaRow) {
      throw new AppError(404, "NOT_FOUND", "OTA reservation not found.");
    }
    if (otaRow.bookingStatus === "cancelled") {
      throw new AppError(409, "INVALID_STATUS", "Cancelled OTA reservations cannot be checked in.");
    }
    if (otaRow.allocationId) {
      throw new AppError(409, "ALREADY_ASSIGNED", "This OTA reservation already has a room assigned.");
    }
    if (!input.roomId) {
      throw new AppError(400, "ROOM_REQUIRED", "Please select an available room to assign and check in.");
    }

    hotelId = otaRow.hotelId;
    if (!canPerformCheckIn(access, hotelId)) {
      throw new AppError(403, "FORBIDDEN", "You do not have permission to complete check-ins.");
    }

    assertCheckInAllowedForDate(otaRow.checkInDate, today);

    const targetRoom = await lockRoomRow(input.roomId, tx);
    if (!targetRoom || targetRoom.hotel_id !== hotelId || !targetRoom.is_active) {
      throw new AppError(404, "ROOM_NOT_FOUND", "Selected room was not found for this property.");
    }
    if (
      targetRoom.status === "maintenance" ||
      targetRoom.status === "cleaning" ||
      targetRoom.status === "occupied"
    ) {
      throw new AppError(
        409,
        "ROOM_NOT_READY",
        `Room ${targetRoom.room_number} is currently ${targetRoom.status}. Select an available room.`,
      );
    }

    const conflictingAllocations = await tx
      .select({
        checkInDate: roomAllocations.checkInDate,
        checkOutDate: roomAllocations.checkOutDate,
      })
      .from(roomAllocations)
      .where(
        and(
          eq(roomAllocations.roomId, targetRoom.id),
          inArray(roomAllocations.status, ["confirmed", "checked_in"]),
        ),
      );
    const conflict = conflictingAllocations.find((alloc) =>
      staysOverlap(alloc.checkInDate, alloc.checkOutDate, otaRow.checkInDate, otaRow.checkOutDate),
    );
    if (conflict) {
      throw new AppError(
        409,
        "ROOM_UNAVAILABLE",
        `Room ${targetRoom.room_number} is already booked (${conflict.checkInDate} to ${conflict.checkOutDate}).`,
      );
    }

    const [createdAllocation] = await tx
      .insert(roomAllocations)
      .values({
        hotelId,
        roomId: targetRoom.id,
        categoryId: otaRow.roomCategoryId ?? targetRoom.category_id,
        reservationCode: otaRow.externalBookingId,
        guestName: otaRow.guestName,
        source: "ota",
        channelName: otaRow.channelName,
        checkInDate: otaRow.checkInDate,
        checkOutDate: otaRow.checkOutDate,
        status: "checked_in",
        actualCheckInAt: checkInTimestamp,
        notes: input.remarks ?? `OTA Check-In (${otaRow.channelName})`,
        createdBy: userId,
      })
      .returning();

    if (!createdAllocation) {
      throw new AppError(500, "ALLOCATION_FAILED", "Failed to create room allocation for OTA booking.");
    }

    await tx
      .update(otaReservations)
      .set({
        allocationId: createdAllocation.id,
        updatedAt: checkInTimestamp,
      })
      .where(eq(otaReservations.id, otaRow.id));

    await tx
      .update(rooms)
      .set({ status: "occupied", updatedAt: checkInTimestamp })
      .where(eq(rooms.id, targetRoom.id));
    await tx.insert(roomStatusHistory).values({
      hotelId,
      roomId: targetRoom.id,
      previousStatus: targetRoom.status,
      newStatus: "occupied",
      changedBy: userId,
      reason: `OTA guest ${otaRow.guestName} checked in (${otaRow.externalBookingId})`,
      source: "check_in",
    });

    return {
      hotelId,
      categoryId: otaRow.roomCategoryId ?? targetRoom.category_id,
      roomId: targetRoom.id,
      roomNumber: targetRoom.room_number,
      bookingCode: otaRow.externalBookingId,
      guestName: otaRow.guestName,
      channelName: otaRow.channelName,
    };
  });

  await Promise.all([
    writeAuditLog({
      userId,
      hotelId: txResult.hotelId,
      action: "check_ins.complete",
      entityType: "check_in",
      entityId: input.recordId,
      metadata: {
        recordKind: input.recordKind,
        bookingCode: txResult.bookingCode,
        guestName: txResult.guestName,
        roomNumber: txResult.roomNumber,
        actualCheckInAt: checkInTimestamp.toISOString(),
        date: today,
      },
    }),
    triggerOtaAvailabilityRecalculation({
      hotelId: txResult.hotelId,
      channelName: txResult.channelName,
      triggerEvent: "guest_checked_in",
      affectedCategoryId: txResult.categoryId,
      affectedRoomId: txResult.roomId,
      triggeredBy: userId,
    }),
  ]);

  return {
    checkedIn: {
      bookingCode: txResult.bookingCode,
      guestName: txResult.guestName,
      roomNumber: txResult.roomNumber,
      actualCheckInAt: checkInTimestamp.toISOString(),
    },
  };
}

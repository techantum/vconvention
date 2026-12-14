import { and, eq, inArray, ne } from "drizzle-orm";
import { user } from "@/lib/db/auth-schema";
import { db } from "@/lib/db/client";
import {
  hotels,
  miscellaneousCharges,
  otaReservations,
  roomAllocations,
  roomBlocks,
  roomCategories,
  roomRatePlans,
  rooms,
  roomStatusHistory,
  stayExtensions,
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
  parseIsoDate,
  staysOverlap,
  type RoomStatus,
} from "@/lib/rooms/rules";
import { AppError } from "@/lib/utils/api";
import type {
  CreateStayExtensionInput,
  ListStayExtensionsQuery,
  StayExtensionStatus,
  UpdateStayExtensionInput,
} from "@/lib/validations/stay-extensions";
import { listHotels } from "@/server/repositories/hotel-repository";
import { listCategoriesByHotels, lockRoomRow } from "@/server/repositories/room-repository";
import {
  listStayExtensionSourceData,
  type ExtensionRoomRow,
} from "@/server/repositories/stay-extension-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";
import { getEffectiveGstTaxPercentage } from "@/server/services/gst-settings-service";
import { triggerOtaAvailabilityRecalculation } from "@/server/services/ota-sync-service";

export type CheckedInStayOptionDto = {
  bookingKind: "walk_in" | "allocation";
  bookingId: string;
  allocationId: string | null;
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  hotelId: string;
  hotelName: string;
  categoryId: string;
  categoryName: string;
  roomId: string;
  roomNumber: string;
  roomFloor: string;
  checkInDate: string;
  currentCheckoutDate: string;
  currentCheckoutTime24: string;
  currentCheckoutTime12: string;
  applicableNightlyRate: number;
};

export type FreeExtensionRoomDto = {
  id: string;
  hotelId: string;
  categoryId: string;
  categoryName: string;
  roomNumber: string;
  floor: string;
  status: RoomStatus;
  isSameRoom: boolean;
  label: string;
};

export type StayExtensionDto = {
  id: string;
  hotelId: string;
  hotelName: string;
  categoryId: string;
  categoryName: string;
  walkInBookingId: string | null;
  allocationId: string | null;
  bookingCode: string;
  guestName: string;
  originalRoomId: string;
  originalRoomNumber: string;
  assignedRoomId: string;
  assignedRoomNumber: string;
  previousCheckoutDate: string;
  previousCheckoutTime: string;
  requestedCheckoutDate: string;
  requestedCheckoutTime: string;
  checkInDate: string | null;
  checkInTime: string;
  actualCheckInAt: string | null;
  extraNights: number;
  nightlyRate: number;
  additionalTariff: number;
  additionalGst: number;
  additionalCharges: number;
  availabilityKey: "same-room" | "transfer" | "unavailable";
  availabilityLabel: string;
  availabilityTone: "success" | "warning" | "error";
  status: StayExtensionStatus;
  statusLabel: string;
  statusTone: "warning" | "success" | "error";
  remarks: string | null;
  rejectionReason: string | null;
  requestedByName: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  rejectedByName: string | null;
  rejectedAt: string | null;
  createdAt: string;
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

function resolveHotelScope(access: AccessContext): "all" | string[] {
  const candidates = [
    "stay_extensions.view",
    "check_ins.view",
    "checkouts.view",
    "all_reservations.view",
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

function canManageExtensions(access: AccessContext, hotelId: string): boolean {
  const perms = [
    "stay_extensions.create",
    "stay_extensions.update",
    "stay_extensions.approve",
    "all_reservations.update",
    "all_reservations.edit",
    "checkouts.update",
  ];
  return perms.some((perm) => hasPermission(access, perm, hotelId));
}

function canDecideExtension(access: AccessContext, hotelId: string): boolean {
  const perms = [
    "stay_extensions.approve",
    "stay_extensions.update",
    "all_reservations.update",
    "all_reservations.edit",
    "checkouts.update",
  ];
  return perms.some((perm) => hasPermission(access, perm, hotelId));
}

function normalizeTimeValue(raw: string | null | undefined): { time24: string; time12: string } {
  let h24 = 11;
  let mins = "00";
  if (raw && raw.trim()) {
    const clean = raw.trim();
    const amPm = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (amPm) {
      let hours = Number(amPm[1]);
      mins = amPm[2]!;
      const mer = amPm[3]!.toUpperCase();
      if (mer === "PM" && hours < 12) hours += 12;
      if (mer === "AM" && hours === 12) hours = 0;
      if (Number.isFinite(hours) && hours >= 0 && hours <= 23) h24 = hours;
    } else if (/^\d{1,2}:\d{2}/.test(clean)) {
      const [hRaw, mRaw] = clean.split(":");
      const parsedH = Number(hRaw);
      if (Number.isFinite(parsedH) && parsedH >= 0 && parsedH <= 23) {
        h24 = parsedH;
        mins = (mRaw ?? "00").slice(0, 2).padStart(2, "0");
      }
    }
  }
  const time24 = `${String(h24).padStart(2, "0")}:${mins}`;
  const meridiem = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const time12 = `${h12}:${mins} ${meridiem}`;
  return { time24, time12 };
}

function extractIstDateAndTime(ts: Date): { date: string; time24: string } {
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(ts);
  const year = dateParts.find((p) => p.type === "year")?.value ?? "";
  const month = dateParts.find((p) => p.type === "month")?.value ?? "";
  const day = dateParts.find((p) => p.type === "day")?.value ?? "";

  const timeParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(ts);
  const rawHour = timeParts.find((p) => p.type === "hour")?.value ?? "00";
  const hour = rawHour === "24" ? "00" : rawHour.padStart(2, "0");
  const minute = (timeParts.find((p) => p.type === "minute")?.value ?? "00").padStart(2, "0");
  return {
    date: `${year}-${month}-${day}`,
    time24: `${hour}:${minute}`,
  };
}

function extractRevisedTimeFromNotes(
  notes: string | null | undefined,
  hotelDefaultTime: string | null | undefined,
): { time24: string; time12: string } {
  if (notes) {
    const match = notes.match(/Revised checkout time:\s*(\d{2}:\d{2})/i);
    if (match?.[1]) {
      return normalizeTimeValue(match[1]);
    }
  }
  return normalizeTimeValue(hotelDefaultTime);
}

function countExtraNights(currentCheckoutDate: string, requestedCheckoutDate: string): number {
  const fromMs = parseIsoDate(currentCheckoutDate);
  const toMs = parseIsoDate(requestedCheckoutDate);
  if (fromMs === null || toMs === null || toMs <= fromMs) return 0;
  return Math.max(0, Math.round((toMs - fromMs) / 86_400_000));
}

function computeNightlyRate(
  baseStayRate: number,
  categoryBaseRate: number,
  activeRatePlans: Array<{
    hotelId: string;
    roomCategoryId: string;
    weekdayRate: string;
    effectiveFrom: string;
    effectiveUntil: string;
  }>,
  hotelId: string,
  categoryId: string,
  extensionStartDate: string,
): number {
  if (baseStayRate > 0) {
    return Math.round(baseStayRate * 100) / 100;
  }
  const matchingPlan = activeRatePlans.find(
    (plan) =>
      plan.hotelId === hotelId &&
      plan.roomCategoryId === categoryId &&
      plan.effectiveFrom <= extensionStartDate &&
      plan.effectiveUntil >= extensionStartDate,
  );
  if (matchingPlan) {
    const planRate = Number(matchingPlan.weekdayRate) || 0;
    if (planRate > 0) return Math.round(planRate * 100) / 100;
  }
  return Math.max(0, Math.round(categoryBaseRate * 100) / 100);
}

function computeExtensionCharges(
  nightlyRate: number,
  extraNights: number,
  gstPercentage: number,
) {
  const tariff = Math.round(nightlyRate * extraNights * 100) / 100;
  const gst = Math.round(tariff * (gstPercentage / 100) * 100) / 100;
  const total = Math.round((tariff + gst) * 100) / 100;
  return { tariff, gst, total };
}

function checkRoomFreeForWindow(
  room: ExtensionRoomRow,
  stayOriginalRoomId: string,
  stayAllocationId: string | null,
  windowStartDate: string,
  windowEndDate: string,
  activeAllocations: Array<{
    id: string;
    roomId: string;
    reservationCode: string;
    checkInDate: string;
    checkOutDate: string;
  }>,
  activeBlocks: Array<{
    roomId: string;
    startDate: string;
    endDate: string;
    reason: string;
  }>,
): { free: boolean; conflictReason: string | null } {
  if (room.status === "maintenance" || room.status === "cleaning") {
    return {
      free: false,
      conflictReason: `Room ${room.roomNumber} is currently ${room.status}.`,
    };
  }

  if (room.status === "occupied" && room.id !== stayOriginalRoomId) {
    return {
      free: false,
      conflictReason: `Room ${room.roomNumber} is currently occupied by another guest.`,
    };
  }

  const effectiveEndDate = windowEndDate > windowStartDate ? windowEndDate : windowStartDate;

  if (windowEndDate > windowStartDate) {
    const conflictAlloc = activeAllocations.find(
      (alloc) =>
        alloc.roomId === room.id &&
        alloc.id !== stayAllocationId &&
        staysOverlap(alloc.checkInDate, alloc.checkOutDate, windowStartDate, effectiveEndDate),
    );
    if (conflictAlloc) {
      return {
        free: false,
        conflictReason: `Room ${room.roomNumber} has a reservation (${conflictAlloc.reservationCode}: ${conflictAlloc.checkInDate} to ${conflictAlloc.checkOutDate}).`,
      };
    }

    const conflictBlock = activeBlocks.find(
      (blk) =>
        blk.roomId === room.id &&
        blockOverlapsStay(blk.startDate, blk.endDate, windowStartDate, effectiveEndDate),
    );
    if (conflictBlock) {
      return {
        free: false,
        conflictReason: `Room ${room.roomNumber} is blocked (${conflictBlock.startDate} to ${conflictBlock.endDate}).`,
      };
    }
  } else if (room.id !== stayOriginalRoomId) {
    return {
      free: false,
      conflictReason: `Same-day checkout extension stays in current Room ${room.roomNumber}.`,
    };
  }

  return { free: true, conflictReason: null };
}

function buildLiveAvailabilityForStay(
  stay: {
    hotelId: string;
    categoryId: string;
    roomId: string;
    allocationId: string | null;
    currentCheckoutDate: string;
  },
  requestedCheckoutDate: string,
  roomsList: ExtensionRoomRow[],
  activeAllocations: Array<{
    id: string;
    roomId: string;
    reservationCode: string;
    checkInDate: string;
    checkOutDate: string;
  }>,
  activeBlocks: Array<{
    roomId: string;
    startDate: string;
    endDate: string;
    reason: string;
  }>,
): {
  sameRoomAvailable: boolean;
  sameRoomConflictReason: string | null;
  availableRooms: FreeExtensionRoomDto[];
  availabilityKey: "same-room" | "transfer" | "unavailable";
  availabilityLabel: string;
} {
  const hotelRooms = roomsList.filter((r) => r.hotelId === stay.hotelId);
  const categoryRooms = hotelRooms.filter((r) => r.categoryId === stay.categoryId);
  const otherCategoryRooms = hotelRooms.filter((r) => r.categoryId !== stay.categoryId);
  const originalRoom = categoryRooms.find((r) => r.id === stay.roomId);

  let sameRoomAvailable = false;
  let sameRoomConflictReason: string | null = null;
  const freeSameCategoryRooms: FreeExtensionRoomDto[] = [];
  const freeOtherCategoryRooms: FreeExtensionRoomDto[] = [];

  for (const room of categoryRooms) {
    const check = checkRoomFreeForWindow(
      room,
      stay.roomId,
      stay.allocationId,
      stay.currentCheckoutDate,
      requestedCheckoutDate,
      activeAllocations,
      activeBlocks,
    );
    if (room.id === stay.roomId) {
      sameRoomAvailable = check.free;
      sameRoomConflictReason = check.conflictReason;
    }
    if (check.free) {
      const isSame = room.id === stay.roomId;
      freeSameCategoryRooms.push({
        id: room.id,
        hotelId: room.hotelId,
        categoryId: room.categoryId,
        categoryName: room.categoryName,
        roomNumber: room.roomNumber,
        floor: room.floor,
        status: room.status,
        isSameRoom: isSame,
        label: isSame
          ? `Room ${room.roomNumber} (Current Room — Free)`
          : `Room ${room.roomNumber} (Floor ${room.floor} — Available Transfer)`,
      });
    }
  }

  freeSameCategoryRooms.sort((a, b) => {
    if (a.isSameRoom !== b.isSameRoom) return a.isSameRoom ? -1 : 1;
    return a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true });
  });

  if (!sameRoomAvailable) {
    for (const room of otherCategoryRooms) {
      const check = checkRoomFreeForWindow(
        room,
        stay.roomId,
        stay.allocationId,
        stay.currentCheckoutDate,
        requestedCheckoutDate,
        activeAllocations,
        activeBlocks,
      );
      if (check.free) {
        freeOtherCategoryRooms.push({
          id: room.id,
          hotelId: room.hotelId,
          categoryId: room.categoryId,
          categoryName: room.categoryName,
          roomNumber: room.roomNumber,
          floor: room.floor,
          status: room.status,
          isSameRoom: false,
          label: `Room ${room.roomNumber} — ${room.categoryName} (Floor ${room.floor} • Available Transfer)`,
        });
      }
    }
    freeOtherCategoryRooms.sort((a, b) =>
      a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }),
    );
  }

  const freeRooms = [...freeSameCategoryRooms, ...freeOtherCategoryRooms];

  if (sameRoomAvailable) {
    return {
      sameRoomAvailable: true,
      sameRoomConflictReason: null,
      availableRooms: freeRooms,
      availabilityKey: "same-room",
      availabilityLabel: "Same Room Free",
    };
  }
  if (freeRooms.length > 0) {
    return {
      sameRoomAvailable: false,
      sameRoomConflictReason:
        sameRoomConflictReason ??
        `Room ${originalRoom?.roomNumber ?? ""} is reserved during this period.`,
      availableRooms: freeRooms,
      availabilityKey: "transfer",
      availabilityLabel: `Move to ${freeRooms[0]!.roomNumber}`,
    };
  }
  return {
    sameRoomAvailable: false,
    sameRoomConflictReason:
      sameRoomConflictReason ?? "No rooms are free for the requested duration.",
    availableRooms: [],
    availabilityKey: "unavailable",
    availabilityLabel: "Conflict / Unavailable",
  };
}

export async function listStayExtensionsWorkspace(
  userId: string,
  query: ListStayExtensionsQuery,
) {
  const access = await requireActiveAccess(userId);
  const scope = resolveHotelScope(access);

  const authorizedHotels =
    scope === "all"
      ? await listHotels({ status: "active" })
      : await listHotels({ status: "active", ids: scope });

  const allowedHotelIds = authorizedHotels.map((h) => h.id);
  const hotelIdsToLoad =
    query.hotelId !== "all" && allowedHotelIds.includes(query.hotelId)
      ? [query.hotelId]
      : allowedHotelIds;

  const [categories, sourceData] = await Promise.all([
    listCategoriesByHotels(allowedHotelIds),
    listStayExtensionSourceData(hotelIdsToLoad),
  ]);

  const walkInAllocationIds = new Set<string>();
  const checkedInStays: CheckedInStayOptionDto[] = [];

  for (const row of sourceData.walkInStays) {
    if (row.allocationId) walkInAllocationIds.add(row.allocationId);
    const timeInfo = normalizeTimeValue(row.hotelCheckOutTime);
    const applicableRate = computeNightlyRate(
      Number(row.nightlyRate) || 0,
      Number(row.categoryBaseRate) || 0,
      sourceData.activeRatePlans,
      row.hotelId,
      row.categoryId,
      row.checkOutDate,
    );

    checkedInStays.push({
      bookingKind: "walk_in",
      bookingId: row.walkInId,
      allocationId: row.allocationId,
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
      checkInDate: row.checkInDate,
      currentCheckoutDate: row.checkOutDate,
      currentCheckoutTime24: timeInfo.time24,
      currentCheckoutTime12: timeInfo.time12,
      applicableNightlyRate: applicableRate,
    });
  }

  for (const alloc of sourceData.allocationStays) {
    if (walkInAllocationIds.has(alloc.allocationId)) continue;
    const stayNights = Math.max(1, countExtraNights(alloc.checkInDate, alloc.checkOutDate));
    const derivedRate =
      alloc.otaGrossAmount != null && Number(alloc.otaGrossAmount) > 0
        ? Math.round((Number(alloc.otaGrossAmount) / stayNights) * 100) / 100
        : 0;
    const applicableRate = computeNightlyRate(
      derivedRate,
      Number(alloc.categoryBaseRate) || 0,
      sourceData.activeRatePlans,
      alloc.hotelId,
      alloc.categoryId,
      alloc.checkOutDate,
    );
    const timeInfo = extractRevisedTimeFromNotes(alloc.notes, alloc.hotelCheckOutTime);

    checkedInStays.push({
      bookingKind: "allocation",
      bookingId: alloc.allocationId,
      allocationId: alloc.allocationId,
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
      checkInDate: alloc.checkInDate,
      currentCheckoutDate: alloc.checkOutDate,
      currentCheckoutTime24: timeInfo.time24,
      currentCheckoutTime12: timeInfo.time12,
      applicableNightlyRate: applicableRate,
    });
  }

  const roomById = new Map(sourceData.roomsList.map((r) => [r.id, r]));

  const extensions: StayExtensionDto[] = sourceData.extensions.map((ext) => {
    const origRoom = roomById.get(ext.originalRoomId);
    const assignedRoom = roomById.get(ext.assignedRoomId);
    const isTransfer = ext.assignedRoomId !== ext.originalRoomId;
    const status = (ext.status as StayExtensionStatus) || "pending";

    let availabilityKey: StayExtensionDto["availabilityKey"] = isTransfer ? "transfer" : "same-room";
    let availabilityLabel = isTransfer
      ? `Move to ${assignedRoom?.roomNumber ?? "New Room"}`
      : "Same Room Free";
    let availabilityTone: StayExtensionDto["availabilityTone"] = isTransfer ? "warning" : "success";

    if (status === "pending") {
      const matchingStay = checkedInStays.find(
        (s) =>
          (ext.walkInBookingId && s.bookingId === ext.walkInBookingId) ||
          (ext.allocationId && s.allocationId === ext.allocationId) ||
          s.bookingCode === ext.bookingCode,
      );
      if (matchingStay) {
        const live = buildLiveAvailabilityForStay(
          matchingStay,
          ext.requestedCheckoutDate,
          sourceData.roomsList,
          sourceData.activeAllocations,
          sourceData.activeBlocks,
        );
        availabilityKey = live.availabilityKey;
        availabilityLabel =
          live.availabilityKey === "same-room"
            ? "Same Room Free"
            : live.availabilityKey === "transfer"
              ? isTransfer
                ? `Move to ${assignedRoom?.roomNumber ?? live.availableRooms[0]?.roomNumber ?? "New Room"}`
                : `Move to ${live.availableRooms[0]?.roomNumber ?? "New Room"}`
              : "Conflict / Unavailable";
        availabilityTone =
          live.availabilityKey === "same-room"
            ? "success"
            : live.availabilityKey === "transfer"
              ? "warning"
              : "error";
      }
    } else if (ext.availabilityNote) {
      availabilityLabel = ext.availabilityNote;
    }

    const statusLabel =
      status === "confirmed" ? "Confirmed" : status === "rejected" ? "Rejected" : "Pending";
    const statusTone =
      status === "confirmed" ? "success" : status === "rejected" ? "error" : "warning";

    const actualCheckInObj = ext.walkInActualCheckInAt ?? ext.allocActualCheckInAt ?? null;
    const actualCheckInParts = actualCheckInObj ? extractIstDateAndTime(actualCheckInObj) : null;
    const resolvedCheckInDate =
      actualCheckInParts?.date ?? ext.walkInCheckInDate ?? ext.allocCheckInDate ?? null;
    const resolvedCheckInTime = actualCheckInParts
      ? actualCheckInParts.time24
      : normalizeTimeValue(ext.hotelCheckInTime ?? "14:00").time24;

    return {
      id: ext.id,
      hotelId: ext.hotelId,
      hotelName: ext.hotelName,
      categoryId: ext.categoryId,
      categoryName: ext.categoryName,
      walkInBookingId: ext.walkInBookingId,
      allocationId: ext.allocationId,
      bookingCode: ext.bookingCode,
      guestName: ext.guestName,
      originalRoomId: ext.originalRoomId,
      originalRoomNumber: origRoom?.roomNumber ?? "—",
      assignedRoomId: ext.assignedRoomId,
      assignedRoomNumber: assignedRoom?.roomNumber ?? origRoom?.roomNumber ?? "—",
      previousCheckoutDate: ext.previousCheckoutDate,
      previousCheckoutTime: ext.previousCheckoutTime,
      requestedCheckoutDate: ext.requestedCheckoutDate,
      requestedCheckoutTime: ext.requestedCheckoutTime,
      checkInDate: resolvedCheckInDate,
      checkInTime: resolvedCheckInTime,
      actualCheckInAt: actualCheckInObj ? actualCheckInObj.toISOString() : null,
      extraNights: ext.extraNights,
      nightlyRate: Number(ext.nightlyRate) || 0,
      additionalTariff: Number(ext.additionalTariff) || 0,
      additionalGst: Number(ext.additionalGst) || 0,
      additionalCharges: Number(ext.additionalCharges) || 0,
      availabilityKey,
      availabilityLabel,
      availabilityTone,
      status,
      statusLabel,
      statusTone,
      remarks: ext.remarks,
      rejectionReason: ext.rejectionReason,
      requestedByName: ext.requestedByName,
      approvedByName: ext.approvedByName,
      approvedAt: ext.approvedAt ? ext.approvedAt.toISOString() : null,
      rejectedByName: ext.rejectedByName,
      rejectedAt: ext.rejectedAt ? ext.rejectedAt.toISOString() : null,
      createdAt: ext.createdAt.toISOString(),
    };
  });

  const qLower = query.q.trim().toLowerCase();
  const todayIst =
    extractIstDateAndTime(new Date()).date;
  const filteredExtensions = extensions.filter((item) => {
    if (query.hotelId !== "all" && item.hotelId !== query.hotelId) return false;
    if (query.categoryId !== "all" && item.categoryId !== query.categoryId) return false;
    if (query.status !== "all" && item.status !== query.status) return false;
    if (query.activeOnly) {
      if (item.status === "rejected") return false;
      if (item.requestedCheckoutDate <= todayIst) return false;
    }
    if (query.fromDate && item.requestedCheckoutDate < query.fromDate) return false;
    if (query.toDate && item.requestedCheckoutDate > query.toDate) return false;
    if (qLower) {
      const hay =
        `${item.bookingCode} ${item.guestName} ${item.originalRoomNumber} ${item.assignedRoomNumber} ${item.categoryName} ${item.hotelName}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

  return {
    hotels: authorizedHotels.map((h) => ({
      id: h.id,
      name: h.name,
      code: h.code,
      checkOutTime: h.checkOutTime ?? "11:00",
    })),
    categories: categories.map((c) => ({
      id: c.id,
      hotelId: c.hotelId,
      name: c.name,
      baseRate: Number(c.baseRate) || 0,
    })),
    checkedInStays,
    rooms: sourceData.roomsList,
    activeAllocations: sourceData.activeAllocations,
    activeBlocks: sourceData.activeBlocks,
    extensions: filteredExtensions,
  };
}

export async function previewExtensionAvailabilityAndCharges(
  userId: string,
  params: {
    bookingKind: "walk_in" | "allocation";
    bookingId: string;
    requestedCheckoutDate: string;
    requestedCheckoutTime: string;
    extensionId?: string;
  },
) {
  const workspace = await listStayExtensionsWorkspace(userId, {
    hotelId: "all",
    categoryId: "all",
    status: "all",
    fromDate: "",
    toDate: "",
    q: "",
  });

  const stay = workspace.checkedInStays.find(
    (s) => s.bookingKind === params.bookingKind && s.bookingId === params.bookingId,
  );
  if (!stay) {
    throw new AppError(404, "STAY_NOT_FOUND", "Selected checked-in stay was not found.");
  }

  const editingExt = params.extensionId
    ? workspace.extensions.find((e) => e.id === params.extensionId)
    : undefined;

  const baseCheckoutDate = editingExt
    ? editingExt.previousCheckoutDate
    : stay.currentCheckoutDate;
  const baseCheckoutTime24 = editingExt
    ? editingExt.previousCheckoutTime
    : stay.currentCheckoutTime24;

  const reqTime = normalizeTimeValue(params.requestedCheckoutTime);
  if (params.requestedCheckoutDate < baseCheckoutDate) {
    throw new AppError(
      400,
      "INVALID_EXTENSION_DATE",
      "Requested checkout date cannot be earlier than current checkout date.",
    );
  }
  if (
    params.requestedCheckoutDate === baseCheckoutDate &&
    reqTime.time24 <= baseCheckoutTime24
  ) {
    throw new AppError(
      400,
      "INVALID_EXTENSION_TIME",
      "Requested checkout time must be later than current checkout time.",
    );
  }

  const extraNights = countExtraNights(baseCheckoutDate, params.requestedCheckoutDate);
  const gstPercentage = await getEffectiveGstTaxPercentage();
  const charges = computeExtensionCharges(stay.applicableNightlyRate, extraNights, gstPercentage);
  const stayForAvailability = editingExt
    ? {
        ...stay,
        roomId: editingExt.assignedRoomId || stay.roomId,
        currentCheckoutDate: baseCheckoutDate,
      }
    : stay;
  const availability = buildLiveAvailabilityForStay(
    stayForAvailability,
    params.requestedCheckoutDate,
    workspace.rooms,
    workspace.activeAllocations,
    workspace.activeBlocks,
  );

  return {
    extraNights,
    nightlyRate: stay.applicableNightlyRate,
    additionalTariff: charges.tariff,
    additionalGst: charges.gst,
    additionalCharges: charges.total,
    ...availability,
  };
}

export async function getAuthorizedStayExtension(userId: string, extensionId: string) {
  const access = await requireActiveAccess(userId);
  const scope = resolveHotelScope(access);

  const [extRow] = await db
    .select()
    .from(stayExtensions)
    .where(eq(stayExtensions.id, extensionId))
    .limit(1);
  if (!extRow) {
    throw new AppError(404, "NOT_FOUND", "Stay extension request not found.");
  }
  if (scope !== "all" && !scope.includes(extRow.hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this property.");
  }

  const workspace = await listStayExtensionsWorkspace(userId, {
    hotelId: extRow.hotelId,
    categoryId: "all",
    status: "all",
    fromDate: "",
    toDate: "",
    q: "",
  });

  const extension = workspace.extensions.find((e) => e.id === extensionId);
  if (!extension) {
    throw new AppError(404, "NOT_FOUND", "Stay extension request not found.");
  }

  const bookingHistory = workspace.extensions.filter(
    (e) => e.bookingCode === extension.bookingCode && e.hotelId === extension.hotelId,
  );

  const activeStay = workspace.checkedInStays.find(
    (s) =>
      (extension.walkInBookingId && s.bookingId === extension.walkInBookingId) ||
      (extension.allocationId && s.allocationId === extension.allocationId) ||
      s.bookingCode === extension.bookingCode,
  );

  const liveAvailability = activeStay
    ? buildLiveAvailabilityForStay(
        {
          ...activeStay,
          roomId: extension.assignedRoomId || activeStay.roomId,
          currentCheckoutDate: extension.previousCheckoutDate,
        },
        extension.requestedCheckoutDate,
        workspace.rooms,
        workspace.activeAllocations,
        workspace.activeBlocks,
      )
    : null;

  return {
    extension,
    bookingHistory,
    activeStay: activeStay ?? null,
    liveAvailability,
  };
}

async function loadActorName(userId: string): Promise<string | null> {
  const [row] = await db
    .select({ name: user.name })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return row?.name ?? null;
}

export async function createStayExtensionRequest(userId: string, input: CreateStayExtensionInput) {
  const [access, actorName] = await Promise.all([
    requireActiveAccess(userId),
    loadActorName(userId),
  ]);
  if (!canManageExtensions(access, input.hotelId)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to create stay extension requests.",
    );
  }
  if (input.immediateAction === "approve" && !canDecideExtension(access, input.hotelId)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to approve stay extensions.",
    );
  }

  const now = new Date();
  const reqTime = normalizeTimeValue(input.requestedCheckoutTime);

  const txResult = await db.transaction(async (tx) => {
    const [hotelRow] = await tx
      .select({ id: hotels.id, name: hotels.name, checkOutTime: hotels.checkOutTime })
      .from(hotels)
      .where(eq(hotels.id, input.hotelId))
      .limit(1);
    if (!hotelRow) {
      throw new AppError(404, "HOTEL_NOT_FOUND", "Selected hotel was not found.");
    }

    const [catRow] = await tx
      .select({ id: roomCategories.id, name: roomCategories.name, baseRate: roomCategories.baseRate })
      .from(roomCategories)
      .where(eq(roomCategories.id, input.categoryId))
      .limit(1);
    if (!catRow) {
      throw new AppError(404, "CATEGORY_NOT_FOUND", "Selected room category was not found.");
    }

    let walkInBookingId: string | null = null;
    let allocationId: string | null = null;
    let bookingCode = "";
    let guestName = "";
    let originalRoomId = "";
    let currentCheckoutDate = "";
    let currentCheckoutTime = normalizeTimeValue(hotelRow.checkOutTime).time24;
    let baseNightlyRate = Number(catRow.baseRate) || 0;
    let currentWalkInTariff = 0;
    let currentWalkInGst = 0;
    let currentWalkInTotal = 0;
    let allocNotes: string | null = null;
    let allocSource = "walk_in";
    let allocChannelName: string | null = "Front Desk Walk-In";

    if (input.bookingKind === "walk_in") {
      const [walkIn] = await tx
        .select()
        .from(walkInBookings)
        .where(
          and(eq(walkInBookings.id, input.bookingId), eq(walkInBookings.hotelId, input.hotelId)),
        )
        .limit(1);
      if (!walkIn || walkIn.bookingStatus !== "checked_in") {
        throw new AppError(
          409,
          "NOT_CHECKED_IN",
          "Stay extensions can only be requested for active checked-in guests.",
        );
      }
      walkInBookingId = walkIn.id;
      allocationId = walkIn.allocationId;
      bookingCode = walkIn.bookingCode;
      guestName = walkIn.guestName;
      originalRoomId = walkIn.roomId;
      currentCheckoutDate = walkIn.checkOutDate;
      baseNightlyRate = Number(walkIn.nightlyRate) || baseNightlyRate;
      currentWalkInTariff = Number(walkIn.roomTariff) || 0;
      currentWalkInGst = Number(walkIn.gstAmount) || 0;
      currentWalkInTotal = Number(walkIn.totalPayable) || 0;
      if (allocationId) {
        const [al] = await tx
          .select({ notes: roomAllocations.notes, source: roomAllocations.source, channelName: roomAllocations.channelName })
          .from(roomAllocations)
          .where(eq(roomAllocations.id, allocationId))
          .limit(1);
        if (al) {
          allocNotes = al.notes;
          allocSource = al.source;
          allocChannelName = al.channelName;
          currentCheckoutTime = extractRevisedTimeFromNotes(al.notes, hotelRow.checkOutTime).time24;
        }
      }
    } else {
      const [alloc] = await tx
        .select()
        .from(roomAllocations)
        .where(
          and(eq(roomAllocations.id, input.bookingId), eq(roomAllocations.hotelId, input.hotelId)),
        )
        .limit(1);
      if (!alloc || alloc.status !== "checked_in") {
        throw new AppError(
          409,
          "NOT_CHECKED_IN",
          "Stay extensions can only be requested for active checked-in guests.",
        );
      }
      allocationId = alloc.id;
      bookingCode = alloc.reservationCode;
      guestName = alloc.guestName;
      originalRoomId = alloc.roomId;
      currentCheckoutDate = alloc.checkOutDate;
      allocNotes = alloc.notes;
      allocSource = alloc.source;
      allocChannelName = alloc.channelName;
      currentCheckoutTime = extractRevisedTimeFromNotes(alloc.notes, hotelRow.checkOutTime).time24;

      const [otaRow] = await tx
        .select({ grossAmount: otaReservations.grossAmount })
        .from(otaReservations)
        .where(eq(otaReservations.allocationId, alloc.id))
        .limit(1);
      if (otaRow?.grossAmount != null && Number(otaRow.grossAmount) > 0) {
        const nights = Math.max(1, countExtraNights(alloc.checkInDate, alloc.checkOutDate));
        baseNightlyRate = Math.round((Number(otaRow.grossAmount) / nights) * 100) / 100;
      }
    }

    if (input.requestedCheckoutDate < currentCheckoutDate) {
      throw new AppError(
        400,
        "INVALID_EXTENSION_DATE",
        "Requested checkout date cannot be earlier than current checkout date.",
      );
    }
    if (
      input.requestedCheckoutDate === currentCheckoutDate &&
      reqTime.time24 <= currentCheckoutTime
    ) {
      throw new AppError(
        400,
        "INVALID_EXTENSION_TIME",
        "Requested checkout time must be later than current checkout time.",
      );
    }

    const lockedAssignedRoom = await lockRoomRow(input.assignedRoomId, tx);
    if (
      !lockedAssignedRoom ||
      lockedAssignedRoom.hotel_id !== input.hotelId ||
      !lockedAssignedRoom.is_active
    ) {
      throw new AppError(
        404,
        "ROOM_NOT_FOUND",
        "Selected extension room was not found in this hotel.",
      );
    }

    const [allocRows, blockRows] = await Promise.all([
      tx
        .select({
          id: roomAllocations.id,
          roomId: roomAllocations.roomId,
          reservationCode: roomAllocations.reservationCode,
          checkInDate: roomAllocations.checkInDate,
          checkOutDate: roomAllocations.checkOutDate,
        })
        .from(roomAllocations)
        .where(
          and(
            eq(roomAllocations.roomId, lockedAssignedRoom.id),
            inArray(roomAllocations.status, ["confirmed", "checked_in"]),
            ...(allocationId ? [ne(roomAllocations.id, allocationId)] : []),
          ),
        ),
      tx
        .select({
          roomId: roomBlocks.roomId,
          startDate: roomBlocks.startDate,
          endDate: roomBlocks.endDate,
          reason: roomBlocks.reason,
        })
        .from(roomBlocks)
        .where(and(eq(roomBlocks.roomId, lockedAssignedRoom.id), eq(roomBlocks.status, "active"))),
    ]);

    const roomCheck = checkRoomFreeForWindow(
      {
        id: lockedAssignedRoom.id,
        hotelId: lockedAssignedRoom.hotel_id,
        categoryId: lockedAssignedRoom.category_id,
        categoryName: catRow.name,
        roomNumber: lockedAssignedRoom.room_number,
        floor: "",
        status: lockedAssignedRoom.status,
        isActive: lockedAssignedRoom.is_active,
      },
      originalRoomId,
      allocationId,
      currentCheckoutDate,
      input.requestedCheckoutDate,
      allocRows,
      blockRows,
    );

    if (!roomCheck.free) {
      throw new AppError(
        409,
        "ROOM_CONFLICT",
        roomCheck.conflictReason ??
          `Room ${lockedAssignedRoom.room_number} conflicts with an existing booking or block.`,
      );
    }

    const extraNights = countExtraNights(currentCheckoutDate, input.requestedCheckoutDate);
    if (baseNightlyRate <= 0) {
      const [planRow] = await tx
        .select({ weekdayRate: roomRatePlans.weekdayRate })
        .from(roomRatePlans)
        .where(
          and(
            eq(roomRatePlans.hotelId, input.hotelId),
            eq(roomRatePlans.roomCategoryId, input.categoryId),
            eq(roomRatePlans.status, "active"),
          ),
        )
        .limit(1);
      baseNightlyRate = Number(planRow?.weekdayRate) || 0;
    }

    const gstPercentage = await getEffectiveGstTaxPercentage();
    const charges = computeExtensionCharges(baseNightlyRate, extraNights, gstPercentage);
    const isTransfer = lockedAssignedRoom.id !== originalRoomId;
    const availabilityNote = isTransfer
      ? `Move to ${lockedAssignedRoom.room_number}`
      : "Same Room Free";
    const approveImmediately = input.immediateAction === "approve";

    const [created] = await tx
      .insert(stayExtensions)
      .values({
        hotelId: input.hotelId,
        walkInBookingId,
        allocationId,
        bookingCode,
        guestName,
        categoryId: input.categoryId,
        originalRoomId,
        assignedRoomId: lockedAssignedRoom.id,
        previousCheckoutDate: currentCheckoutDate,
        previousCheckoutTime: currentCheckoutTime,
        requestedCheckoutDate: input.requestedCheckoutDate,
        requestedCheckoutTime: reqTime.time24,
        extraNights,
        nightlyRate: baseNightlyRate.toFixed(2),
        additionalTariff: charges.tariff.toFixed(2),
        additionalGst: charges.gst.toFixed(2),
        additionalCharges: charges.total.toFixed(2),
        availabilityNote,
        status: approveImmediately ? "confirmed" : "pending",
        remarks: input.remarks ?? null,
        requestedBy: userId,
        requestedByName: actorName,
        approvedBy: approveImmediately ? userId : null,
        approvedByName: approveImmediately ? actorName : null,
        approvedAt: approveImmediately ? now : null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (approveImmediately) {
      if (walkInBookingId) {
        await tx
          .update(walkInBookings)
          .set({
            roomId: lockedAssignedRoom.id,
            categoryId: lockedAssignedRoom.category_id,
            checkOutDate: input.requestedCheckoutDate,
            roomTariff: (currentWalkInTariff + charges.tariff).toFixed(2),
            gstAmount: (currentWalkInGst + charges.gst).toFixed(2),
            totalPayable: (currentWalkInTotal + charges.total).toFixed(2),
            updatedAt: now,
          })
          .where(eq(walkInBookings.id, walkInBookingId));
      } else if (charges.total > 0) {
        await tx.insert(miscellaneousCharges).values({
          chargeCode: `EXT-${Date.now().toString().slice(-6)}`,
          hotelId: input.hotelId,
          roomId: lockedAssignedRoom.id,
          roomNumber: lockedAssignedRoom.room_number,
          bookingRef: bookingCode,
          guestName,
          chargeCategory: "Stay Extension",
          description: `Stay extended to ${input.requestedCheckoutDate} (${extraNights} nights)`,
          quantity: Math.max(1, extraNights),
          unitRate: Math.round(baseNightlyRate),
          gstRate: Math.round(gstPercentage),
          amount: Math.round(charges.total),
          folioStatus: "Unpaid",
          createdBy: userId,
        });
      }

      if (allocationId) {
        const cleanedNotes = (allocNotes ?? "").replace(/Revised checkout time:[^|]+/gi, "").trim();
        const nextNotes = `${cleanedNotes ? `${cleanedNotes} | ` : ""}Revised checkout time: ${reqTime.time24}`;
        await tx
          .update(roomAllocations)
          .set({
            roomId: lockedAssignedRoom.id,
            categoryId: lockedAssignedRoom.category_id,
            checkOutDate: input.requestedCheckoutDate,
            notes: nextNotes,
            updatedAt: now,
          })
          .where(eq(roomAllocations.id, allocationId));
      }

      if (isTransfer) {
        const oldRoom = await lockRoomRow(originalRoomId, tx);
        if (oldRoom && oldRoom.status === "occupied") {
          await tx
            .update(rooms)
            .set({ status: "cleaning", updatedAt: now })
            .where(eq(rooms.id, oldRoom.id));
          await tx.insert(roomStatusHistory).values({
            hotelId: input.hotelId,
            roomId: oldRoom.id,
            previousStatus: oldRoom.status,
            newStatus: "cleaning",
            changedBy: userId,
            reason: `Guest ${guestName} transferred to Room ${lockedAssignedRoom.room_number} for stay extension (${bookingCode})`,
            source: "stay_extension",
          });
        }
        if (lockedAssignedRoom.status !== "occupied") {
          await tx
            .update(rooms)
            .set({ status: "occupied", updatedAt: now })
            .where(eq(rooms.id, lockedAssignedRoom.id));
          await tx.insert(roomStatusHistory).values({
            hotelId: input.hotelId,
            roomId: lockedAssignedRoom.id,
            previousStatus: lockedAssignedRoom.status,
            newStatus: "occupied",
            changedBy: userId,
            reason: `Stay extension transfer for ${guestName} (${bookingCode})`,
            source: "stay_extension",
          });
        }
      }
    }

    return {
      created,
      roomNumber: lockedAssignedRoom.room_number,
      channelName: allocChannelName ?? (allocSource === "ota" ? "OTA Channel" : "Front Desk Walk-In"),
      approved: approveImmediately,
    };
  });

  await Promise.all([
    writeAuditLog({
      userId,
      hotelId: input.hotelId,
      action: txResult.approved ? "stay_extensions.approved" : "stay_extensions.created",
      entityType: "stay_extension",
      entityId: txResult.created.id,
      metadata: {
        bookingCode: txResult.created.bookingCode,
        guestName: txResult.created.guestName,
        previousCheckoutDate: txResult.created.previousCheckoutDate,
        requestedCheckoutDate: txResult.created.requestedCheckoutDate,
        requestedCheckoutTime: txResult.created.requestedCheckoutTime,
        extraNights: txResult.created.extraNights,
        additionalCharges: Number(txResult.created.additionalCharges),
        roomNumber: txResult.roomNumber,
        status: txResult.created.status,
      },
    }),
    ...(txResult.approved
      ? [
          triggerOtaAvailabilityRecalculation({
            hotelId: input.hotelId,
            channelName: txResult.channelName,
            triggerEvent: "stay_extended",
            affectedCategoryId: input.categoryId,
            affectedRoomId: txResult.created.assignedRoomId,
            triggeredBy: userId,
          }),
        ]
      : []),
  ]);

  return { extension: txResult.created };
}

export async function decideOrUpdateStayExtension(
  userId: string,
  extensionId: string,
  input: UpdateStayExtensionInput,
) {
  const [access, actorName] = await Promise.all([
    requireActiveAccess(userId),
    loadActorName(userId),
  ]);
  const now = new Date();

  const txResult = await db.transaction(async (tx) => {
    const [ext] = await tx
      .select()
      .from(stayExtensions)
      .where(eq(stayExtensions.id, extensionId))
      .limit(1);
    if (!ext) {
      throw new AppError(404, "NOT_FOUND", "Stay extension request not found.");
    }
    if (ext.status === "rejected") {
      throw new AppError(
        409,
        "ALREADY_DECIDED",
        "Rejected stay extension requests cannot be modified.",
      );
    }
    if (ext.status === "confirmed" && input.action === "reject") {
      throw new AppError(
        409,
        "ALREADY_DECIDED",
        "Confirmed stay extensions cannot be rejected.",
      );
    }
    if (!canManageExtensions(access, ext.hotelId)) {
      throw new AppError(403, "FORBIDDEN", "You do not have permission to update this request.");
    }
    if ((input.action === "approve" || input.action === "reject") && !canDecideExtension(access, ext.hotelId)) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "You do not have permission to approve or reject stay extensions.",
      );
    }

    if (input.action === "reject") {
      const [rejected] = await tx
        .update(stayExtensions)
        .set({
          status: "rejected",
          rejectionReason: input.rejectionReason?.trim() || "Declined due to availability / policy.",
          remarks: input.remarks ?? ext.remarks,
          rejectedBy: userId,
          rejectedByName: actorName,
          rejectedAt: now,
          updatedAt: now,
        })
        .where(eq(stayExtensions.id, ext.id))
        .returning();

      return {
        updated: rejected,
        channelName: "Front Desk",
        roomNumber: "",
        approved: false,
      };
    }

    const wasConfirmed = ext.status === "confirmed";
    const nextReqDate = input.requestedCheckoutDate ?? ext.requestedCheckoutDate;
    const reqTime = normalizeTimeValue(input.requestedCheckoutTime ?? ext.requestedCheckoutTime);
    const nextRoomId = input.assignedRoomId ?? ext.assignedRoomId;

    let currentCheckoutDate = ext.previousCheckoutDate;
    const currentCheckoutTime = ext.previousCheckoutTime;
    let currentWalkInTariff = 0;
    let currentWalkInGst = 0;
    let currentWalkInTotal = 0;
    let nightlyRate = Number(ext.nightlyRate) || 0;
    let allocNotes: string | null = null;
    let allocSource = "walk_in";
    let allocChannelName: string | null = "Front Desk Walk-In";

    if (ext.walkInBookingId) {
      const [walkIn] = await tx
        .select()
        .from(walkInBookings)
        .where(eq(walkInBookings.id, ext.walkInBookingId))
        .limit(1);
      if (!walkIn || walkIn.bookingStatus !== "checked_in") {
        throw new AppError(
          409,
          "NOT_CHECKED_IN",
          "Cannot extend a stay that is no longer checked in.",
        );
      }
      if (!wasConfirmed) {
        currentCheckoutDate = walkIn.checkOutDate;
      }
      currentWalkInTariff = Number(walkIn.roomTariff) || 0;
      currentWalkInGst = Number(walkIn.gstAmount) || 0;
      currentWalkInTotal = Number(walkIn.totalPayable) || 0;
      nightlyRate = Number(walkIn.nightlyRate) || nightlyRate;
    }

    if (ext.allocationId) {
      const [alloc] = await tx
        .select()
        .from(roomAllocations)
        .where(eq(roomAllocations.id, ext.allocationId))
        .limit(1);
      if (!alloc || alloc.status !== "checked_in") {
        throw new AppError(
          409,
          "NOT_CHECKED_IN",
          "Cannot extend a stay that is no longer checked in.",
        );
      }
      if (!wasConfirmed) {
        currentCheckoutDate = alloc.checkOutDate;
      }
      allocNotes = alloc.notes;
      allocSource = alloc.source;
      allocChannelName = alloc.channelName;
    }

    if (nextReqDate < currentCheckoutDate) {
      throw new AppError(
        400,
        "INVALID_EXTENSION_DATE",
        "Requested checkout date cannot be earlier than current checkout date.",
      );
    }
    if (nextReqDate === currentCheckoutDate && reqTime.time24 <= currentCheckoutTime) {
      throw new AppError(
        400,
        "INVALID_EXTENSION_TIME",
        "Requested checkout time must be later than current checkout time.",
      );
    }

    const lockedAssignedRoom = await lockRoomRow(nextRoomId, tx);
    if (
      !lockedAssignedRoom ||
      lockedAssignedRoom.hotel_id !== ext.hotelId ||
      !lockedAssignedRoom.is_active
    ) {
      throw new AppError(404, "ROOM_NOT_FOUND", "Selected extension room was not found.");
    }

    const [catRow] = await tx
      .select({ name: roomCategories.name })
      .from(roomCategories)
      .where(eq(roomCategories.id, ext.categoryId))
      .limit(1);

    const [allocRows, blockRows] = await Promise.all([
      tx
        .select({
          id: roomAllocations.id,
          roomId: roomAllocations.roomId,
          reservationCode: roomAllocations.reservationCode,
          checkInDate: roomAllocations.checkInDate,
          checkOutDate: roomAllocations.checkOutDate,
        })
        .from(roomAllocations)
        .where(
          and(
            eq(roomAllocations.roomId, lockedAssignedRoom.id),
            inArray(roomAllocations.status, ["confirmed", "checked_in"]),
            ...(ext.allocationId ? [ne(roomAllocations.id, ext.allocationId)] : []),
          ),
        ),
      tx
        .select({
          roomId: roomBlocks.roomId,
          startDate: roomBlocks.startDate,
          endDate: roomBlocks.endDate,
          reason: roomBlocks.reason,
        })
        .from(roomBlocks)
        .where(and(eq(roomBlocks.roomId, lockedAssignedRoom.id), eq(roomBlocks.status, "active"))),
    ]);

    const currentStayRoomId = wasConfirmed ? ext.assignedRoomId : ext.originalRoomId;
    const roomCheck = checkRoomFreeForWindow(
      {
        id: lockedAssignedRoom.id,
        hotelId: lockedAssignedRoom.hotel_id,
        categoryId: lockedAssignedRoom.category_id,
        categoryName: catRow?.name ?? "",
        roomNumber: lockedAssignedRoom.room_number,
        floor: "",
        status: lockedAssignedRoom.status,
        isActive: lockedAssignedRoom.is_active,
      },
      currentStayRoomId,
      ext.allocationId,
      currentCheckoutDate,
      nextReqDate,
      allocRows,
      blockRows,
    );

    if (!roomCheck.free) {
      throw new AppError(
        409,
        "ROOM_CONFLICT",
        roomCheck.conflictReason ??
          `Room ${lockedAssignedRoom.room_number} conflicts with a future reservation.`,
      );
    }

    const extraNights = countExtraNights(currentCheckoutDate, nextReqDate);
    const originalExcludedGst =
      Boolean(ext.walkInBookingId) && currentWalkInTariff > 0 && currentWalkInGst <= 0;
    const gstPercentage = originalExcludedGst ? 0 : await getEffectiveGstTaxPercentage();
    const charges = computeExtensionCharges(nightlyRate, extraNights, gstPercentage);
    const prevTariff = wasConfirmed ? Number(ext.additionalTariff) || 0 : 0;
    const prevGst = wasConfirmed ? Number(ext.additionalGst) || 0 : 0;
    const prevTotal = wasConfirmed ? Number(ext.additionalCharges) || 0 : 0;
    const isTransfer = lockedAssignedRoom.id !== ext.originalRoomId;
    const isRoomChanged = lockedAssignedRoom.id !== currentStayRoomId;
    const availabilityNote = isTransfer
      ? `Move to ${lockedAssignedRoom.room_number}`
      : "Same Room Free";
    const isConfirmedTarget = wasConfirmed || input.action === "approve";

    const [updated] = await tx
      .update(stayExtensions)
      .set({
        assignedRoomId: lockedAssignedRoom.id,
        previousCheckoutDate: currentCheckoutDate,
        requestedCheckoutDate: nextReqDate,
        requestedCheckoutTime: reqTime.time24,
        extraNights,
        additionalTariff: charges.tariff.toFixed(2),
        additionalGst: charges.gst.toFixed(2),
        additionalCharges: charges.total.toFixed(2),
        availabilityNote,
        status: isConfirmedTarget ? "confirmed" : "pending",
        remarks: input.remarks !== undefined ? input.remarks : ext.remarks,
        approvedBy: isConfirmedTarget ? userId : null,
        approvedByName: isConfirmedTarget ? actorName : null,
        approvedAt: isConfirmedTarget ? now : null,
        updatedAt: now,
      })
      .where(eq(stayExtensions.id, ext.id))
      .returning();

    if (isConfirmedTarget) {
      if (ext.walkInBookingId) {
        await tx
          .update(walkInBookings)
          .set({
            roomId: lockedAssignedRoom.id,
            categoryId: lockedAssignedRoom.category_id,
            checkOutDate: nextReqDate,
            roomTariff: Math.max(0, currentWalkInTariff - prevTariff + charges.tariff).toFixed(2),
            gstAmount: Math.max(0, currentWalkInGst - prevGst + charges.gst).toFixed(2),
            totalPayable: Math.max(0, currentWalkInTotal - prevTotal + charges.total).toFixed(2),
            updatedAt: now,
          })
          .where(eq(walkInBookings.id, ext.walkInBookingId));
      } else if (charges.total > 0 || prevTotal > 0) {
        const [existingMisc] = wasConfirmed
          ? await tx
              .select({ id: miscellaneousCharges.id })
              .from(miscellaneousCharges)
              .where(
                and(
                  eq(miscellaneousCharges.hotelId, ext.hotelId),
                  eq(miscellaneousCharges.bookingRef, ext.bookingCode),
                  eq(miscellaneousCharges.chargeCategory, "Stay Extension"),
                ),
              )
              .limit(1)
          : [];

        if (existingMisc) {
          await tx
            .update(miscellaneousCharges)
            .set({
              roomId: lockedAssignedRoom.id,
              roomNumber: lockedAssignedRoom.room_number,
              description: `Stay extended to ${nextReqDate} (${extraNights} nights)`,
              quantity: Math.max(1, extraNights),
              unitRate: Math.round(nightlyRate),
              amount: Math.round(charges.total),
            })
            .where(eq(miscellaneousCharges.id, existingMisc.id));
        } else if (charges.total > 0) {
          await tx.insert(miscellaneousCharges).values({
            chargeCode: `EXT-${Date.now().toString().slice(-6)}`,
            hotelId: ext.hotelId,
            roomId: lockedAssignedRoom.id,
            roomNumber: lockedAssignedRoom.room_number,
            bookingRef: ext.bookingCode,
            guestName: ext.guestName,
            chargeCategory: "Stay Extension",
            description: `Stay extended to ${nextReqDate} (${extraNights} nights)`,
            quantity: Math.max(1, extraNights),
            unitRate: Math.round(nightlyRate),
            gstRate: Math.round(gstPercentage),
            amount: Math.round(charges.total),
            folioStatus: "Unpaid",
            createdBy: userId,
          });
        }
      }

      if (ext.allocationId) {
        const cleanedNotes = (allocNotes ?? "").replace(/Revised checkout time:[^|]+/gi, "").trim();
        const nextNotes = `${cleanedNotes ? `${cleanedNotes} | ` : ""}Revised checkout time: ${reqTime.time24}`;
        await tx
          .update(roomAllocations)
          .set({
            roomId: lockedAssignedRoom.id,
            categoryId: lockedAssignedRoom.category_id,
            checkOutDate: nextReqDate,
            notes: nextNotes,
            updatedAt: now,
          })
          .where(eq(roomAllocations.id, ext.allocationId));
      }

      if (isRoomChanged) {
        const oldRoom = await lockRoomRow(currentStayRoomId, tx);
        if (oldRoom && oldRoom.status === "occupied") {
          await tx
            .update(rooms)
            .set({ status: "cleaning", updatedAt: now })
            .where(eq(rooms.id, oldRoom.id));
          await tx.insert(roomStatusHistory).values({
            hotelId: ext.hotelId,
            roomId: oldRoom.id,
            previousStatus: oldRoom.status,
            newStatus: "cleaning",
            changedBy: userId,
            reason: `Guest ${ext.guestName} transferred to Room ${lockedAssignedRoom.room_number} for stay extension (${ext.bookingCode})`,
            source: "stay_extension",
          });
        }
        if (lockedAssignedRoom.status !== "occupied") {
          await tx
            .update(rooms)
            .set({ status: "occupied", updatedAt: now })
            .where(eq(rooms.id, lockedAssignedRoom.id));
          await tx.insert(roomStatusHistory).values({
            hotelId: ext.hotelId,
            roomId: lockedAssignedRoom.id,
            previousStatus: lockedAssignedRoom.status,
            newStatus: "occupied",
            changedBy: userId,
            reason: `Stay extension transfer for ${ext.guestName} (${ext.bookingCode})`,
            source: "stay_extension",
          });
        }
      }
    }

    return {
      updated,
      channelName: allocChannelName ?? (allocSource === "ota" ? "OTA Channel" : "Front Desk Walk-In"),
      roomNumber: lockedAssignedRoom.room_number,
      approved: isConfirmedTarget,
    };
  });

  await Promise.all([
    writeAuditLog({
      userId,
      hotelId: txResult.updated.hotelId,
      action:
        input.action === "reject"
          ? "stay_extensions.rejected"
          : input.action === "approve"
            ? "stay_extensions.approved"
            : "stay_extensions.updated",
      entityType: "stay_extension",
      entityId: txResult.updated.id,
      metadata: {
        bookingCode: txResult.updated.bookingCode,
        guestName: txResult.updated.guestName,
        previousCheckoutDate: txResult.updated.previousCheckoutDate,
        requestedCheckoutDate: txResult.updated.requestedCheckoutDate,
        requestedCheckoutTime: txResult.updated.requestedCheckoutTime,
        extraNights: txResult.updated.extraNights,
        additionalCharges: Number(txResult.updated.additionalCharges),
        status: txResult.updated.status,
        rejectionReason: txResult.updated.rejectionReason ?? null,
      },
    }),
    ...(txResult.approved
      ? [
          triggerOtaAvailabilityRecalculation({
            hotelId: txResult.updated.hotelId,
            channelName: txResult.channelName,
            triggerEvent: "stay_extended",
            affectedCategoryId: txResult.updated.categoryId,
            affectedRoomId: txResult.updated.assignedRoomId,
            triggeredBy: userId,
          }),
        ]
      : []),
  ]);

  return { extension: txResult.updated };
}

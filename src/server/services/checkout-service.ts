import { and, eq, inArray, ne, or } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  hotels,
  miscellaneousCharges,
  otaReservations,
  paymentTransactions,
  roomAllocations,
  roomCategories,
  roomInspectionsVerifications,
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
import { parseIsoDate, todayIsoDate } from "@/lib/rooms/rules";
import { AppError } from "@/lib/utils/api";
import type { CompleteCheckoutInput, ListCheckoutsQuery } from "@/lib/validations/checkouts";
import { mapAllocationSourceToKeys } from "@/lib/validations/reservations";
import {
  listCheckoutSourceRecords,
  type CheckoutAuditRow,
  type CheckoutInspectionRow,
  type CheckoutMiscChargeRow,
} from "@/server/repositories/checkout-repository";
import { listHotels } from "@/server/repositories/hotel-repository";
import { listCategoriesByHotels, lockRoomRow } from "@/server/repositories/room-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";
import { triggerOtaAvailabilityRecalculation } from "@/server/services/ota-sync-service";

export type CheckoutInspectionKey = "cleared" | "inspecting" | "flagged" | "pending";
export type CheckoutFolioKey = "pending" | "settled";
export type CheckoutStayStatusKey = "checked-in" | "checked-out";
export type CheckoutActionMode = "settle_and_checkout" | "complete_checkout" | "view_details";

export type CheckoutChargeItemDto = {
  id: string;
  chargeCode: string;
  chargeCategory: string;
  description: string;
  gstRate: number;
  amount: number;
  folioStatus: string;
};

export type CheckoutStayDto = {
  id: string;
  recordKind: "walk_in" | "allocation";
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
  roomStatus: string;
  sourceKey: string;
  sourceLabel: string;
  checkInDate: string;
  checkOutDate: string;
  expectedCheckoutTime24: string;
  expectedCheckoutTime12: string;
  expectedCheckoutTimeLabel: string;
  actualCheckInAt: string | null;
  actualCheckoutAt: string | null;
  inspectionKey: CheckoutInspectionKey;
  inspectionLabel: string;
  inspectionTone: "success" | "warning" | "error" | "muted";
  inspectionRemarks: string | null;
  roomChargesTotal: number;
  miscChargesTotal: number;
  unpaidMiscTotal: number;
  advancePaid: number;
  finalTotalPayable: number;
  pendingBalance: number;
  pendingFolioLabel: string;
  folioKey: CheckoutFolioKey;
  paymentMode: string;
  stayStatus: CheckoutStayStatusKey;
  stayStatusLabel: string;
  miscCharges: CheckoutChargeItemDto[];
  actionMode: CheckoutActionMode;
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

function resolveHotelScopeForCheckouts(access: AccessContext): "all" | string[] {
  const candidates = [
    "checkouts.view",
    "all_reservations.view",
    "check_ins.view",
    "walk_in_booking.view",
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

function canPerformCheckout(access: AccessContext, hotelId: string): boolean {
  const writePermissions = [
    "checkouts.update",
    "checkouts.create",
    "all_reservations.update",
    "all_reservations.edit",
    "walk_in_booking.create",
  ];
  return writePermissions.some((perm) => hasPermission(access, perm, hotelId));
}

function calculateStayNights(checkInDate: string, checkOutDate: string): number {
  const startMs = parseIsoDate(checkInDate);
  const endMs = parseIsoDate(checkOutDate);
  if (startMs === null || endMs === null || endMs <= startMs) return 1;
  return Math.max(1, Math.round((endMs - startMs) / 86_400_000));
}

function formatInrAmount(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function currentIstTime24(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const rawHour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const hour = rawHour === "24" ? "00" : rawHour.padStart(2, "0");
  const minute = (parts.find((p) => p.type === "minute")?.value ?? "00").padStart(2, "0");
  return `${hour}:${minute}`;
}

function normalizeCheckoutTime(rawTime: string | null | undefined): {
  time24: string;
  time12: string;
} {
  let h24 = 11;
  let mins = "00";

  if (rawTime && rawTime.trim()) {
    const clean = rawTime.trim();
    const amPmMatch = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (amPmMatch) {
      let hours = Number(amPmMatch[1]);
      mins = amPmMatch[2]!;
      const meridiem = amPmMatch[3]!.toUpperCase();
      if (meridiem === "PM" && hours < 12) hours += 12;
      if (meridiem === "AM" && hours === 12) hours = 0;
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

function formatCheckoutDateLabel(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatCheckoutTimeLabel(
  rawTime: string | null | undefined,
  checkOutDate: string,
  today: string,
): string {
  const { time12 } = normalizeCheckoutTime(rawTime);
  if (checkOutDate === today) {
    return `Today • ${time12}`;
  }
  return `${formatCheckoutDateLabel(checkOutDate)} • ${time12}`;
}

function assertCheckoutAllowedForSchedule(
  scheduledCheckOutDate: string,
  hotelCheckOutTime: string | null | undefined,
  today: string,
  nowTime24: string,
  confirmScheduleOverride = false,
): void {
  if (confirmScheduleOverride) {
    return;
  }
  const { time24, time12 } = normalizeCheckoutTime(hotelCheckOutTime);
  const { time12: nowTime12 } = normalizeCheckoutTime(nowTime24);

  if (today < scheduledCheckOutDate) {
    throw new AppError(
      400,
      "EARLY_CHECKOUT_NOT_ALLOWED",
      `Checkout cannot be completed before the scheduled checkout date & time (${formatCheckoutDateLabel(scheduledCheckOutDate)} • ${time12}). Today is ${formatCheckoutDateLabel(today)} (${nowTime12}).`,
    );
  }
  if (today === scheduledCheckOutDate && nowTime24 < time24) {
    throw new AppError(
      400,
      "EARLY_CHECKOUT_TIME_NOT_MET",
      `Checkout cannot be completed before the scheduled checkout time (${time12}) on ${formatCheckoutDateLabel(scheduledCheckOutDate)}. Current time is ${nowTime12}.`,
    );
  }
  if (today > scheduledCheckOutDate) {
    throw new AppError(
      400,
      "PAST_CHECKOUT_DATE",
      `Scheduled checkout date (${formatCheckoutDateLabel(scheduledCheckOutDate)} • ${time12}) has passed. Extend the stay or update the booking checkout date before completing checkout.`,
    );
  }
}

function resolveInspectionInfo(
  inspections: CheckoutInspectionRow[],
  hotelId: string,
  roomId: string,
  bookingCode: string,
  stayStatus: CheckoutStayStatusKey,
  auditMeta: Record<string, unknown> | undefined,
): {
  inspectionKey: CheckoutInspectionKey;
  inspectionLabel: string;
  inspectionTone: "success" | "warning" | "error" | "muted";
  inspectionRemarks: string | null;
} {
  if (stayStatus === "checked-out" && auditMeta && typeof auditMeta.inspectionLabel === "string") {
    const label = auditMeta.inspectionLabel;
    return {
      inspectionKey: label === "Cleared" ? "cleared" : "pending",
      inspectionLabel: label,
      inspectionTone: label === "Cleared" ? "success" : "muted",
      inspectionRemarks:
        typeof auditMeta.remarks === "string" && auditMeta.remarks.trim()
          ? auditMeta.remarks
          : null,
    };
  }

  const bookingCodeLower = bookingCode.trim().toLowerCase();
  const roomInspections = inspections.filter(
    (item) => item.hotelId === hotelId && item.roomId === roomId,
  );
  const matched =
    roomInspections.find(
      (item) =>
        item.reservationRef && item.reservationRef.trim().toLowerCase() === bookingCodeLower,
    ) ??
    roomInspections.find((item) => item.inspectionType.toLowerCase().includes("checkout")) ??
    roomInspections[0];

  if (!matched) {
    return {
      inspectionKey: "pending",
      inspectionLabel: "Pending Audit",
      inspectionTone: "muted",
      inspectionRemarks: null,
    };
  }

  const status = matched.overallStatus;
  if (status === "Passed" || status === "Approved") {
    return {
      inspectionKey: "cleared",
      inspectionLabel: "Cleared",
      inspectionTone: "success",
      inspectionRemarks: matched.remarks,
    };
  }
  if (status === "In Progress") {
    return {
      inspectionKey: "inspecting",
      inspectionLabel: "Inspecting",
      inspectionTone: "warning",
      inspectionRemarks: matched.remarks,
    };
  }
  if (status === "Issues Flagged") {
    return {
      inspectionKey: "flagged",
      inspectionLabel: "Issues Flagged",
      inspectionTone: "error",
      inspectionRemarks: matched.remarks,
    };
  }
  return {
    inspectionKey: "pending",
    inspectionLabel: "Pending Audit",
    inspectionTone: "warning",
    inspectionRemarks: matched.remarks,
  };
}

function resolveStayMiscCharges(
  charges: CheckoutMiscChargeRow[],
  hotelId: string,
  roomId: string,
  bookingCode: string,
  stayStatus: CheckoutStayStatusKey,
): CheckoutChargeItemDto[] {
  const codeLower = bookingCode.trim().toLowerCase();
  return charges
    .filter((ch) => {
      if (ch.hotelId !== hotelId) return false;
      if (ch.bookingRef && ch.bookingRef.trim().toLowerCase() === codeLower) {
        return true;
      }
      if (!ch.bookingRef && stayStatus === "checked-in" && ch.roomId === roomId) {
        return true;
      }
      return false;
    })
    .map((ch) => ({
      id: ch.id,
      chargeCode: ch.chargeCode,
      chargeCategory: ch.chargeCategory,
      description: ch.description,
      gstRate: Number(ch.gstRate) || 0,
      amount: Number(ch.amount) || 0,
      folioStatus: ch.folioStatus,
    }));
}

function isUnsettledMiscCharge(folioStatus: string): boolean {
  const normalized = folioStatus.trim().toLowerCase();
  return (
    normalized !== "voided" &&
    normalized !== "draft" &&
    normalized !== "settled" &&
    normalized !== "paid"
  );
}

function buildPendingFolioLabel(
  pendingBalance: number,
  roomBalanceDue: number,
  miscCharges: CheckoutChargeItemDto[],
): string {
  if (pendingBalance <= 0.01) {
    return "₹0 (Settled)";
  }
  const unpaidMisc = miscCharges.filter((c) => isUnsettledMiscCharge(c.folioStatus));
  if (roomBalanceDue > 0.01 && unpaidMisc.length > 0) {
    return `${formatInrAmount(pendingBalance)} (Room + ${unpaidMisc[0]!.chargeCategory})`;
  }
  if (unpaidMisc.length > 0) {
    const label = unpaidMisc.length === 1 ? unpaidMisc[0]!.chargeCategory : "Misc Charges";
    return `${formatInrAmount(pendingBalance)} (${label})`;
  }
  return `${formatInrAmount(pendingBalance)} (Room Balance)`;
}

export async function listCheckoutsWorkspace(userId: string, query: ListCheckoutsQuery) {
  const access = await requireActiveAccess(userId);
  const scope = resolveHotelScopeForCheckouts(access);

  const authorizedHotels =
    scope === "all"
      ? await listHotels({ status: "active" })
      : await listHotels({ status: "active", ids: scope });

  const allowedHotelIds = authorizedHotels.map((h) => h.id);
  const hotelIdsToLoad =
    query.hotelId !== "all" && allowedHotelIds.includes(query.hotelId)
      ? [query.hotelId]
      : allowedHotelIds;

  const [categories, sourcesData, allocPaymentRows] = await Promise.all([
    listCategoriesByHotels(allowedHotelIds),
    listCheckoutSourceRecords(hotelIdsToLoad),
    hotelIdsToLoad.length > 0
      ? db
          .select({
            allocationId: paymentTransactions.allocationId,
            amount: paymentTransactions.amount,
          })
          .from(paymentTransactions)
          .where(
            and(
              inArray(paymentTransactions.hotelId, hotelIdsToLoad),
              inArray(paymentTransactions.status, ["succeeded", "captured"]),
            ),
          )
      : Promise.resolve([]),
  ]);

  const paidByAllocationId = new Map<string, number>();
  for (const pay of allocPaymentRows) {
    if (pay.allocationId) {
      paidByAllocationId.set(
        pay.allocationId,
        (paidByAllocationId.get(pay.allocationId) ?? 0) + (Number(pay.amount) || 0),
      );
    }
  }

  const today = todayIsoDate();
  const currentTime = currentIstTime24();
  const auditByEntityId = new Map<string, CheckoutAuditRow>();
  for (const audit of sourcesData.checkoutAudits) {
    if (audit.entityId && !auditByEntityId.has(audit.entityId)) {
      auditByEntityId.set(audit.entityId, audit);
    }
  }

  const walkInAllocationIds = new Set<string>();
  const stays: CheckoutStayDto[] = [];

  for (const row of sourcesData.walkIns) {
    if (row.allocationId) walkInAllocationIds.add(row.allocationId);
    const { sourceKey, sourceLabel } = mapAllocationSourceToKeys(
      row.allocationSource ?? "walk_in",
      row.channelName,
    );
    const stayStatus: CheckoutStayStatusKey =
      row.bookingStatus === "checked_out" ? "checked-out" : "checked-in";
    const roomChargesTotal = Number(row.totalPayable) || 0;
    const rawAdvance = row.paymentMode === "later" ? 0 : Number(row.advanceAmount) || 0;
    const miscItems = resolveStayMiscCharges(
      sourcesData.miscCharges,
      row.hotelId,
      row.roomId,
      row.bookingCode,
      stayStatus,
    );
    const miscChargesTotal = miscItems.reduce((sum, item) => sum + item.amount, 0);
    const unpaidMiscTotal =
      stayStatus === "checked-out"
        ? 0
        : miscItems
            .filter((item) => isUnsettledMiscCharge(item.folioStatus))
            .reduce((sum, item) => sum + item.amount, 0);

    const roomBalanceDue =
      stayStatus === "checked-out" ? 0 : Math.max(0, Number((roomChargesTotal - rawAdvance).toFixed(2)));
    const pendingBalance =
      stayStatus === "checked-out"
        ? 0
        : Math.max(0, Number((roomChargesTotal + unpaidMiscTotal - rawAdvance).toFixed(2)));
    const folioKey: CheckoutFolioKey = pendingBalance > 0.01 ? "pending" : "settled";

    const audit = auditByEntityId.get(row.walkInId);
    const inspection = resolveInspectionInfo(
      sourcesData.inspections,
      row.hotelId,
      row.roomId,
      row.bookingCode,
      stayStatus,
      audit?.metadata,
    );

    const actionMode: CheckoutActionMode =
      stayStatus === "checked-out"
        ? "view_details"
        : folioKey === "pending"
          ? "settle_and_checkout"
          : "complete_checkout";

    stays.push({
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
      roomStatus: row.roomStatus,
      sourceKey,
      sourceLabel,
      checkInDate: row.checkInDate,
      checkOutDate: row.checkOutDate,
      expectedCheckoutTime24: normalizeCheckoutTime(row.hotelCheckOutTime).time24,
      expectedCheckoutTime12: normalizeCheckoutTime(row.hotelCheckOutTime).time12,
      expectedCheckoutTimeLabel: formatCheckoutTimeLabel(
        row.hotelCheckOutTime,
        row.checkOutDate,
        today,
      ),
      actualCheckInAt: row.actualCheckInAt ? row.actualCheckInAt.toISOString() : null,
      actualCheckoutAt:
        stayStatus === "checked-out"
          ? (audit?.createdAt.toISOString() ?? row.updatedAt.toISOString())
          : null,
      inspectionKey: inspection.inspectionKey,
      inspectionLabel: inspection.inspectionLabel,
      inspectionTone: inspection.inspectionTone,
      inspectionRemarks: inspection.inspectionRemarks,
      roomChargesTotal,
      miscChargesTotal,
      unpaidMiscTotal,
      advancePaid: rawAdvance,
      finalTotalPayable: roomChargesTotal + miscChargesTotal,
      pendingBalance,
      pendingFolioLabel: buildPendingFolioLabel(pendingBalance, roomBalanceDue, miscItems),
      folioKey,
      paymentMode: row.paymentMode,
      stayStatus,
      stayStatusLabel: stayStatus === "checked-out" ? "Checked Out" : "Checked In",
      miscCharges: miscItems,
      actionMode,
    });
  }

  for (const alloc of sourcesData.allocations) {
    if (walkInAllocationIds.has(alloc.allocationId)) continue;

    const { sourceKey, sourceLabel } = mapAllocationSourceToKeys(alloc.source, alloc.channelName);
    const stayStatus: CheckoutStayStatusKey =
      alloc.status === "checked_out" ? "checked-out" : "checked-in";
    const nights = calculateStayNights(alloc.checkInDate, alloc.checkOutDate);
    const fallbackTotal = nights * (Number(alloc.categoryBaseRate) || 0);
    const roomChargesTotal =
      alloc.otaGrossAmount != null ? Number(alloc.otaGrossAmount) || 0 : fallbackTotal;
    const isPrepaid = alloc.otaPaymentType === "ota_prepaid";
    const audit = auditByEntityId.get(alloc.allocationId);
    const settledFromAudit =
      audit?.metadata && typeof audit.metadata.collectedAmount === "number"
        ? audit.metadata.collectedAmount
        : 0;
    const recordedAllocPayments = paidByAllocationId.get(alloc.allocationId) ?? 0;
    const advancePaid =
      stayStatus === "checked-out"
        ? roomChargesTotal
        : isPrepaid
          ? roomChargesTotal
          : Math.max(settledFromAudit, recordedAllocPayments);

    const miscItems = resolveStayMiscCharges(
      sourcesData.miscCharges,
      alloc.hotelId,
      alloc.roomId,
      alloc.bookingCode,
      stayStatus,
    );
    const miscChargesTotal = miscItems.reduce((sum, item) => sum + item.amount, 0);
    const unpaidMiscTotal =
      stayStatus === "checked-out"
        ? 0
        : miscItems
            .filter((item) => isUnsettledMiscCharge(item.folioStatus))
            .reduce((sum, item) => sum + item.amount, 0);
    const roomBalanceDue =
      stayStatus === "checked-out" ? 0 : Math.max(0, Number((roomChargesTotal - advancePaid).toFixed(2)));
    const pendingBalance =
      stayStatus === "checked-out"
        ? 0
        : Math.max(0, Number((roomChargesTotal + unpaidMiscTotal - advancePaid).toFixed(2)));
    const folioKey: CheckoutFolioKey = pendingBalance > 0.01 ? "pending" : "settled";

    const inspection = resolveInspectionInfo(
      sourcesData.inspections,
      alloc.hotelId,
      alloc.roomId,
      alloc.bookingCode,
      stayStatus,
      audit?.metadata,
    );

    const actionMode: CheckoutActionMode =
      stayStatus === "checked-out"
        ? "view_details"
        : folioKey === "pending"
          ? "settle_and_checkout"
          : "complete_checkout";

    stays.push({
      id: alloc.allocationId,
      recordKind: "allocation",
      bookingCode: alloc.bookingCode,
      guestName: alloc.guestName,
      guestPhone: alloc.guestPhone ?? "—",
      guestEmail: alloc.guestEmail ?? "—",
      hotelId: alloc.hotelId,
      hotelName: alloc.hotelName,
      categoryId: alloc.categoryId,
      categoryName: alloc.categoryName,
      roomId: alloc.roomId,
      roomNumber: alloc.roomNumber,
      roomFloor: alloc.roomFloor,
      roomStatus: alloc.roomStatus,
      sourceKey,
      sourceLabel,
      checkInDate: alloc.checkInDate,
      checkOutDate: alloc.checkOutDate,
      expectedCheckoutTime24: normalizeCheckoutTime(alloc.hotelCheckOutTime).time24,
      expectedCheckoutTime12: normalizeCheckoutTime(alloc.hotelCheckOutTime).time12,
      expectedCheckoutTimeLabel: formatCheckoutTimeLabel(
        alloc.hotelCheckOutTime,
        alloc.checkOutDate,
        today,
      ),
      actualCheckInAt: alloc.actualCheckInAt ? alloc.actualCheckInAt.toISOString() : null,
      actualCheckoutAt:
        stayStatus === "checked-out"
          ? (audit?.createdAt.toISOString() ?? alloc.updatedAt.toISOString())
          : null,
      inspectionKey: inspection.inspectionKey,
      inspectionLabel: inspection.inspectionLabel,
      inspectionTone: inspection.inspectionTone,
      inspectionRemarks: inspection.inspectionRemarks,
      roomChargesTotal,
      miscChargesTotal,
      unpaidMiscTotal,
      advancePaid,
      finalTotalPayable: roomChargesTotal + miscChargesTotal,
      pendingBalance,
      pendingFolioLabel: buildPendingFolioLabel(pendingBalance, roomBalanceDue, miscItems),
      folioKey,
      paymentMode: isPrepaid ? "ota_prepaid" : "later",
      stayStatus,
      stayStatusLabel: stayStatus === "checked-out" ? "Checked Out" : "Checked In",
      miscCharges: miscItems,
      actionMode,
    });
  }

  stays.sort((a, b) => {
    if (a.stayStatus !== b.stayStatus) {
      return a.stayStatus === "checked-in" ? -1 : 1;
    }
    return a.checkOutDate.localeCompare(b.checkOutDate);
  });

  const qLower = query.q.trim().toLowerCase();
  const filteredStays = stays.filter((item) => {
    if (item.stayStatus !== "checked-in") return false;
    if (query.hotelId !== "all" && item.hotelId !== query.hotelId) return false;
    if (query.categoryId !== "all" && item.categoryId !== query.categoryId) return false;
    if (query.inspection !== "all" && item.inspectionKey !== query.inspection) return false;
    if (query.folioStatus !== "all" && item.folioKey !== query.folioStatus) return false;
    if (query.stayStatus !== "all" && item.stayStatus !== query.stayStatus) return false;
    if (qLower) {
      const hay =
        `${item.bookingCode} ${item.guestName} ${item.roomNumber} ${item.categoryName} ${item.hotelName} ${item.sourceLabel}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

  return {
    today,
    currentTime,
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
    })),
    departures: filteredStays,
  };
}

export async function completeGuestCheckout(userId: string, input: CompleteCheckoutInput) {
  const access = await requireActiveAccess(userId);
  const checkoutTimestamp = new Date();
  const today = todayIsoDate();
  const nowTime24 = currentIstTime24(checkoutTimestamp);

  const txResult = await db.transaction(async (tx) => {
    let hotelId = "";
    let roomId = "";
    let categoryId = "";
    let allocationId: string | null = null;
    let bookingCode = "";
    let guestName = "";
    let checkOutDate = "";
    let channelName = "Front Desk Walk-In";
    let roomChargesTotal = 0;
    let currentAdvance = 0;
    let existingPaymentMode = "cash";

    if (input.recordKind === "walk_in") {
      const [row] = await tx
        .select()
        .from(walkInBookings)
        .where(eq(walkInBookings.id, input.recordId))
        .limit(1);
      if (!row) {
        throw new AppError(404, "NOT_FOUND", "Reservation not found.");
      }
      if (row.bookingStatus === "checked_out") {
        throw new AppError(409, "ALREADY_CHECKED_OUT", "Guest has already checked out.");
      }
      if (row.bookingStatus !== "checked_in") {
        throw new AppError(409, "INVALID_STATUS", "Only checked-in guests can be checked out.");
      }

      hotelId = row.hotelId;
      roomId = row.roomId;
      categoryId = row.categoryId;
      allocationId = row.allocationId;
      bookingCode = row.bookingCode;
      guestName = row.guestName;
      checkOutDate = row.checkOutDate;
      roomChargesTotal = Number(row.totalPayable) || 0;
      currentAdvance = row.paymentMode === "later" ? 0 : Number(row.advanceAmount) || 0;
      existingPaymentMode = row.paymentMode;
    } else {
      const [alloc] = await tx
        .select()
        .from(roomAllocations)
        .where(eq(roomAllocations.id, input.recordId))
        .limit(1);
      if (!alloc) {
        throw new AppError(404, "NOT_FOUND", "Reservation allocation not found.");
      }
      if (alloc.status === "checked_out") {
        throw new AppError(409, "ALREADY_CHECKED_OUT", "Guest has already checked out.");
      }
      if (alloc.status !== "checked_in") {
        throw new AppError(409, "INVALID_STATUS", "Only checked-in stays can be checked out.");
      }

      const [otaRow] = await tx
        .select({
          grossAmount: otaReservations.grossAmount,
          paymentCollectionType: otaReservations.paymentCollectionType,
        })
        .from(otaReservations)
        .where(eq(otaReservations.allocationId, alloc.id))
        .limit(1);

      const [catRow] = await tx
        .select({ baseRate: roomCategories.baseRate })
        .from(roomCategories)
        .where(eq(roomCategories.id, alloc.categoryId))
        .limit(1);

      const nights = calculateStayNights(alloc.checkInDate, alloc.checkOutDate);
      hotelId = alloc.hotelId;
      roomId = alloc.roomId;
      categoryId = alloc.categoryId;
      allocationId = alloc.id;
      bookingCode = alloc.reservationCode;
      guestName = alloc.guestName;
      checkOutDate = alloc.checkOutDate;
      channelName = alloc.channelName ?? (alloc.source === "ota" ? "OTA Channel" : "Front Desk");
      roomChargesTotal =
        otaRow?.grossAmount != null
          ? Number(otaRow.grossAmount) || 0
          : nights * (Number(catRow?.baseRate) || 0);
      const recordedPayments =
        otaRow?.paymentCollectionType === "ota_prepaid"
          ? roomChargesTotal
          : (
              await tx
                .select({ amount: paymentTransactions.amount })
                .from(paymentTransactions)
                .where(
                  and(
                    eq(paymentTransactions.allocationId, alloc.id),
                    inArray(paymentTransactions.status, ["succeeded", "captured"]),
                  ),
                )
            ).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
      currentAdvance = recordedPayments;
      existingPaymentMode =
        otaRow?.paymentCollectionType === "ota_prepaid" ? "ota_prepaid" : "later";
    }

    if (!canPerformCheckout(access, hotelId)) {
      throw new AppError(403, "FORBIDDEN", "You do not have permission to complete checkouts.");
    }

    const [hotelRow] = await tx
      .select({ checkOutTime: hotels.checkOutTime })
      .from(hotels)
      .where(eq(hotels.id, hotelId))
      .limit(1);

    assertCheckoutAllowedForSchedule(
      checkOutDate,
      hotelRow?.checkOutTime,
      today,
      nowTime24,
      input.confirmScheduleOverride,
    );

    const roomChargesRows = await tx
      .select({
        id: miscellaneousCharges.id,
        bookingRef: miscellaneousCharges.bookingRef,
        roomId: miscellaneousCharges.roomId,
        amount: miscellaneousCharges.amount,
        folioStatus: miscellaneousCharges.folioStatus,
      })
      .from(miscellaneousCharges)
      .where(
        and(
          eq(miscellaneousCharges.hotelId, hotelId),
          ne(miscellaneousCharges.folioStatus, "Voided"),
          ne(miscellaneousCharges.folioStatus, "Draft"),
          ne(miscellaneousCharges.folioStatus, "Settled"),
          ne(miscellaneousCharges.folioStatus, "Paid"),
          or(
            eq(miscellaneousCharges.bookingRef, bookingCode),
            eq(miscellaneousCharges.roomId, roomId),
          ),
        ),
      );

    const matchingUnpaidMisc = roomChargesRows.filter((ch) => {
      if (!isUnsettledMiscCharge(ch.folioStatus)) return false;
      if (ch.bookingRef && ch.bookingRef.trim().toLowerCase() === bookingCode.trim().toLowerCase()) {
        return true;
      }
      return !ch.bookingRef && ch.roomId === roomId;
    });

    const unpaidMiscTotal = matchingUnpaidMisc.reduce((sum, ch) => sum + (Number(ch.amount) || 0), 0);
    const roomBalanceDue = Math.max(0, Number((roomChargesTotal - currentAdvance).toFixed(2)));
    const totalBalanceDue = Math.max(
      0,
      Number((roomChargesTotal + unpaidMiscTotal - currentAdvance).toFixed(2)),
    );

    if (totalBalanceDue > 0.01) {
      if (!input.collectBalance || input.collectedAmount + 0.01 < totalBalanceDue) {
        throw new AppError(
          400,
          "SETTLEMENT_REQUIRED",
          `Pending folio balance of ${formatInrAmount(totalBalanceDue)} must be settled before completing checkout.`,
        );
      }
    }

    const targetRoom = await lockRoomRow(roomId, tx);
    if (!targetRoom || targetRoom.hotel_id !== hotelId) {
      throw new AppError(404, "ROOM_NOT_FOUND", "Assigned room was not found.");
    }

    if (input.recordKind === "walk_in") {
      const nextAdvance = Math.min(
        roomChargesTotal,
        currentAdvance + (input.collectBalance ? Math.min(roomBalanceDue, input.collectedAmount) : 0),
      );
      const nextPaymentMode =
        input.collectBalance && input.collectedAmount > 0 && existingPaymentMode === "later"
          ? input.paymentMode
          : existingPaymentMode;

      await tx
        .update(walkInBookings)
        .set({
          bookingStatus: "checked_out",
          advanceAmount: nextAdvance.toFixed(2),
          paymentMode: nextPaymentMode,
          updatedAt: checkoutTimestamp,
        })
        .where(eq(walkInBookings.id, input.recordId));

      if (allocationId) {
        await tx
          .update(roomAllocations)
          .set({
            status: "checked_out",
            updatedAt: checkoutTimestamp,
          })
          .where(eq(roomAllocations.id, allocationId));
      }
    } else if (allocationId) {
      await tx
        .update(roomAllocations)
        .set({
          status: "checked_out",
          updatedAt: checkoutTimestamp,
        })
        .where(eq(roomAllocations.id, allocationId));
    }

    if (matchingUnpaidMisc.length > 0 && (input.collectBalance || totalBalanceDue <= 0.01)) {
      for (const ch of matchingUnpaidMisc) {
        await tx
          .update(miscellaneousCharges)
          .set({
            folioStatus: "Settled",
            updatedAt: checkoutTimestamp,
          })
          .where(eq(miscellaneousCharges.id, ch.id));
      }
    }

    if (input.collectBalance && input.collectedAmount > 0.01) {
      const normalizedMethod =
        input.paymentMode === "upi"
          ? "upi"
          : input.paymentMode === "edc"
            ? "card"
            : "cash";
      await tx.insert(paymentTransactions).values({
        hotelId,
        walkInId: input.recordKind === "walk_in" ? input.recordId : null,
        allocationId: allocationId ?? null,
        bookingCode,
        guestName,
        paymentType: normalizedMethod === "cash" ? "payment" : "edc",
        method: normalizedMethod,
        flow: normalizedMethod === "cash" ? "counter" : "terminal",
        provider: normalizedMethod === "cash" ? "cash-desk" : "checkout-desk",
        amount: input.collectedAmount.toFixed(2),
        currency: "INR",
        status: "succeeded",
        idempotencyKey: `checkout-${bookingCode}-${checkoutTimestamp.getTime()}`,
        receivedBy: userId,
        notes:
          unpaidMiscTotal > 0
            ? `Checkout settlement (Room + Misc incl. GST)`
            : `Checkout balance settlement`,
        createdBy: userId,
        createdAt: checkoutTimestamp,
        updatedAt: checkoutTimestamp,
      });
    }

    let inspectionLabel = "Pending Audit";
    if (input.inspectionAction === "mark_passed") {
      inspectionLabel = "Cleared";
      const [existingInspection] = await tx
        .select({ id: roomInspectionsVerifications.id })
        .from(roomInspectionsVerifications)
        .where(
          and(
            eq(roomInspectionsVerifications.hotelId, hotelId),
            eq(roomInspectionsVerifications.roomId, targetRoom.id),
          ),
        )
        .limit(1);

      if (existingInspection) {
        await tx
          .update(roomInspectionsVerifications)
          .set({
            overallStatus: "Passed",
            reservationRef: bookingCode,
            guestName,
            remarks: input.remarks?.trim() || "Cleared during checkout",
            updatedAt: checkoutTimestamp,
          })
          .where(eq(roomInspectionsVerifications.id, existingInspection.id));
      } else {
        await tx.insert(roomInspectionsVerifications).values({
          hotelId,
          roomId: targetRoom.id,
          roomNumber: targetRoom.room_number,
          categoryId,
          inspectionType: "Checkout Audit",
          guestName,
          reservationRef: bookingCode,
          inspectedBy: userId,
          overallStatus: "Passed",
          remarks: input.remarks?.trim() || "Cleared during checkout",
        });
      }
    } else if (input.inspectionAction === "schedule_audit") {
      inspectionLabel = "Pending Audit";
      await tx.insert(roomInspectionsVerifications).values({
        hotelId,
        roomId: targetRoom.id,
        roomNumber: targetRoom.room_number,
        categoryId,
        inspectionType: "Checkout Audit",
        guestName,
        reservationRef: bookingCode,
        inspectedBy: userId,
        overallStatus: "Pending",
        remarks: input.remarks?.trim() || "Queued for checkout room inspection",
      });
    } else {
      const [existingInspection] = await tx
        .select({ overallStatus: roomInspectionsVerifications.overallStatus })
        .from(roomInspectionsVerifications)
        .where(
          and(
            eq(roomInspectionsVerifications.hotelId, hotelId),
            eq(roomInspectionsVerifications.roomId, targetRoom.id),
          ),
        )
        .limit(1);
      if (
        existingInspection?.overallStatus === "Passed" ||
        existingInspection?.overallStatus === "Approved"
      ) {
        inspectionLabel = "Cleared";
      } else if (existingInspection?.overallStatus) {
        inspectionLabel = existingInspection.overallStatus;
      }
    }

    const nextStatus = input.nextRoomStatus;
    if (targetRoom.status !== nextStatus) {
      await tx
        .update(rooms)
        .set({ status: nextStatus, updatedAt: checkoutTimestamp })
        .where(eq(rooms.id, targetRoom.id));

      await tx.insert(roomStatusHistory).values({
        hotelId,
        roomId: targetRoom.id,
        previousStatus: targetRoom.status,
        newStatus: nextStatus,
        changedBy: userId,
        reason: `Guest ${guestName} checked out (${bookingCode})`,
        source: "checkout",
      });
    }

    return {
      hotelId,
      categoryId,
      roomId: targetRoom.id,
      roomNumber: targetRoom.room_number,
      bookingCode,
      guestName,
      channelName,
      collectedAmount: input.collectBalance ? input.collectedAmount : 0,
      paymentMode: input.paymentMode,
      finalTotalPayable: roomChargesTotal + unpaidMiscTotal,
      nextRoomStatus: nextStatus,
      inspectionLabel,
    };
  });

  await Promise.all([
    writeAuditLog({
      userId,
      hotelId: txResult.hotelId,
      action: "checkouts.complete",
      entityType: "checkout",
      entityId: input.recordId,
      metadata: {
        recordKind: input.recordKind,
        bookingCode: txResult.bookingCode,
        guestName: txResult.guestName,
        roomNumber: txResult.roomNumber,
        collectedAmount: txResult.collectedAmount,
        paymentMode: txResult.paymentMode,
        finalTotalPayable: txResult.finalTotalPayable,
        nextRoomStatus: txResult.nextRoomStatus,
        inspectionLabel: txResult.inspectionLabel,
        scheduleOverrideConfirmed: input.confirmScheduleOverride,
        remarks: input.remarks ?? null,
        actualCheckoutAt: checkoutTimestamp.toISOString(),
      },
    }),
    triggerOtaAvailabilityRecalculation({
      hotelId: txResult.hotelId,
      channelName: txResult.channelName,
      triggerEvent: "guest_checked_out",
      affectedCategoryId: txResult.categoryId,
      affectedRoomId: txResult.roomId,
      triggeredBy: userId,
    }),
  ]);

  return {
    checkedOut: {
      bookingCode: txResult.bookingCode,
      guestName: txResult.guestName,
      roomNumber: txResult.roomNumber,
      collectedAmount: txResult.collectedAmount,
      nextRoomStatus: txResult.nextRoomStatus,
      actualCheckoutAt: checkoutTimestamp.toISOString(),
    },
  };
}

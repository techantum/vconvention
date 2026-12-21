import { and, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  miscellaneousCharges,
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
  findRoomAvailabilityConflict,
  formatRoomConflictWarning,
  type RoomOccupiedWindow,
} from "@/lib/reservations/availability";
import {
  todayIsoDate,
  type RoomStatus,
} from "@/lib/rooms/rules";
import { AppError } from "@/lib/utils/api";
import {
  mapAllocationSourceToKeys,
  mapEditSourceToAllocation,
  mapEditStatusToDb,
  type ListReservationsQuery,
  type ReservationEditStatus,
  type ReservationStatusFilter,
  type UpdateReservationInput,
} from "@/lib/validations/reservations";
import { listHotels } from "@/server/repositories/hotel-repository";
import { listChannelConnectionsByHotelIds } from "@/server/repositories/ota-repository";
import {
  findReservationById,
  listReservationsForHotels,
  type JoinedReservationRow,
} from "@/server/repositories/reservation-repository";
import {
  findCategoryById,
  listCategoriesByHotels,
  listRoomsWithFilters,
  lockRoomRow,
} from "@/server/repositories/room-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";
import { assertCategoryCapacityForNewBooking } from "@/server/services/category-capacity-guard";
import { triggerOtaAvailabilityRecalculation } from "@/server/services/ota-sync-service";
import {
  normalizePaymentCategory,
  resolveEffectiveGstFlag,
} from "@/lib/payments/payment-tax";

export type ReservationDto = {
  id: string;
  walkInId: string | null;
  allocationId: string | null;
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  hotelId: string;
  hotelName: string;
  roomId: string;
  roomNumber: string;
  categoryId: string;
  categoryName: string;
  sourceKey: string;
  sourceLabel: string;
  checkInDate: string;
  checkOutDate: string;
  roomTariff: number;
  gstAmount: number;
  roomChargesTotal: number;
  miscChargesTotal: number;
  miscGstTotal: number;
  totalPayable: number;
  advanceAmount: number;
  dueAmount: number;
  adults: number;
  children: number;
  idProofType: string;
  specialRequests: string;
  paymentMode: string;
  paymentCategory: "online" | "offline";
  gstApplicable: boolean;
  taxExemptionReason: string | null;
  paymentLabel: string;
  paymentTone: "success" | "warning" | "muted";
  status: "confirmed" | "checked_in" | "checked_out" | "cancelled";
  statusFilterKey: Exclude<ReservationStatusFilter, "all">;
  statusEditKey: ReservationEditStatus;
  statusLabel: string;
  statusTone: "success" | "info" | "warning" | "muted" | "error";
  isPendingPayment: boolean;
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

function resolveHotelScopeForReservations(access: AccessContext): "all" | string[] {
  const permissionCandidates = [
    "all_reservations.view",
    "walk_in_booking.view",
    "walk_in_booking.create",
    "reservations_check_in.view",
    "room_availability.view",
    "hotels.view",
  ];

  for (const perm of permissionCandidates) {
    if (hasGlobalPermission(access, perm)) return "all";
  }

  const ids = new Set<string>();
  for (const perm of permissionCandidates) {
    const scope = hotelIdsForPermission(access, perm);
    if (Array.isArray(scope)) {
      for (const id of scope) ids.add(id);
    }
  }
  return [...ids];
}

function canEditReservationForHotel(access: AccessContext, hotelId: string): boolean {
  return (
    hasPermission(access, "all_reservations.update", hotelId) ||
    hasPermission(access, "all_reservations.edit", hotelId)
  );
}

function formatPaymentInfo(
  paymentMode: string,
  advanceAmount: number,
  totalPayable: number,
): {
  paymentLabel: string;
  paymentTone: "success" | "warning" | "muted";
  isPendingPayment: boolean;
  dueAmount: number;
} {
  const dueAmount = Math.max(0, Number((totalPayable - advanceAmount).toFixed(2)));
  const modeLabel =
    paymentMode === "upi"
      ? "UPI"
      : paymentMode === "edc"
        ? "Card"
        : paymentMode === "cash"
          ? "Cash"
          : "Pay Later";

  if (paymentMode === "later" || (totalPayable > 0 && advanceAmount <= 0)) {
    return {
      paymentLabel: "Pending",
      paymentTone: "warning",
      isPendingPayment: true,
      dueAmount: totalPayable > 0 ? dueAmount : 0,
    };
  }

  if (dueAmount > 0.01) {
    return {
      paymentLabel: `Partial (${modeLabel})`,
      paymentTone: "warning",
      isPendingPayment: true,
      dueAmount,
    };
  }

  return {
    paymentLabel: `Paid (${modeLabel})`,
    paymentTone: "success",
    isPendingPayment: false,
    dueAmount: 0,
  };
}

type MiscChargeSummaryRow = {
  hotelId: string;
  roomId: string | null;
  bookingRef: string | null;
  amount: number;
  quantity: number;
  unitRate: number;
  gstRate: number;
  folioStatus: string;
};

function isActiveBillingMiscStatus(folioStatus: string): boolean {
  const s = folioStatus.trim().toLowerCase();
  return s !== "voided" && s !== "draft";
}

function isUnsettledBillingMiscStatus(folioStatus: string): boolean {
  const s = folioStatus.trim().toLowerCase();
  return s !== "voided" && s !== "draft" && s !== "settled" && s !== "paid";
}

function computeMiscChargeGst(item: MiscChargeSummaryRow): number {
  const amount = Number(item.amount) || 0;
  const gstRate = Number(item.gstRate) || 0;
  if (amount <= 0 || gstRate <= 0) return 0;
  const taxable = Math.round(amount / (1 + gstRate / 100));
  return Math.max(0, amount - taxable);
}

function toReservationDto(
  row: JoinedReservationRow,
  hotelMiscCharges: MiscChargeSummaryRow[] = [],
): ReservationDto {
  const { sourceKey, sourceLabel } = mapAllocationSourceToKeys(row.source, row.channelName);
  const roomChargesTotal = Number(row.totalPayable) || 0;
  const gstAmount = Number(row.gstAmount) || 0;
  const roomTariff = Number(row.roomTariff) || Math.max(0, roomChargesTotal - gstAmount);
  const matchedMisc = hotelMiscCharges.filter((ch) => {
    if (ch.hotelId !== row.hotelId || !isActiveBillingMiscStatus(ch.folioStatus)) return false;
    if (
      ch.bookingRef &&
      ch.bookingRef.trim().toLowerCase() === row.bookingCode.trim().toLowerCase()
    ) {
      return true;
    }
    return !ch.bookingRef && row.status === "checked_in" && ch.roomId === row.roomId;
  });

  // Misc charge `amount` is already GST-inclusive; never re-apply GST on top of it.
  const miscChargesTotal = matchedMisc.reduce((sum, ch) => sum + (Number(ch.amount) || 0), 0);
  const miscGstTotal = matchedMisc.reduce((sum, ch) => sum + computeMiscChargeGst(ch), 0);
  const unsettledMiscTotal = matchedMisc
    .filter((ch) => isUnsettledBillingMiscStatus(ch.folioStatus))
    .reduce((sum, ch) => sum + (Number(ch.amount) || 0), 0);

  const totalPayable = Number((roomChargesTotal + miscChargesTotal).toFixed(2));
  const advanceAmount = Number(row.advanceAmount) || 0;
  const effectivePayableForBalance = Number((roomChargesTotal + unsettledMiscTotal).toFixed(2));
  const payment = formatPaymentInfo(row.paymentMode, advanceAmount, effectivePayableForBalance);
  const isActiveBooking = row.status !== "cancelled" && row.status !== "checked_out";
  const hasPendingPayment = isActiveBooking && payment.isPendingPayment;

  let statusFilterKey: ReservationDto["statusFilterKey"] = "confirmed";
  let statusEditKey: ReservationEditStatus = "confirmed";
  let statusLabel = "Confirmed";
  let statusTone: ReservationDto["statusTone"] = "success";

  if (row.status === "cancelled") {
    statusFilterKey = "cancelled";
    statusEditKey = "cancelled";
    statusLabel = "Cancelled";
    statusTone = "error";
  } else if (row.status === "checked_out") {
    statusFilterKey = "checked-out";
    statusEditKey = "checked-out";
    statusLabel = "Checked Out";
    statusTone = "muted";
  } else if (row.status === "checked_in") {
    statusFilterKey = "checked-in";
    statusEditKey = "checked-in";
    statusLabel = "Checked In";
    statusTone = "info";
  } else if (hasPendingPayment) {
    statusFilterKey = "pending-payment";
    statusEditKey = "pending";
    statusLabel = "Pending Payment";
    statusTone = "warning";
  }

  return {
    id: row.id,
    walkInId: row.walkInId,
    allocationId: row.allocationId,
    bookingCode: row.bookingCode,
    guestName: row.guestName,
    guestPhone: row.guestPhone,
    guestEmail: row.guestEmail,
    hotelId: row.hotelId,
    hotelName: row.hotelName,
    roomId: row.roomId,
    roomNumber: row.roomNumber,
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    sourceKey,
    sourceLabel,
    checkInDate: row.checkInDate,
    checkOutDate: row.checkOutDate,
    roomTariff,
    gstAmount,
    roomChargesTotal,
    miscChargesTotal,
    miscGstTotal,
    totalPayable,
    advanceAmount,
    dueAmount: isActiveBooking ? payment.dueAmount : 0,
    adults: Number(row.adults) || 1,
    children: Number(row.children) || 0,
    idProofType: row.idProofType ?? "",
    specialRequests: row.specialRequests ?? "",
    paymentMode: row.paymentMode,
    paymentCategory: normalizePaymentCategory(row.paymentCategory),
    gstApplicable: row.gstApplicable ?? true,
    taxExemptionReason: row.taxExemptionReason ?? null,
    paymentLabel: payment.paymentLabel,
    paymentTone: row.status === "cancelled" ? "muted" : payment.paymentTone,
    status: row.status,
    statusFilterKey,
    statusEditKey,
    statusLabel,
    statusTone,
    isPendingPayment: hasPendingPayment,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listReservationsWorkspace(userId: string, query: ListReservationsQuery) {
  const access = await requireActiveAccess(userId);
  const scope = resolveHotelScopeForReservations(access);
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

  const scopedHotelIds = selectedHotelId === "all" ? hotelIds : [selectedHotelId];
  const [allHotelRows, channelConnections, hotelMiscCharges] = await Promise.all([
    listReservationsForHotels(scopedHotelIds),
    listChannelConnectionsByHotelIds(scopedHotelIds),
    scopedHotelIds.length > 0
      ? db
          .select({
            hotelId: miscellaneousCharges.hotelId,
            roomId: miscellaneousCharges.roomId,
            bookingRef: miscellaneousCharges.bookingRef,
            amount: miscellaneousCharges.amount,
            quantity: miscellaneousCharges.quantity,
            unitRate: miscellaneousCharges.unitRate,
            gstRate: miscellaneousCharges.gstRate,
            folioStatus: miscellaneousCharges.folioStatus,
          })
          .from(miscellaneousCharges)
          .where(
            and(
              inArray(miscellaneousCharges.hotelId, scopedHotelIds),
              ne(miscellaneousCharges.folioStatus, "Voided"),
              ne(miscellaneousCharges.folioStatus, "Draft"),
            ),
          )
      : Promise.resolve([]),
  ]);
  const allDtos = allHotelRows.map((row) => toReservationDto(row, hotelMiscCharges));

  const sourceMap = new Map<string, string>();
  for (const item of allDtos) {
    if (item.sourceKey && !sourceMap.has(item.sourceKey)) {
      sourceMap.set(item.sourceKey, item.sourceLabel);
    }
  }
  for (const conn of channelConnections) {
    if (conn.status === "disconnected") continue;
    const mapped = mapAllocationSourceToKeys("ota", conn.channelName);
    if (mapped.sourceKey && !sourceMap.has(mapped.sourceKey)) {
      sourceMap.set(mapped.sourceKey, mapped.sourceLabel);
    }
  }
  const sources = Array.from(sourceMap.entries())
    .sort(([aKey, aLabel], [bKey, bLabel]) => {
      if (aKey === "walk-in") return -1;
      if (bKey === "walk-in") return 1;
      return aLabel.localeCompare(bLabel);
    })
    .map(([value, label]) => ({ value, label }));

  const nowMs = Date.now();
  const sevenDaysAgoMs = nowMs - 7 * 86_400_000;
  let recent7DaysCount = 0;
  let confirmedCount = 0;
  let checkedInCount = 0;
  let pendingPaymentCount = 0;
  let pendingPaymentAmount = 0;

  for (const item of allDtos) {
    if (Date.parse(item.createdAt) >= sevenDaysAgoMs) {
      recent7DaysCount += 1;
    }
    if (item.status === "confirmed") {
      confirmedCount += 1;
    } else if (item.status === "checked_in") {
      checkedInCount += 1;
    }
    if (item.isPendingPayment) {
      pendingPaymentCount += 1;
      pendingPaymentAmount += item.dueAmount;
    }
  }

  const normalizedQ = (query.q ?? "").trim().toLowerCase();
  const filtered = allDtos.filter((item) => {
    if (query.source !== "all" && item.sourceKey !== query.source) {
      return false;
    }
    if (query.status !== "all") {
      if (query.status === "pending-payment") {
        if (!item.isPendingPayment) return false;
      } else if (query.status === "confirmed") {
        if (item.status !== "confirmed") return false;
      } else if (item.statusFilterKey !== query.status) {
        return false;
      }
    }
    if (normalizedQ) {
      const haystack =
        `${item.bookingCode} ${item.guestName} ${item.guestPhone} ${item.hotelName} ${item.roomNumber} ${item.categoryName} ${item.sourceLabel}`.toLowerCase();
      if (!haystack.includes(normalizedQ)) return false;
    }
    return true;
  });

  return {
    hotels: authorizedHotels.map((h) => ({
      id: h.id,
      name: h.name,
      code: h.code,
    })),
    selectedHotelId,
    sources,
    summary: {
      totalReservations: allDtos.length,
      recent7DaysCount,
      confirmedCount,
      checkedInCount,
      pendingPaymentCount,
      pendingPaymentAmount: Number(pendingPaymentAmount.toFixed(2)),
    },
    reservations: filtered,
  };
}

type DbOrTx = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

async function listHotelOccupiedWindows(
  executor: DbOrTx,
  hotelId: string,
  options?: {
    roomId?: string;
    excludeAllocationId?: string | null;
    excludeWalkInId?: string | null;
  },
): Promise<RoomOccupiedWindow[]> {
  const { roomId, excludeAllocationId, excludeWalkInId } = options ?? {};

  const allocConditions = [
    eq(roomAllocations.hotelId, hotelId),
    inArray(roomAllocations.status, ["confirmed", "checked_in"]),
  ];
  if (roomId) allocConditions.push(eq(roomAllocations.roomId, roomId));
  if (excludeAllocationId) allocConditions.push(ne(roomAllocations.id, excludeAllocationId));

  const walkInConditions = [
    eq(walkInBookings.hotelId, hotelId),
    inArray(walkInBookings.bookingStatus, ["confirmed", "checked_in"]),
  ];
  if (roomId) walkInConditions.push(eq(walkInBookings.roomId, roomId));
  if (excludeWalkInId) walkInConditions.push(ne(walkInBookings.id, excludeWalkInId));
  if (excludeAllocationId) {
    const excludeLinkedAlloc = or(
      isNull(walkInBookings.allocationId),
      ne(walkInBookings.allocationId, excludeAllocationId),
    );
    if (excludeLinkedAlloc) walkInConditions.push(excludeLinkedAlloc);
  }

  const blockConditions = [eq(roomBlocks.hotelId, hotelId), eq(roomBlocks.status, "active")];
  if (roomId) blockConditions.push(eq(roomBlocks.roomId, roomId));

  const [allocRows, walkInRows, blockRows] = await Promise.all([
    executor
      .select({
        id: roomAllocations.id,
        roomId: roomAllocations.roomId,
        reservationCode: roomAllocations.reservationCode,
        guestName: roomAllocations.guestName,
        checkInDate: roomAllocations.checkInDate,
        checkOutDate: roomAllocations.checkOutDate,
      })
      .from(roomAllocations)
      .where(and(...allocConditions)),
    executor
      .select({
        allocationId: walkInBookings.allocationId,
        roomId: walkInBookings.roomId,
        bookingCode: walkInBookings.bookingCode,
        guestName: walkInBookings.guestName,
        checkInDate: walkInBookings.checkInDate,
        checkOutDate: walkInBookings.checkOutDate,
      })
      .from(walkInBookings)
      .where(and(...walkInConditions)),
    executor
      .select({
        roomId: roomBlocks.roomId,
        reason: roomBlocks.reason,
        startDate: roomBlocks.startDate,
        endDate: roomBlocks.endDate,
      })
      .from(roomBlocks)
      .where(and(...blockConditions)),
  ]);

  const allocById = new Map(allocRows.map((a) => [a.id, a]));
  const windows: RoomOccupiedWindow[] = allocRows.map((row) => ({
    kind: "booking",
    roomId: row.roomId,
    bookingCode: row.reservationCode,
    guestName: row.guestName,
    checkInDate: row.checkInDate,
    checkOutDate: row.checkOutDate,
  }));

  for (const walkIn of walkInRows) {
    const linkedAlloc = walkIn.allocationId ? allocById.get(walkIn.allocationId) : undefined;
    if (
      linkedAlloc &&
      linkedAlloc.roomId === walkIn.roomId &&
      linkedAlloc.checkInDate === walkIn.checkInDate &&
      linkedAlloc.checkOutDate === walkIn.checkOutDate
    ) {
      continue;
    }
    windows.push({
      kind: "booking",
      roomId: walkIn.roomId,
      bookingCode: walkIn.bookingCode,
      guestName: walkIn.guestName,
      checkInDate: walkIn.checkInDate,
      checkOutDate: walkIn.checkOutDate,
    });
  }

  for (const block of blockRows) {
    windows.push({
      kind: "block",
      roomId: block.roomId,
      bookingCode: "ROOM BLOCK",
      guestName: block.reason.replace(/_/g, " "),
      checkInDate: block.startDate,
      checkOutDate: block.endDate,
    });
  }

  return windows;
}

export async function getReservationDetailForEdit(userId: string, reservationId: string) {
  const access = await requireActiveAccess(userId);
  const scope = resolveHotelScopeForReservations(access);
  const row = await findReservationById(reservationId);
  if (!row) {
    throw new AppError(404, "NOT_FOUND", "Reservation not found.");
  }
  if (scope !== "all" && !scope.includes(row.hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this reservation.");
  }

  const [hotelCategories, hotelRooms, occupiedWindows] = await Promise.all([
    listCategoriesByHotels([row.hotelId], false),
    listRoomsWithFilters({ hotelIds: [row.hotelId] }),
    listHotelOccupiedWindows(db, row.hotelId, {
      excludeAllocationId: row.allocationId,
      excludeWalkInId: row.walkInId,
    }),
  ]);

  return {
    reservation: toReservationDto(row),
    categories: hotelCategories.map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
      status: c.status,
    })),
    rooms: hotelRooms
      .filter((r) => r.isActive || r.id === row.roomId)
      .map((r) => ({
        id: r.id,
        categoryId: r.categoryId,
        categoryName: r.categoryName,
        roomNumber: r.roomNumber,
        floor: r.floor,
        status: r.status,
      })),
    occupiedWindows,
  };
}

async function syncRoomStatusAfterChange(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  params: {
    hotelId: string;
    roomId: string;
    previousStatus: RoomStatus;
    nextStatus: RoomStatus;
    userId: string;
    reason: string;
  },
) {
  if (params.previousStatus === params.nextStatus) return;
  await tx
    .update(rooms)
    .set({ status: params.nextStatus, updatedAt: new Date() })
    .where(eq(rooms.id, params.roomId));

  await tx.insert(roomStatusHistory).values({
    hotelId: params.hotelId,
    roomId: params.roomId,
    previousStatus: params.previousStatus,
    newStatus: params.nextStatus,
    changedBy: params.userId,
    reason: params.reason,
    source: "reservation_update",
  });
}

export async function updateReservation(
  userId: string,
  reservationId: string,
  input: UpdateReservationInput,
) {
  const access = await requireActiveAccess(userId);
  const existing = await findReservationById(reservationId);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Reservation not found.");
  }

  if (!canEditReservationForHotel(access, existing.hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to edit reservations.");
  }

  const category = await findCategoryById(input.categoryId);
  if (!category || category.hotelId !== existing.hotelId) {
    throw new AppError(400, "INVALID_CATEGORY", "Selected room category does not belong to this hotel.");
  }

  if (existing.walkInId && !input.guestPhone) {
    throw new AppError(400, "VALIDATION_ERROR", "Guest mobile number is required.");
  }

  const { source, channelName } = mapEditSourceToAllocation(input.sourceKey);
  const { bookingStatus, markPendingPayment } = mapEditStatusToDb(input.statusKey);
  const today = todayIsoDate();

  const updatedResult = await db.transaction(async (tx) => {
    const targetRoom = await lockRoomRow(input.roomId, tx);
    if (!targetRoom || targetRoom.hotel_id !== existing.hotelId) {
      throw new AppError(404, "ROOM_NOT_FOUND", "Assigned room does not exist for this hotel.");
    }
    if (targetRoom.category_id !== input.categoryId) {
      throw new AppError(
        400,
        "CATEGORY_MISMATCH",
        `Room ${targetRoom.room_number} does not belong to the selected category.`,
      );
    }

    const oldRoom =
      existing.roomId !== input.roomId ? await lockRoomRow(existing.roomId, tx) : null;

    if (bookingStatus === "confirmed" || bookingStatus === "checked_in") {
      if (!targetRoom.is_active) {
        throw new AppError(409, "ROOM_INACTIVE", `Room ${targetRoom.room_number} is inactive.`);
      }
      if (
        (targetRoom.status === "maintenance" || targetRoom.status === "cleaning") &&
        input.roomId !== existing.roomId
      ) {
        throw new AppError(
          409,
          "ROOM_UNAVAILABLE",
          `Room ${targetRoom.room_number} is currently under ${targetRoom.status}.`,
        );
      }

      const occupiedWindows = await listHotelOccupiedWindows(tx, existing.hotelId, {
        roomId: targetRoom.id,
        excludeAllocationId: existing.allocationId,
        excludeWalkInId: existing.walkInId,
      });

      const conflict = findRoomAvailabilityConflict({
        roomId: targetRoom.id,
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        windows: occupiedWindows,
      });
      if (conflict) {
        throw new AppError(
          409,
          conflict.kind === "block" ? "ROOM_BLOCKED" : "ROOM_ALREADY_ALLOCATED",
          formatRoomConflictWarning(conflict, targetRoom.room_number),
        );
      }

      await assertCategoryCapacityForNewBooking(tx, {
        hotelId: existing.hotelId,
        categoryId: targetRoom.category_id,
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        excludeAllocationId: existing.allocationId,
      });
    }

    if (existing.allocationId) {
      await tx
        .update(roomAllocations)
        .set({
          roomId: targetRoom.id,
          categoryId: input.categoryId,
          guestName: input.guestName,
          source,
          channelName,
          checkInDate: input.checkInDate,
          checkOutDate: input.checkOutDate,
          status: bookingStatus,
          updatedAt: new Date(),
        })
        .where(eq(roomAllocations.id, existing.allocationId));
    }

    if (existing.walkInId) {
      const nextPaymentMode =
        input.paymentMode ??
        (markPendingPayment
          ? "later"
          : existing.paymentMode === "later"
            ? "upi"
            : existing.paymentMode);
      const nextAdvanceAmount =
        input.advanceAmount !== undefined
          ? Math.min(input.advanceAmount, input.totalPayable).toFixed(2)
          : nextPaymentMode === "later" || markPendingPayment
            ? "0.00"
            : Number(existing.advanceAmount) <= 0 || existing.paymentMode === "later"
              ? input.totalPayable.toFixed(2)
              : Math.min(Number(existing.advanceAmount), input.totalPayable).toFixed(2);

      const nextPaymentCategory = normalizePaymentCategory(
        input.paymentCategory ?? existing.paymentCategory,
      );
      const nextGstApplicable = resolveEffectiveGstFlag(
        nextPaymentCategory,
        input.gstApplicable ?? existing.gstApplicable ?? true,
      );
      const nextExemptionReason = nextGstApplicable
        ? null
        : (input.taxExemptionReason ?? existing.taxExemptionReason ?? "").trim() || null;

      await tx
        .update(walkInBookings)
        .set({
          roomId: targetRoom.id,
          categoryId: input.categoryId,
          guestName: input.guestName,
          guestPhone: input.guestPhone || existing.guestPhone,
          ...(input.guestEmail !== undefined ? { guestEmail: input.guestEmail } : {}),
          ...(input.adults !== undefined ? { adults: input.adults } : {}),
          ...(input.children !== undefined ? { children: input.children } : {}),
          ...(input.idProofType !== undefined && input.idProofType !== ""
            ? { idProofType: input.idProofType }
            : {}),
          ...(input.specialRequests !== undefined
            ? { specialRequests: input.specialRequests || null }
            : {}),
          checkInDate: input.checkInDate,
          checkOutDate: input.checkOutDate,
          bookingStatus,
          paymentMode: nextPaymentMode,
          paymentCategory: nextPaymentCategory,
          gstApplicable: nextGstApplicable,
          taxExemptionReason: nextExemptionReason,
          advanceAmount: nextAdvanceAmount,
          totalPayable: input.totalPayable.toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(walkInBookings.id, existing.walkInId));
    }

    const coversToday = input.checkInDate <= today && today < input.checkOutDate;

    if (oldRoom && (oldRoom.status === "occupied" || oldRoom.status === "reserved")) {
      await syncRoomStatusAfterChange(tx, {
        hotelId: existing.hotelId,
        roomId: oldRoom.id,
        previousStatus: oldRoom.status,
        nextStatus: "available",
        userId,
        reason: `Reservation ${existing.bookingCode} moved to Room ${targetRoom.room_number}`,
      });
    }

    if (bookingStatus === "cancelled" || bookingStatus === "checked_out") {
      if (targetRoom.status === "occupied" || targetRoom.status === "reserved") {
        await syncRoomStatusAfterChange(tx, {
          hotelId: existing.hotelId,
          roomId: targetRoom.id,
          previousStatus: targetRoom.status,
          nextStatus: "available",
          userId,
          reason: `Reservation ${existing.bookingCode} marked ${bookingStatus}`,
        });
      }
    } else if (coversToday) {
      const desiredRoomStatus: RoomStatus =
        bookingStatus === "checked_in" ? "occupied" : "reserved";
      await syncRoomStatusAfterChange(tx, {
        hotelId: existing.hotelId,
        roomId: targetRoom.id,
        previousStatus: targetRoom.status,
        nextStatus: desiredRoomStatus,
        userId,
        reason: `Reservation ${existing.bookingCode} updated (${bookingStatus})`,
      });
    }

    return findReservationById(existing.id, tx);
  });

  if (!updatedResult) {
    throw new AppError(500, "UPDATE_FAILED", "Failed to load updated reservation.");
  }

  await Promise.all([
    writeAuditLog({
      userId,
      hotelId: existing.hotelId,
      action: "reservations.update",
      entityType: "reservation",
      entityId: existing.id,
      metadata: {
        bookingCode: existing.bookingCode,
        previousStatus: existing.status,
        nextStatus: updatedResult.status,
        roomNumber: updatedResult.roomNumber,
      },
    }),
    triggerOtaAvailabilityRecalculation({
      hotelId: existing.hotelId,
      channelName,
      triggerEvent: "reservation_updated",
      affectedCategoryId: input.categoryId,
      affectedRoomId: input.roomId,
      triggeredBy: userId,
    }),
  ]);

  return { reservation: toReservationDto(updatedResult) };
}

export async function cancelReservation(userId: string, reservationId: string) {
  const access = await requireActiveAccess(userId);
  const existing = await findReservationById(reservationId);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Reservation not found.");
  }
  if (!canEditReservationForHotel(access, existing.hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to cancel reservations.");
  }
  if (existing.status === "cancelled") {
    return { reservation: toReservationDto(existing) };
  }
  if (existing.status === "checked_out") {
    throw new AppError(400, "ALREADY_CHECKED_OUT", "Checked-out reservations cannot be cancelled.");
  }
  if (existing.status === "checked_in") {
    throw new AppError(400, "ALREADY_CHECKED_IN", "Checked-in reservations cannot be cancelled.");
  }

  const cancelledRow = await db.transaction(async (tx) => {
    const lockedRoom = await lockRoomRow(existing.roomId, tx);

    if (existing.allocationId) {
      await tx
        .update(roomAllocations)
        .set({ status: "cancelled", updatedAt: new Date() })
        .where(eq(roomAllocations.id, existing.allocationId));
    }

    if (existing.walkInId) {
      await tx
        .update(walkInBookings)
        .set({ bookingStatus: "cancelled", updatedAt: new Date() })
        .where(eq(walkInBookings.id, existing.walkInId));
    }

    if (lockedRoom && (lockedRoom.status === "reserved" || lockedRoom.status === "occupied")) {
      const activeForRoom = await tx
        .select({ id: roomAllocations.id })
        .from(roomAllocations)
        .where(
          and(
            eq(roomAllocations.roomId, lockedRoom.id),
            inArray(roomAllocations.status, ["confirmed", "checked_in"]),
          ),
        )
        .limit(1);

      if (activeForRoom.length === 0) {
        await syncRoomStatusAfterChange(tx, {
          hotelId: existing.hotelId,
          roomId: lockedRoom.id,
          previousStatus: lockedRoom.status,
          nextStatus: "available",
          userId,
          reason: `Reservation ${existing.bookingCode} cancelled`,
        });
      }
    }

    return findReservationById(existing.id, tx);
  });

  if (!cancelledRow) {
    throw new AppError(500, "CANCEL_FAILED", "Failed to cancel reservation.");
  }

  await Promise.all([
    writeAuditLog({
      userId,
      hotelId: existing.hotelId,
      action: "reservations.cancel",
      entityType: "reservation",
      entityId: existing.id,
      metadata: {
        bookingCode: existing.bookingCode,
        previousStatus: existing.status,
      },
    }),
    triggerOtaAvailabilityRecalculation({
      hotelId: existing.hotelId,
      channelName: existing.channelName ?? "Direct",
      triggerEvent: "reservation_cancelled",
      affectedCategoryId: existing.categoryId,
      affectedRoomId: existing.roomId,
      triggeredBy: userId,
    }),
  ]);

  return { reservation: toReservationDto(cancelledRow) };
}

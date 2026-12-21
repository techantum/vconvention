import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  guests,
  hotels,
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
  addDaysIso,
  blockOverlapsStay,
  computeRoomAvailabilityState,
  parseIsoDate,
  staysOverlap,
  todayIsoDate,
  type RoomStatus,
} from "@/lib/rooms/rules";
import { AppError } from "@/lib/utils/api";
import { phoneLookupVariants } from "@/lib/utils/phone";
import { maskIdNumber, validateIdNumberForType } from "@/lib/validations/guests";
import type { CreateWalkInBookingInput } from "@/lib/validations/walk-in-bookings";
import { listHotels } from "@/server/repositories/hotel-repository";
import { listRatePlans } from "@/server/repositories/room-pricing-repository";
import {
  findCategoryById,
  listActiveAllocationsForHotels,
  listBlocksForHotels,
  listCategoriesByHotels,
  listRoomsWithFilters,
  lockRoomRow,
} from "@/server/repositories/room-repository";
import { insertWalkInBooking } from "@/server/repositories/walk-in-booking-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";
import { assertCategoryCapacityForNewBooking } from "@/server/services/category-capacity-guard";
import { getEffectiveGstTaxPercentage } from "@/server/services/gst-settings-service";
import {
  calculatePaymentTax,
  normalizePaymentCategory,
} from "@/lib/payments/payment-tax";
import { triggerOtaAvailabilityRecalculation } from "@/server/services/ota-sync-service";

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

function resolveHotelScopeForWalkIn(access: AccessContext): "all" | string[] {
  const permissionCandidates = [
    "walk_in_booking.create",
    "walk_in_booking.view",
    "reservations_check_in.create",
    "room_availability.create",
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

function canCreateWalkInForHotel(access: AccessContext, hotelId: string): boolean {
  return (
    hasPermission(access, "walk_in_booking.create", hotelId) ||
    hasPermission(access, "reservations_check_in.create", hotelId) ||
    hasPermission(access, "all_reservations.create", hotelId) ||
    hasPermission(access, "room_availability.create", hotelId)
  );
}

function pickDefaultHotelId(options: Array<{ id: string; name: string; code: string }>): string | null {
  if (options.length === 0) return null;
  const preferred = options.find((opt) => {
    const normalized = opt.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    return normalized.includes("vconvention") || opt.code === "VCH-DEMO";
  });
  return (preferred ?? options[0]!).id;
}

function generateWalkInCode(): string {
  const datePart = todayIsoDate().replace(/-/g, "");
  const randomPart = String(Math.floor(1000 + Math.random() * 9000));
  return `WLK-${datePart}-${randomPart}`;
}

function generateGuestCode(): string {
  const datePart = todayIsoDate().slice(2).replace(/-/g, "");
  const randomPart = String(Math.floor(1000 + Math.random() * 9000));
  return `GST-${datePart}${randomPart}`;
}

function resolveCategoryRateBreakdown(
  categoryBaseRate: string | number,
  activePlans: Array<{
    hotelId: string;
    roomCategoryId: string;
    weekdayRate: number;
    extraAdultCharge: number;
    effectiveFrom: string;
    effectiveUntil: string;
    status: string;
  }>,
  hotelId: string,
  categoryId: string,
  checkInDate: string,
): { nightlyRate: number; extraAdultCharge: number } {
  const matchingPlan = activePlans.find(
    (plan) =>
      plan.status === "active" &&
      plan.hotelId === hotelId &&
      plan.roomCategoryId === categoryId &&
      plan.effectiveFrom <= checkInDate &&
      plan.effectiveUntil >= checkInDate,
  );
  const rate = matchingPlan ? Number(matchingPlan.weekdayRate) : Number(categoryBaseRate);
  const extraAdultCharge = matchingPlan ? Number(matchingPlan.extraAdultCharge) : 0;
  return {
    nightlyRate: Number.isFinite(rate) && rate > 0 ? rate : 0,
    extraAdultCharge: Number.isFinite(extraAdultCharge) && extraAdultCharge >= 0 ? extraAdultCharge : 0,
  };
}

export async function getWalkInWorkspaceData(
  userId: string,
  query: {
    hotelId?: string;
    startDate?: string;
    endDate?: string;
  },
) {
  const access = await requireActiveAccess(userId);
  const scope = resolveHotelScopeForWalkIn(access);
  const activeHotels =
    scope === "all"
      ? await listHotels({ status: "active" })
      : scope.length > 0
        ? await listHotels({ status: "active", ids: scope })
        : [];

  const today = todayIsoDate();
  const defaultStart = query.startDate ?? today;
  const defaultEnd =
    query.endDate && query.endDate > defaultStart
      ? query.endDate
      : addDaysIso(defaultStart, 1);

  const selectedHotelId =
    query.hotelId && activeHotels.some((h) => h.id === query.hotelId)
      ? query.hotelId
      : pickDefaultHotelId(activeHotels);

  if (!selectedHotelId) {
    return {
      hotels: activeHotels.map((h) => ({
        id: h.id,
        name: h.name,
        code: h.code,
        checkInTime: h.checkInTime,
        checkOutTime: h.checkOutTime,
      })),
      selectedHotelId: null,
      startDate: defaultStart,
      endDate: defaultEnd,
      categories: [],
      availableRooms: [],
      unavailableRoomNumbers: [],
    };
  }

  const [hotelCategories, ratePlans, hotelRooms, activeBlocks, activeAllocations] =
    await Promise.all([
      listCategoriesByHotels([selectedHotelId], true),
      listRatePlans({ hotelId: selectedHotelId, status: "active" }),
      listRoomsWithFilters({ hotelIds: [selectedHotelId] }),
      listBlocksForHotels([selectedHotelId], { status: "active" }),
      listActiveAllocationsForHotels([selectedHotelId]),
    ]);

  const categoriesWithRates = hotelCategories.map((cat) => {
    const rateInfo = resolveCategoryRateBreakdown(
      cat.baseRate,
      ratePlans,
      selectedHotelId,
      cat.id,
      defaultStart,
    );
    return {
      id: cat.id,
      hotelId: cat.hotelId,
      name: cat.name,
      code: cat.code,
      baseRate: Number(cat.baseRate),
      nightlyRate: rateInfo.nightlyRate,
      extraAdultCharge: rateInfo.extraAdultCharge,
      maxAdults: cat.maxAdults,
      maxChildren: cat.maxChildren,
    };
  });

  const unavailableRoomNumbers: string[] = [];
  const availableRooms: Array<{
    id: string;
    hotelId: string;
    categoryId: string;
    categoryName: string;
    roomNumber: string;
    floor: string;
    status: string;
  }> = [];

  for (const room of hotelRooms) {
    const state = computeRoomAvailabilityState(
      { id: room.id, status: room.status, isActive: room.isActive },
      defaultStart,
      defaultEnd,
      activeAllocations,
      activeBlocks,
      today,
    );
    if (state === "available") {
      availableRooms.push({
        id: room.id,
        hotelId: room.hotelId,
        categoryId: room.categoryId,
        categoryName: room.categoryName,
        roomNumber: room.roomNumber,
        floor: room.floor,
        status: room.status,
      });
    } else {
      unavailableRoomNumbers.push(room.roomNumber.trim().toLowerCase());
    }
  }

  return {
    hotels: activeHotels.map((h) => ({
      id: h.id,
      name: h.name,
      code: h.code,
      checkInTime: h.checkInTime,
      checkOutTime: h.checkOutTime,
    })),
    selectedHotelId,
    startDate: defaultStart,
    endDate: defaultEnd,
    categories: categoriesWithRates,
    availableRooms,
    unavailableRoomNumbers,
  };
}

export async function createWalkInBooking(userId: string, input: CreateWalkInBookingInput) {
  const access = await requireActiveAccess(userId);
  if (!canCreateWalkInForHotel(access, input.hotelId)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to create walk-in bookings for this property.",
    );
  }

  const checkInMs = parseIsoDate(input.checkInDate);
  const checkOutMs = parseIsoDate(input.checkOutDate);
  if (checkInMs === null || checkOutMs === null || checkOutMs <= checkInMs) {
    throw new AppError(400, "INVALID_DATES", "Check-out date must be after check-in date.");
  }

  const nights = Math.round((checkOutMs - checkInMs) / 86_400_000);
  const [category, ratePlans] = await Promise.all([
    findCategoryById(input.categoryId),
    listRatePlans({
      hotelId: input.hotelId,
      roomCategoryId: input.categoryId,
      status: "active",
    }),
  ]);
  if (!category || category.hotelId !== input.hotelId || category.status !== "active") {
    throw new AppError(
      400,
      "CATEGORY_UNAVAILABLE",
      "Selected room category is not active for this hotel organisation.",
    );
  }
  const rateInfo = resolveCategoryRateBreakdown(
    category.baseRate,
    ratePlans,
    input.hotelId,
    input.categoryId,
    input.checkInDate,
  );
  if (rateInfo.nightlyRate <= 0) {
    throw new AppError(400, "INVALID_RATE", "Unable to determine a valid room rate.");
  }

  const extraAdults = Math.max(0, input.adults - 2);
  const nightlyRate =
    Math.round((rateInfo.nightlyRate + extraAdults * rateInfo.extraAdultCharge) * 100) / 100;
  const roomTariff = Math.round(nightlyRate * nights * 100) / 100;
  const paymentCategory = normalizePaymentCategory(input.paymentCategory);
  const configuredGstRate = await getEffectiveGstTaxPercentage();
  let taxResult;
  try {
    taxResult = calculatePaymentTax({
      taxableAmount: roomTariff,
      paymentCategory,
      gstApplicable: input.applyGst,
      configuredGstRate,
      exemptionReason: input.taxExemptionReason,
    });
  } catch (err) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      err instanceof Error ? err.message : "Invalid tax configuration.",
    );
  }
  const gstAmount = taxResult.gstAmount;
  const totalPayable = taxResult.totalPayable;
  const bookingStatus = input.action === "check_in" ? "checked_in" : "confirmed";
  const bookingCode = generateWalkInCode();

  let storedIdNumber: string | null = null;
  if (input.idNumber) {
    const knownTypes = new Set(["aadhaar", "passport", "dl"]);
    if (knownTypes.has(input.idProofType.toLowerCase())) {
      const idErr = validateIdNumberForType(
        input.idProofType.toLowerCase(),
        input.idNumber,
        true,
      );
      if (idErr) {
        throw new AppError(400, "VALIDATION_ERROR", idErr);
      }
      storedIdNumber = maskIdNumber(input.idProofType.toLowerCase(), input.idNumber);
    } else {
      storedIdNumber = input.idNumber.trim().toUpperCase();
    }
  }

  const noteSegments = [
    `Guest Mobile: ${input.guestPhone}`,
    `Email: ${input.guestEmail}`,
    `ID Proof: ${input.idProofType.toUpperCase()}${storedIdNumber ? ` (${storedIdNumber})` : ""}`,
    `Payment Mode: ${input.paymentMode.toUpperCase()}`,
  ];
  if (input.specialRequests) {
    noteSegments.push(`Notes: ${input.specialRequests}`);
  }
  const allocationNotes = noteSegments.join(" • ");

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    input.roomId,
  );

  const created = await db.transaction(async (tx) => {
    let targetRoomId = isUuid ? input.roomId : "";

    if (!targetRoomId && input.inventoryRoom) {
      const [existingByNumber] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(
          and(
            eq(rooms.hotelId, input.hotelId),
            eq(rooms.roomNumber, input.inventoryRoom.roomNumber),
          ),
        )
        .limit(1);

      if (existingByNumber) {
        targetRoomId = existingByNumber.id;
      } else {
        const [insertedRoom] = await tx
          .insert(rooms)
          .values({
            hotelId: input.hotelId,
            categoryId: input.categoryId,
            roomNumber: input.inventoryRoom.roomNumber,
            floor: input.inventoryRoom.floor,
            location: input.inventoryRoom.location ?? null,
            description: input.inventoryRoom.description ?? null,
            status: "available",
            isActive: true,
            createdBy: userId,
          })
          .returning({ id: rooms.id });
        targetRoomId = insertedRoom.id;
      }
    }

    if (!targetRoomId) {
      throw new AppError(404, "ROOM_NOT_FOUND", "Selected room does not exist.");
    }

    const lockedRoom = await lockRoomRow(targetRoomId, tx);
    if (!lockedRoom) {
      throw new AppError(404, "ROOM_NOT_FOUND", "Selected room does not exist.");
    }
    if (lockedRoom.hotel_id !== input.hotelId) {
      throw new AppError(
        400,
        "HOTEL_MISMATCH",
        "Selected room does not belong to the chosen hotel organisation.",
      );
    }
    if (lockedRoom.category_id !== input.categoryId) {
      throw new AppError(
        400,
        "CATEGORY_MISMATCH",
        "Selected room does not belong to the chosen room category.",
      );
    }
    if (!lockedRoom.is_active) {
      throw new AppError(400, "ROOM_INACTIVE", "Selected room is not active.");
    }

    const activeAllocations = await tx
      .select()
      .from(roomAllocations)
      .where(
        and(
          eq(roomAllocations.roomId, lockedRoom.id),
          inArray(roomAllocations.status, ["confirmed", "checked_in"]),
        ),
      );
    const overlappingAllocation = activeAllocations.find((alloc) =>
      staysOverlap(alloc.checkInDate, alloc.checkOutDate, input.checkInDate, input.checkOutDate),
    );
    if (overlappingAllocation) {
      throw new AppError(
        409,
        "OVERLAPPING_ALLOCATION",
        `Room ${lockedRoom.room_number} is already booked (${overlappingAllocation.checkInDate} to ${overlappingAllocation.checkOutDate}).`,
      );
    }

    const activeWalkIns = await tx
      .select({
        checkInDate: walkInBookings.checkInDate,
        checkOutDate: walkInBookings.checkOutDate,
      })
      .from(walkInBookings)
      .where(
        and(
          eq(walkInBookings.roomId, lockedRoom.id),
          inArray(walkInBookings.bookingStatus, ["confirmed", "checked_in"]),
        ),
      );
    const overlappingWalkIn = activeWalkIns.find((booking) =>
      staysOverlap(booking.checkInDate, booking.checkOutDate, input.checkInDate, input.checkOutDate),
    );
    if (overlappingWalkIn) {
      throw new AppError(
        409,
        "OVERLAPPING_ALLOCATION",
        `Room ${lockedRoom.room_number} is already booked (${overlappingWalkIn.checkInDate} to ${overlappingWalkIn.checkOutDate}).`,
      );
    }

    const activeBlocks = await tx
      .select()
      .from(roomBlocks)
      .where(and(eq(roomBlocks.roomId, lockedRoom.id), eq(roomBlocks.status, "active")));
    const overlappingBlock = activeBlocks.find((blk) =>
      blockOverlapsStay(blk.startDate, blk.endDate, input.checkInDate, input.checkOutDate),
    );
    if (overlappingBlock) {
      throw new AppError(
        409,
        "ROOM_BLOCKED",
        `Room ${lockedRoom.room_number} is blocked (${overlappingBlock.startDate} to ${overlappingBlock.endDate}).`,
      );
    }

    await assertCategoryCapacityForNewBooking(tx, {
      hotelId: input.hotelId,
      categoryId: input.categoryId,
      checkInDate: input.checkInDate,
      checkOutDate: input.checkOutDate,
    });

    const [allocation] = await tx
      .insert(roomAllocations)
      .values({
        hotelId: input.hotelId,
        roomId: lockedRoom.id,
        categoryId: input.categoryId,
        reservationCode: bookingCode,
        guestName: input.guestName,
        source: "walk_in",
        channelName: "Front Desk Walk-In",
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        status: bookingStatus,
        notes: allocationNotes,
        createdBy: userId,
      })
      .returning();

    const walkInRecord = await insertWalkInBooking(
      {
        hotelId: input.hotelId,
        roomId: lockedRoom.id,
        categoryId: input.categoryId,
        allocationId: allocation.id,
        bookingCode,
        bookingStatus,
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        adults: input.adults,
        children: input.children,
        guestName: input.guestName,
        guestPhone: input.guestPhone,
        guestEmail: input.guestEmail,
        idProofType: input.idProofType,
        specialRequests: input.specialRequests,
        paymentMode: input.paymentMode,
        paymentCategory: taxResult.paymentCategory,
        gstApplicable: taxResult.gstApplicable,
        taxExemptionReason: taxResult.taxExemptionReason,
        advanceAmount: String(input.advanceAmount.toFixed(2)),
        nightlyRate: String(nightlyRate.toFixed(2)),
        roomTariff: String(roomTariff.toFixed(2)),
        gstAmount: String(gstAmount.toFixed(2)),
        totalPayable: String(totalPayable.toFixed(2)),
        createdBy: userId,
      },
      tx,
    );

    if (input.paymentMode !== "later" && input.advanceAmount > 0.01) {
      const normalizedMethod =
        input.paymentMode === "upi"
          ? "upi"
          : input.paymentMode === "edc"
            ? "card"
            : "cash";
      const isOffline = taxResult.paymentCategory === "offline";
      await tx.insert(paymentTransactions).values({
        hotelId: input.hotelId,
        walkInId: walkInRecord.id,
        allocationId: allocation.id,
        bookingCode,
        guestName: input.guestName,
        paymentType: isOffline || normalizedMethod === "cash" ? "payment" : "edc",
        paymentCategory: taxResult.paymentCategory,
        method: normalizedMethod,
        flow: isOffline || normalizedMethod === "cash" ? "counter" : "terminal",
        provider: isOffline
          ? normalizedMethod === "cash"
            ? "cash-desk"
            : "offline-desk"
          : normalizedMethod === "cash"
            ? "cash-desk"
            : "edc-pending-config",
        providerReference: `WI-${bookingCode}`,
        amount: input.advanceAmount.toFixed(2),
        gstApplicable: taxResult.gstApplicable,
        gstRate: taxResult.gstRate.toFixed(2),
        gstAmount: taxResult.gstAmount.toFixed(2),
        taxExemptionReason: taxResult.taxExemptionReason,
        currency: "INR",
        status: "succeeded",
        idempotencyKey: `walk-in-${bookingCode}-${walkInRecord.id}`,
        notes: `Walk-in advance collected (${taxResult.paymentCategory})`,
        createdBy: userId,
      });
    }

    const inputPhoneVariants = phoneLookupVariants(input.guestPhone);
    const [existingGuest] = await tx
      .select({
        id: guests.id,
        email: guests.email,
        idNumber: guests.idNumber,
      })
      .from(guests)
      .where(
        and(
          eq(guests.hotelId, input.hotelId),
          inputPhoneVariants.length > 1
            ? inArray(guests.phone, inputPhoneVariants)
            : eq(guests.phone, inputPhoneVariants[0] ?? input.guestPhone),
        ),
      )
      .limit(1);

    if (!existingGuest) {
      await tx.insert(guests).values({
        hotelId: input.hotelId,
        guestCode: generateGuestCode(),
        fullName: input.guestName,
        phone: input.guestPhone,
        email: input.guestEmail,
        segment: "regular",
        idProofType: input.idProofType || "aadhaar",
        idNumber: storedIdNumber,
        kycVerified: Boolean(storedIdNumber),
        preferredCategory: category.name,
        status: "active",
        createdBy: userId,
      });
    } else {
      await tx
        .update(guests)
        .set({
          preferredCategory: category.name,
          ...(existingGuest.email.trim() === "" && input.guestEmail
            ? { email: input.guestEmail }
            : {}),
          ...(storedIdNumber
            ? {
                idProofType: input.idProofType || "aadhaar",
                idNumber: storedIdNumber,
                kycVerified: true,
              }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(guests.id, existingGuest.id));
    }

    const today = todayIsoDate();
    if (input.checkInDate <= today && today < input.checkOutDate) {
      const nextRoomStatus: RoomStatus =
        bookingStatus === "checked_in" ? "occupied" : "reserved";
      if (lockedRoom.status !== nextRoomStatus) {
        await tx
          .update(rooms)
          .set({ status: nextRoomStatus, updatedAt: new Date() })
          .where(eq(rooms.id, lockedRoom.id));

        await tx.insert(roomStatusHistory).values({
          hotelId: lockedRoom.hotel_id,
          roomId: lockedRoom.id,
          previousStatus: lockedRoom.status,
          newStatus: nextRoomStatus,
          changedBy: userId,
          reason: `Walk-in booking ${bookingCode} (${bookingStatus})`,
          source: "walk_in_booking",
        });
      }
    }

    return {
      walkInRecord,
      roomId: lockedRoom.id,
      roomNumber: lockedRoom.room_number,
    };
  });

  await Promise.all([
    writeAuditLog({
      userId,
      hotelId: input.hotelId,
      action: "walk_in_bookings.create",
      entityType: "walk_in_booking",
      entityId: created.walkInRecord.id,
      metadata: {
        bookingCode: created.walkInRecord.bookingCode,
        bookingStatus: created.walkInRecord.bookingStatus,
        roomNumber: created.roomNumber,
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        paymentCategory: taxResult.paymentCategory,
        gstApplicable: taxResult.gstApplicable,
        taxExemptionReason: taxResult.taxExemptionReason,
        totalPayable,
      },
    }),
    triggerOtaAvailabilityRecalculation({
      hotelId: input.hotelId,
      channelName: "Front Desk Walk-In",
      triggerEvent: "allocation_walk_in",
      affectedCategoryId: input.categoryId,
      affectedRoomId: created.roomId,
      triggeredBy: userId,
    }),
  ]);

  return {
    booking: created.walkInRecord,
    roomNumber: created.roomNumber,
  };
}

export interface GuestLookupMatch {
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  idProofType: string;
  idNumber?: string | null;
  segment?: string | null;
  sourceHotelId?: string | null;
  sourceHotelName?: string | null;
  fromOtherHotel?: boolean;
  source: "guests" | "walk_in_bookings";
}

export async function lookupGuestByPhone(
  userId: string,
  phone: string,
  hotelId?: string,
): Promise<GuestLookupMatch | null> {
  await requireActiveAccess(userId);

  const phoneVariants = phoneLookupVariants(phone);
  const bookingPhoneFilter =
    phoneVariants.length > 1
      ? inArray(walkInBookings.guestPhone, phoneVariants)
      : eq(walkInBookings.guestPhone, phoneVariants[0] ?? phone);
  const guestPhoneFilter =
    phoneVariants.length > 1
      ? inArray(guests.phone, phoneVariants)
      : eq(guests.phone, phoneVariants[0] ?? phone);

  // Search across ALL hotels so a guest registered at another property can be
  // automatically pre-filled when entering their mobile number, preferring a
  // match in the currently selected hotel when one exists.
  const [matchingBookings, matchingGuests] = await Promise.all([
    db
      .select({
        hotelId: walkInBookings.hotelId,
        hotelName: hotels.name,
        guestName: walkInBookings.guestName,
        guestPhone: walkInBookings.guestPhone,
        guestEmail: walkInBookings.guestEmail,
        idProofType: walkInBookings.idProofType,
        createdAt: walkInBookings.createdAt,
      })
      .from(walkInBookings)
      .leftJoin(hotels, eq(walkInBookings.hotelId, hotels.id))
      .where(bookingPhoneFilter)
      .orderBy(desc(walkInBookings.createdAt))
      .limit(10),
    db
      .select({
        hotelId: guests.hotelId,
        hotelName: hotels.name,
        fullName: guests.fullName,
        phone: guests.phone,
        email: guests.email,
        idProofType: guests.idProofType,
        idNumber: guests.idNumber,
        segment: guests.segment,
        updatedAt: guests.updatedAt,
      })
      .from(guests)
      .leftJoin(hotels, eq(guests.hotelId, hotels.id))
      .where(guestPhoneFilter)
      .orderBy(desc(guests.updatedAt))
      .limit(10),
  ]);

  if (matchingGuests.length === 0 && matchingBookings.length === 0) {
    return null;
  }

  // Sort candidates so records from the current hotel come first, followed by
  // most recently updated records across all other properties.
  const sortedGuests = [...matchingGuests].sort((a, b) => {
    const aSame = hotelId && a.hotelId === hotelId ? 1 : 0;
    const bSame = hotelId && b.hotelId === hotelId ? 1 : 0;
    if (aSame !== bSame) return bSame - aSame;
    return b.updatedAt.getTime() - a.updatedAt.getTime();
  });
  const sortedBookings = [...matchingBookings].sort((a, b) => {
    const aSame = hotelId && a.hotelId === hotelId ? 1 : 0;
    const bSame = hotelId && b.hotelId === hotelId ? 1 : 0;
    if (aSame !== bSame) return bSame - aSame;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });

  const primaryGuest = sortedGuests[0] ?? null;
  const primaryBooking = sortedBookings[0] ?? null;

  const sameHotelGuest = Boolean(hotelId && primaryGuest?.hotelId === hotelId);
  const sameHotelBooking = Boolean(hotelId && primaryBooking?.hotelId === hotelId);
  const preferGuestAsPrimary = Boolean(
    primaryGuest &&
      (sameHotelGuest ||
        (!sameHotelBooking &&
          (!primaryBooking || primaryGuest.updatedAt >= primaryBooking.createdAt))),
  );

  const guestName =
    (preferGuestAsPrimary ? primaryGuest?.fullName?.trim() : primaryBooking?.guestName?.trim()) ||
    sortedGuests.find((g) => g.fullName.trim())?.fullName.trim() ||
    sortedBookings.find((b) => b.guestName.trim())?.guestName.trim() ||
    "";

  const guestEmail =
    (preferGuestAsPrimary ? primaryGuest?.email?.trim() : primaryBooking?.guestEmail?.trim()) ||
    sortedGuests.find((g) => g.email.trim())?.email.trim() ||
    sortedBookings.find((b) => b.guestEmail.trim())?.guestEmail.trim() ||
    "";

  const idProofType =
    (preferGuestAsPrimary
      ? primaryGuest?.idProofType?.trim()
      : primaryBooking?.idProofType?.trim()) ||
    sortedGuests.find((g) => g.idProofType.trim())?.idProofType.trim() ||
    sortedBookings.find((b) => b.idProofType.trim())?.idProofType.trim() ||
    "";

  const idNumber =
    sortedGuests.find((g) => g.idNumber?.trim())?.idNumber?.trim() ?? null;

  const segment =
    sortedGuests.find((g) => g.segment?.trim())?.segment?.trim() ?? null;

  const primarySourceHotelId = preferGuestAsPrimary
    ? (primaryGuest?.hotelId ?? null)
    : (primaryBooking?.hotelId ?? null);
  const primarySourceHotelName = preferGuestAsPrimary
    ? (primaryGuest?.hotelName ?? null)
    : (primaryBooking?.hotelName ?? null);

  return {
    guestName,
    guestPhone: primaryGuest?.phone ?? primaryBooking?.guestPhone ?? phone,
    guestEmail,
    idProofType,
    idNumber,
    segment,
    sourceHotelId: primarySourceHotelId,
    sourceHotelName: primarySourceHotelName,
    fromOtherHotel: Boolean(
      hotelId && primarySourceHotelId && primarySourceHotelId !== hotelId,
    ),
    source: preferGuestAsPrimary ? "guests" : "walk_in_bookings",
  };
}

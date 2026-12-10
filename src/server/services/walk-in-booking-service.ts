import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  guests,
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
  const gstPercentage = await getEffectiveGstTaxPercentage();
  const gstAmount = Math.round(roomTariff * (gstPercentage / 100) * 100) / 100;
  const totalPayable = Math.round((roomTariff + gstAmount) * 100) / 100;
  const bookingStatus = input.action === "check_in" ? "checked_in" : "confirmed";
  const bookingCode = generateWalkInCode();

  const noteSegments = [
    `Guest Mobile: ${input.guestPhone}`,
    `Email: ${input.guestEmail}`,
    `ID Proof: ${input.idProofType.toUpperCase()}`,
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
        advanceAmount: String(input.advanceAmount.toFixed(2)),
        nightlyRate: String(nightlyRate.toFixed(2)),
        roomTariff: String(roomTariff.toFixed(2)),
        gstAmount: String(gstAmount.toFixed(2)),
        totalPayable: String(totalPayable.toFixed(2)),
        createdBy: userId,
      },
      tx,
    );

    const [existingGuest] = await tx
      .select({
        id: guests.id,
        email: guests.email,
      })
      .from(guests)
      .where(eq(guests.phone, input.guestPhone))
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
        kycVerified: false,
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
  source: "guests" | "walk_in_bookings";
}

export async function lookupGuestByPhone(
  userId: string,
  phone: string,
  hotelId?: string,
): Promise<GuestLookupMatch | null> {
  const access = await requireActiveAccess(userId);
  const hotelScope = resolveHotelScopeForWalkIn(access);

  if (Array.isArray(hotelScope) && hotelScope.length === 0) {
    return null;
  }

  if (hotelId && Array.isArray(hotelScope) && !hotelScope.includes(hotelId)) {
    return null;
  }

  const walkInWhere = [eq(walkInBookings.guestPhone, phone)];
  if (hotelId) {
    walkInWhere.push(eq(walkInBookings.hotelId, hotelId));
  } else if (Array.isArray(hotelScope)) {
    walkInWhere.push(inArray(walkInBookings.hotelId, hotelScope));
  }

  const guestWhere = [eq(guests.phone, phone)];
  if (hotelId) {
    guestWhere.push(eq(guests.hotelId, hotelId));
  } else if (Array.isArray(hotelScope)) {
    guestWhere.push(inArray(guests.hotelId, hotelScope));
  }

  const [[latestBooking], [latestGuest]] = await Promise.all([
    db
      .select({
        guestName: walkInBookings.guestName,
        guestPhone: walkInBookings.guestPhone,
        guestEmail: walkInBookings.guestEmail,
        idProofType: walkInBookings.idProofType,
        createdAt: walkInBookings.createdAt,
      })
      .from(walkInBookings)
      .where(and(...walkInWhere))
      .orderBy(desc(walkInBookings.createdAt))
      .limit(1),
    db
      .select({
        fullName: guests.fullName,
        phone: guests.phone,
        email: guests.email,
        idProofType: guests.idProofType,
        updatedAt: guests.updatedAt,
      })
      .from(guests)
      .where(and(...guestWhere))
      .orderBy(desc(guests.updatedAt))
      .limit(1),
  ]);

  if (!latestBooking && !latestGuest) {
    return null;
  }

  if (
    latestGuest &&
    (!latestBooking || latestGuest.updatedAt >= latestBooking.createdAt)
  ) {
    return {
      guestName: latestGuest.fullName,
      guestPhone: latestGuest.phone,
      guestEmail: latestGuest.email,
      idProofType: latestGuest.idProofType,
      source: "guests",
    };
  }

  if (latestBooking) {
    return {
      guestName: latestBooking.guestName,
      guestPhone: latestBooking.guestPhone,
      guestEmail: latestBooking.guestEmail,
      idProofType: latestBooking.idProofType,
      source: "walk_in_bookings",
    };
  }

  return null;
}

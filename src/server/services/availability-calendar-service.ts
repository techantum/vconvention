import { z } from "zod";
import {
  hasGlobalPermission,
  hotelIdsForPermission,
  type AccessContext,
} from "@/lib/permissions/access";
import {
  addDaysIso,
  blockOverlapsStay,
  parseIsoDate,
  staysOverlap,
  todayIsoDate,
} from "@/lib/rooms/rules";
import { AppError } from "@/lib/utils/api";
import { listHotels } from "@/server/repositories/hotel-repository";
import { listReservationsForHotels } from "@/server/repositories/reservation-repository";
import { listRatePlans } from "@/server/repositories/room-pricing-repository";
import {
  listBlocksForHotels,
  listCategoriesByHotels,
  listRoomsWithFilters,
} from "@/server/repositories/room-repository";
import { loadAccessContext } from "@/server/services/access-service";

const isoDateParam = (msg: string) =>
  z
    .string()
    .trim()
    .refine((val) => parseIsoDate(val) !== null, { message: msg });

export const availabilityCalendarQuerySchema = z
  .object({
    hotelId: z.string().uuid("Invalid hotel identifier.").optional(),
    categoryId: z.string().uuid("Invalid category identifier.").optional(),
    startDate: isoDateParam("Please select a valid From Date.").optional(),
    endDate: isoDateParam("Please select a valid To Date.").optional(),
  })
  .refine(
    (data) => !data.startDate || !data.endDate || data.endDate >= data.startDate,
    {
      message: "To Date cannot be earlier than From Date.",
      path: ["endDate"],
    },
  );

export type CalendarCellStatus =
  | "available"
  | "checked_in"
  | "reserved"
  | "cleaning"
  | "maintenance";

export type CalendarCellDto = {
  date: string;
  status: CalendarCellStatus;
  label: string;
  nightlyRate: number;
  bookingId?: string;
  bookingCode?: string;
};

export type CalendarRoomRowDto = {
  roomId: string;
  roomNumber: string;
  floor: string;
  categoryId: string;
  categoryName: string;
  cells: CalendarCellDto[];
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

function resolveHotelScopeForCalendar(access: AccessContext): "all" | string[] {
  const permissionCandidates = [
    "availability_calendar.view",
    "all_reservations.view",
    "walk_in_booking.view",
    "room_availability.view",
    "room_inventory.view",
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

function pickDefaultHotelId(options: Array<{ id: string; name: string; code: string }>): string | null {
  if (options.length === 0) return null;
  const preferred = options.find((opt) => {
    const normalized = opt.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    return normalized.includes("vconvention") || opt.code === "VCH-DEMO";
  });
  return (preferred ?? options[0]!).id;
}

function resolveRateForDate(
  categoryBaseRate: string | number,
  activePlans: Array<{
    hotelId: string;
    roomCategoryId: string;
    weekdayRate: number;
    weekendRate: number;
    effectiveFrom: string;
    effectiveUntil: string;
    status: string;
  }>,
  hotelId: string,
  categoryId: string,
  dateIso: string,
): number {
  const matchingPlan = activePlans.find(
    (plan) =>
      plan.status === "active" &&
      plan.hotelId === hotelId &&
      plan.roomCategoryId === categoryId &&
      plan.effectiveFrom <= dateIso &&
      plan.effectiveUntil >= dateIso,
  );

  if (matchingPlan) {
    const ms = parseIsoDate(dateIso);
    const dayOfWeek = ms !== null ? new Date(ms).getUTCDay() : 1;
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const planRate = isWeekend && matchingPlan.weekendRate > 0
      ? Number(matchingPlan.weekendRate)
      : Number(matchingPlan.weekdayRate);
    if (Number.isFinite(planRate) && planRate > 0) return planRate;
  }

  const fallback = Number(categoryBaseRate);
  return Number.isFinite(fallback) && fallback > 0 ? fallback : 0;
}

export async function getAvailabilityCalendarData(
  userId: string,
  query: z.infer<typeof availabilityCalendarQuerySchema>,
) {
  const access = await requireActiveAccess(userId);
  const scope = resolveHotelScopeForCalendar(access);
  const activeHotels =
    scope === "all"
      ? await listHotels({ status: "active" })
      : scope.length > 0
        ? await listHotels({ status: "active", ids: scope })
        : [];

  const today = todayIsoDate();
  const startDate = query.startDate ?? today;
  const endDate = query.endDate ?? addDaysIso(startDate, 6);
  if (endDate < startDate) {
    throw new AppError(400, "INVALID_DATE_RANGE", "To Date cannot be earlier than From Date.");
  }

  const startMs = parseIsoDate(startDate);
  const endMs = parseIsoDate(endDate);
  const dayCount =
    startMs !== null && endMs !== null
      ? Math.floor((endMs - startMs) / 86_400_000) + 1
      : 7;

  if (dayCount > 31) {
    throw new AppError(400, "DATE_RANGE_TOO_LARGE", "Date range cannot exceed 31 days.");
  }

  const dates = Array.from({ length: dayCount }, (_, i) => addDaysIso(startDate, i));

  const selectedHotelId =
    query.hotelId && activeHotels.some((h) => h.id === query.hotelId)
      ? query.hotelId
      : pickDefaultHotelId(activeHotels);

  if (!selectedHotelId) {
    return {
      hotels: activeHotels.map((h) => ({ id: h.id, name: h.name, code: h.code })),
      selectedHotelId: null,
      categories: [] as Array<{ id: string; name: string; code: string }>,
      startDate,
      endDate,
      today,
      dates,
      rooms: [] as CalendarRoomRowDto[],
    };
  }

  const [hotelCategories, ratePlans, hotelRooms, activeBlocks, reservations] = await Promise.all([
    listCategoriesByHotels([selectedHotelId], true),
    listRatePlans({ hotelId: selectedHotelId, status: "active" }),
    listRoomsWithFilters({
      hotelIds: [selectedHotelId],
      categoryId: query.categoryId,
    }),
    listBlocksForHotels([selectedHotelId], { status: "active" }),
    listReservationsForHotels([selectedHotelId]),
  ]);

  const activeBookings = reservations.filter(
    (r) => r.status === "confirmed" || r.status === "checked_in",
  );

  const rows: CalendarRoomRowDto[] = hotelRooms.map((room) => {
    const cells: CalendarCellDto[] = dates.map((dayIso) => {
      const nextDayIso = addDaysIso(dayIso, 1);
      const nightlyRate = resolveRateForDate(
        room.categoryBaseRate,
        ratePlans,
        selectedHotelId,
        room.categoryId,
        dayIso,
      );

      if (!room.isActive) {
        return {
          date: dayIso,
          status: "maintenance",
          label: "Maintenance",
          nightlyRate,
        };
      }

      const blocking = activeBlocks.find(
        (b) =>
          b.roomId === room.id &&
          b.status === "active" &&
          blockOverlapsStay(b.startDate, b.endDate, dayIso, nextDayIso),
      );
      if (blocking) {
        const isCleaningBlock = blocking.reason === "deep_cleaning";
        return {
          date: dayIso,
          status: isCleaningBlock ? "cleaning" : "maintenance",
          label: isCleaningBlock ? "Cleaning" : "Maintenance",
          nightlyRate,
        };
      }

      const dayBookings = activeBookings.filter(
        (b) =>
          b.roomId === room.id &&
          staysOverlap(b.checkInDate, b.checkOutDate, dayIso, nextDayIso),
      );
      const checkedInBooking = dayBookings.find((b) => b.status === "checked_in");
      if (checkedInBooking) {
        return {
          date: dayIso,
          status: "checked_in",
          label: checkedInBooking.guestName,
          nightlyRate,
          bookingId: checkedInBooking.id,
          bookingCode: checkedInBooking.bookingCode,
        };
      }

      const confirmedBooking = dayBookings[0];
      if (confirmedBooking) {
        return {
          date: dayIso,
          status: "reserved",
          label: confirmedBooking.guestName,
          nightlyRate,
          bookingId: confirmedBooking.id,
          bookingCode: confirmedBooking.bookingCode,
        };
      }

      if (dayIso === today) {
        if (room.status === "maintenance") {
          return {
            date: dayIso,
            status: "maintenance",
            label: "Maintenance",
            nightlyRate,
          };
        }
        if (room.status === "cleaning") {
          return {
            date: dayIso,
            status: "cleaning",
            label: "Cleaning",
            nightlyRate,
          };
        }
        if (room.status === "occupied") {
          return {
            date: dayIso,
            status: "checked_in",
            label: "Occupied",
            nightlyRate,
          };
        }
        if (room.status === "reserved") {
          return {
            date: dayIso,
            status: "reserved",
            label: "Reserved",
            nightlyRate,
          };
        }
      } else if (room.status === "maintenance") {
        return {
          date: dayIso,
          status: "maintenance",
          label: "Maintenance",
          nightlyRate,
        };
      }

      return {
        date: dayIso,
        status: "available",
        label: `₹${Math.round(nightlyRate).toLocaleString("en-IN")}`,
        nightlyRate,
      };
    });

    return {
      roomId: room.id,
      roomNumber: room.roomNumber,
      floor: room.floor,
      categoryId: room.categoryId,
      categoryName: room.categoryName,
      cells,
    };
  });

  return {
    hotels: activeHotels.map((h) => ({
      id: h.id,
      name: h.name,
      code: h.code,
    })),
    selectedHotelId,
    categories: hotelCategories.map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
    })),
    startDate,
    endDate,
    today,
    dates,
    rooms: rows,
  };
}

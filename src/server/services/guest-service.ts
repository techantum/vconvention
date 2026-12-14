import {
  hasGlobalPermission,
  hotelIdsForPermission,
  type AccessContext,
} from "@/lib/permissions/access";
import { todayIsoDate } from "@/lib/rooms/rules";
import { AppError } from "@/lib/utils/api";
import { phonesMatch } from "@/lib/utils/phone";
import {
  maskIdNumber,
  normalizeIndianPhone,
  validateIdNumberForType,
  type GuestIdProofType,
  type GuestSegment,
  type GuestStatus,
  type ListGuestsQuery,
  type UpsertGuestInput,
} from "@/lib/validations/guests";
import {
  findGuestById,
  findGuestConflict,
  insertGuest,
  insertGuests,
  listAllGuests,
  listGuestBookingActivity,
  updateGuestById,
} from "@/server/repositories/guest-repository";
import { listHotels } from "@/server/repositories/hotel-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";

export type GuestStayStatus = "checked-in" | "upcoming" | "past" | "none";

export type GuestDto = {
  id: string;
  hotelId: string | null;
  guestCode: string;
  fullName: string;
  phone: string;
  email: string;
  segment: GuestSegment;
  segmentLabel: string;
  idProofType: GuestIdProofType;
  idNumber: string;
  kycVerified: boolean;
  kycLabel: string;
  city: string | null;
  preferredCategory: string | null;
  staysCount: number;
  stayStatus: GuestStayStatus;
  status: GuestStatus;
  createdAt: string;
  updatedAt: string;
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

const VIEW_GUEST_PERMISSIONS = [
  "guest_management.view",
  "all_reservations.view",
  "walk_in_booking.view",
  "walk_in_booking.create",
  "hotels.view",
] as const;

const MANAGE_GUEST_PERMISSIONS = [
  "guest_management.create",
  "guest_management.update",
  "guest_management.edit",
  "all_reservations.update",
  "all_reservations.edit",
  "all_reservations.create",
  "walk_in_booking.create",
] as const;

function resolveGuestHotelScope(
  access: AccessContext,
  mode: "view" | "manage",
): "all" | string[] {
  const perms = mode === "manage" ? MANAGE_GUEST_PERMISSIONS : VIEW_GUEST_PERMISSIONS;
  for (const perm of perms) {
    if (hasGlobalPermission(access, perm)) {
      return "all";
    }
  }
  const scoped = new Set<string>();
  for (const perm of perms) {
    const ids = hotelIdsForPermission(access, perm);
    if (Array.isArray(ids)) {
      for (const id of ids) scoped.add(id);
    }
  }
  return [...scoped];
}

function assertHotelInScope(scope: "all" | string[], hotelId: string | null | undefined) {
  if (scope === "all") return;
  if (!hotelId || !scope.includes(hotelId)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to access guest profiles for this hotel.",
    );
  }
}

function generateGuestCode(): string {
  const datePart = todayIsoDate().slice(2).replace(/-/g, "");
  const randomPart = String(Math.floor(1000 + Math.random() * 9000));
  return `GST-${datePart}${randomPart}`;
}

function segmentDisplayLabel(segment: string): string {
  switch (segment) {
    case "vip":
      return "VIP";
    case "corporate":
      return "Corporate";
    case "repeat":
      return "Repeat Guest";
    case "regular":
    default:
      return "Regular";
  }
}

function kycDisplayLabel(idProofType: string, kycVerified: boolean): string {
  if (!kycVerified) return "ID Pending";
  switch (idProofType) {
    case "passport":
      return "Passport Verified";
    case "dl":
      return "DL Verified";
    case "aadhaar":
    default:
      return "Aadhaar Verified";
  }
}

function toGuestDto(
  row: Awaited<ReturnType<typeof listAllGuests>>[number],
  activityMap: Map<
    string,
    {
      hotelId: string | null;
      staysCount: number;
      stayStatus: GuestStayStatus;
      preferredCategory: string | null;
    }
  >,
): GuestDto {
  const hotelPrefix = row.hotelId ?? "none";
  const phoneKey = `${hotelPrefix}::p:${normalizeIndianPhone(row.phone)}`;
  const emailKey = `${hotelPrefix}::e:${row.email.trim().toLowerCase()}`;
  const stats = activityMap.get(phoneKey) ??
    activityMap.get(emailKey) ?? {
      hotelId: null,
      staysCount: 0,
      stayStatus: "none" as GuestStayStatus,
      preferredCategory: null,
    };

  const segment = (row.segment as GuestSegment) || "regular";
  const idProofType = (row.idProofType as GuestIdProofType) || "aadhaar";
  const kycVerified = Boolean(row.kycVerified && row.idNumber);

  return {
    id: row.id,
    hotelId: row.hotelId ?? stats.hotelId ?? null,
    guestCode: row.guestCode,
    fullName: row.fullName,
    phone: row.phone,
    email: row.email,
    segment,
    segmentLabel: segmentDisplayLabel(segment),
    idProofType,
    idNumber: row.idNumber ?? "",
    kycVerified,
    kycLabel: kycDisplayLabel(idProofType, kycVerified),
    city: row.city ?? null,
    preferredCategory: row.preferredCategory ?? stats.preferredCategory,
    staysCount: stats.staysCount,
    stayStatus: stats.stayStatus,
    status: (row.status as GuestStatus) === "disabled" ? "disabled" : "active",
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildGuestActivityMap(
  bookings: Awaited<ReturnType<typeof listGuestBookingActivity>>,
) {
  const today = todayIsoDate();
  const map = new Map<
    string,
    {
      hotelId: string | null;
      staysCount: number;
      stayStatus: GuestStayStatus;
      preferredCategory: string | null;
    }
  >();

  for (const booking of bookings) {
    if (booking.bookingStatus === "cancelled") continue;

    const hotelPrefix = booking.hotelId ?? "none";
    const keys: string[] = [];
    const normalizedPhone = normalizeIndianPhone(booking.guestPhone);
    if (normalizedPhone) keys.push(`${hotelPrefix}::p:${normalizedPhone}`);
    const normalizedEmail = booking.guestEmail.trim().toLowerCase();
    if (normalizedEmail) keys.push(`${hotelPrefix}::e:${normalizedEmail}`);

    let bookingStayStatus: GuestStayStatus = "past";
    if (booking.bookingStatus === "checked_in") {
      bookingStayStatus = "checked-in";
    } else if (booking.bookingStatus === "confirmed" && booking.checkOutDate >= today) {
      bookingStayStatus = "upcoming";
    }

    const priority = (s: GuestStayStatus) =>
      s === "checked-in" ? 3 : s === "upcoming" ? 2 : s === "past" ? 1 : 0;

    for (const key of keys) {
      const existing = map.get(key) ?? {
        hotelId: null as string | null,
        staysCount: 0,
        stayStatus: "none" as GuestStayStatus,
        preferredCategory: null as string | null,
      };
      existing.staysCount += 1;
      if (!existing.hotelId && booking.hotelId) {
        existing.hotelId = booking.hotelId;
      }
      if (!existing.preferredCategory && booking.categoryName) {
        existing.preferredCategory = booking.categoryName;
      }
      if (priority(bookingStayStatus) > priority(existing.stayStatus)) {
        existing.stayStatus = bookingStayStatus;
      }
      map.set(key, existing);
    }
  }

  return map;
}

export async function listGuestsDirectory(userId: string, query: ListGuestsQuery) {
  const access = await requireActiveAccess(userId);
  const hotelScope = resolveGuestHotelScope(access, "view");
  if (Array.isArray(hotelScope) && hotelScope.length === 0) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to view guest profiles.");
  }

  if (query.hotelId) {
    assertHotelInScope(hotelScope, query.hotelId);
  }

  const repoFilter = query.hotelId
    ? { hotelId: query.hotelId }
    : hotelScope === "all"
      ? undefined
      : { hotelIds: hotelScope };

  const [existingGuestRows, bookings, allHotels] = await Promise.all([
    listAllGuests(repoFilter),
    listGuestBookingActivity(repoFilter),
    hotelScope === "all"
      ? listHotels({ status: "active" })
      : listHotels({ status: "active", ids: hotelScope }),
  ]);

  const seenHotelPhones = new Set(
    existingGuestRows
      .map((g) => {
        const p = normalizeIndianPhone(g.phone);
        return p ? `${g.hotelId ?? "none"}::${p}` : "";
      })
      .filter(Boolean),
  );
  const usedCodes = new Set(existingGuestRows.map((g) => g.guestCode));

  const nextUniqueGuestCode = () => {
    let code = generateGuestCode();
    while (usedCodes.has(code)) {
      code = generateGuestCode();
    }
    usedCodes.add(code);
    return code;
  };

  const missingGuestInserts: Parameters<typeof insertGuests>[0] = [];
  for (const booking of bookings) {
    const normPhone = normalizeIndianPhone(booking.guestPhone);
    const key = `${booking.hotelId ?? "none"}::${normPhone}`;
    if (!normPhone || seenHotelPhones.has(key)) continue;
    seenHotelPhones.add(key);
    missingGuestInserts.push({
      hotelId: booking.hotelId,
      guestCode: nextUniqueGuestCode(),
      fullName: booking.guestName,
      phone: booking.guestPhone,
      email: booking.guestEmail ?? "",
      segment: "regular",
      idProofType: booking.idProofType || "aadhaar",
      kycVerified: false,
      preferredCategory: booking.categoryName,
      status: "active",
      createdBy: userId,
    });
  }

  let backfilledRows: typeof existingGuestRows = [];
  if (missingGuestInserts.length > 0) {
    try {
      backfilledRows = await insertGuests(missingGuestInserts);
    } catch {
      for (const item of missingGuestInserts) {
        try {
          const inserted = await insertGuest(item);
          if (inserted) backfilledRows.push(inserted);
        } catch {
          try {
            const fallbackInserted = await insertGuest({
              ...item,
              idProofType: "aadhaar",
            });
            if (fallbackInserted) backfilledRows.push(fallbackInserted);
          } catch {
            // Skip row if database constraint prevents persisting
          }
        }
      }
    }
  }
  const guestRows = [...backfilledRows, ...existingGuestRows];

  const activityMap = buildGuestActivityMap(bookings);
  const allDtos = guestRows.map((row) => toGuestDto(row, activityMap));
  const normalizedQ = (query.q ?? "").trim().toLowerCase();

  const filtered = allDtos.filter((guest) => {
    if (query.segment !== "all" && guest.segment !== query.segment) {
      return false;
    }
    if (query.stayStatus !== "all" && guest.stayStatus !== query.stayStatus) {
      return false;
    }
    if (query.kycStatus !== "all") {
      if (query.kycStatus === "verified" && !guest.kycVerified) return false;
      if (query.kycStatus === "pending" && guest.kycVerified) return false;
    }
    if (normalizedQ) {
      const haystack =
        `${guest.fullName} ${guest.guestCode} ${guest.phone} ${guest.email} ${guest.idNumber} ${guest.city ?? ""} ${guest.preferredCategory ?? ""}`.toLowerCase();
      if (!haystack.includes(normalizedQ)) return false;
    }
    return true;
  });

  const hotels = allHotels
    .filter((h) => h.status === "active")
    .map((h) => ({ id: h.id, name: h.name }));

  return { guests: filtered, hotels };
}

export async function getGuestDetailForEdit(userId: string, guestId: string) {
  const access = await requireActiveAccess(userId);
  const hotelScope = resolveGuestHotelScope(access, "view");
  if (Array.isArray(hotelScope) && hotelScope.length === 0) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to view guest profiles.");
  }

  const row = await findGuestById(guestId);
  if (!row) {
    throw new AppError(404, "NOT_FOUND", "Guest profile not found.");
  }
  assertHotelInScope(hotelScope, row.hotelId);

  const bookings = await listGuestBookingActivity(
    row.hotelId ? { hotelId: row.hotelId } : undefined,
  );
  const activityMap = buildGuestActivityMap(bookings);
  return { guest: toGuestDto(row, activityMap) };
}

export async function createGuestProfile(userId: string, input: UpsertGuestInput) {
  const access = await requireActiveAccess(userId);
  const hotelScope = resolveGuestHotelScope(access, "manage");
  if (Array.isArray(hotelScope) && hotelScope.length === 0) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to add guest profiles.");
  }

  let resolvedHotelId = input.hotelId ?? null;
  if (!resolvedHotelId) {
    if (Array.isArray(hotelScope) && hotelScope.length === 1) {
      resolvedHotelId = hotelScope[0]!;
    } else {
      const activeHotels =
        hotelScope === "all"
          ? await listHotels({ status: "active" })
          : await listHotels({ status: "active", ids: hotelScope });
      resolvedHotelId = activeHotels[0]?.id ?? null;
    }
  }

  if (!resolvedHotelId) {
    throw new AppError(400, "HOTEL_REQUIRED", "Please select a hotel for this guest profile.");
  }
  assertHotelInScope(hotelScope, resolvedHotelId);

  const conflict = await findGuestConflict(input.phone, input.email, {
    hotelId: resolvedHotelId,
  });
  if (conflict) {
    const fieldLabel = phonesMatch(conflict.phone, input.phone) ? "mobile number" : "email address";
    throw new AppError(
      409,
      "DUPLICATE_GUEST",
      `A guest profile with this ${fieldLabel} already exists in this hotel.`,
    );
  }

  let storedIdNumber: string | null = null;
  if (input.idNumber) {
    const idError = validateIdNumberForType(input.idProofType, input.idNumber, true);
    if (idError) {
      throw new AppError(400, "VALIDATION_ERROR", idError);
    }
    storedIdNumber = maskIdNumber(input.idProofType, input.idNumber);
  }

  const kycVerified = Boolean(storedIdNumber);
  const created = await insertGuest({
    hotelId: resolvedHotelId,
    guestCode: generateGuestCode(),
    fullName: input.fullName,
    phone: input.phone,
    email: input.email,
    segment: input.segment,
    idProofType: input.idProofType,
    idNumber: storedIdNumber,
    kycVerified,
    status: "active",
    createdBy: userId,
  });

  await writeAuditLog({
    userId,
    hotelId: resolvedHotelId,
    action: "guests.create",
    entityType: "guest",
    entityId: created.id,
    metadata: {
      guestCode: created.guestCode,
      fullName: created.fullName,
      segment: created.segment,
      kycVerified,
    },
  });

  const bookings = await listGuestBookingActivity({ hotelId: resolvedHotelId });
  const activityMap = buildGuestActivityMap(bookings);
  return { guest: toGuestDto(created, activityMap) };
}

export async function updateGuestProfile(
  userId: string,
  guestId: string,
  input: UpsertGuestInput,
) {
  const access = await requireActiveAccess(userId);
  const hotelScope = resolveGuestHotelScope(access, "manage");
  if (Array.isArray(hotelScope) && hotelScope.length === 0) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to edit guest profiles.");
  }

  const existing = await findGuestById(guestId);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Guest profile not found.");
  }
  assertHotelInScope(hotelScope, existing.hotelId);

  const targetHotelId = input.hotelId ?? existing.hotelId ?? null;
  if (targetHotelId && targetHotelId !== existing.hotelId) {
    assertHotelInScope(hotelScope, targetHotelId);
  }

  const conflict = await findGuestConflict(input.phone, input.email, {
    hotelId: targetHotelId,
    excludeId: guestId,
  });
  if (conflict) {
    const fieldLabel = phonesMatch(conflict.phone, input.phone) ? "mobile number" : "email address";
    throw new AppError(
      409,
      "DUPLICATE_GUEST",
      `Another guest profile with this ${fieldLabel} already exists in this hotel.`,
    );
  }

  let storedIdNumber: string | null = null;
  if (input.idNumber) {
    const isUnchangedExisting =
      existing.idProofType === input.idProofType &&
      existing.idNumber &&
      input.idNumber.trim().toUpperCase() === existing.idNumber.trim().toUpperCase();

    if (isUnchangedExisting) {
      storedIdNumber = existing.idNumber;
    } else {
      const idError = validateIdNumberForType(input.idProofType, input.idNumber, true);
      if (idError) {
        throw new AppError(400, "VALIDATION_ERROR", idError);
      }
      storedIdNumber = maskIdNumber(input.idProofType, input.idNumber);
    }
  }

  const kycVerified = Boolean(storedIdNumber);
  const updated = await updateGuestById(guestId, {
    hotelId: targetHotelId,
    fullName: input.fullName,
    phone: input.phone,
    email: input.email,
    segment: input.segment,
    idProofType: input.idProofType,
    idNumber: storedIdNumber,
    kycVerified,
  });

  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Guest profile not found.");
  }

  await writeAuditLog({
    userId,
    hotelId: targetHotelId,
    action: "guests.update",
    entityType: "guest",
    entityId: updated.id,
    metadata: {
      guestCode: updated.guestCode,
      fullName: updated.fullName,
      segment: updated.segment,
      kycVerified,
    },
  });

  const bookings = await listGuestBookingActivity(
    targetHotelId ? { hotelId: targetHotelId } : undefined,
  );
  const activityMap = buildGuestActivityMap(bookings);
  return { guest: toGuestDto(updated, activityMap) };
}

export async function toggleGuestAccountStatus(
  userId: string,
  guestId: string,
  nextStatus: GuestStatus,
) {
  const access = await requireActiveAccess(userId);
  const hotelScope = resolveGuestHotelScope(access, "manage");
  if (Array.isArray(hotelScope) && hotelScope.length === 0) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to update guest status.");
  }

  const existing = await findGuestById(guestId);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Guest profile not found.");
  }
  assertHotelInScope(hotelScope, existing.hotelId);

  const updated = await updateGuestById(guestId, { status: nextStatus });
  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Guest profile not found.");
  }

  await writeAuditLog({
    userId,
    hotelId: existing.hotelId,
    action: nextStatus === "disabled" ? "guests.disable" : "guests.enable",
    entityType: "guest",
    entityId: updated.id,
    metadata: {
      guestCode: updated.guestCode,
      previousStatus: existing.status,
      nextStatus,
    },
  });

  const bookings = await listGuestBookingActivity(
    existing.hotelId ? { hotelId: existing.hotelId } : undefined,
  );
  const activityMap = buildGuestActivityMap(bookings);
  return { guest: toGuestDto(updated, activityMap) };
}

import {
  hasGlobalPermission,
  hotelIdsForPermission,
  type AccessContext,
} from "@/lib/permissions/access";
import { todayIsoDate } from "@/lib/rooms/rules";
import { AppError } from "@/lib/utils/api";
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

function canViewGuests(access: AccessContext): boolean {
  const viewPermissions = [
    "guest_management.view",
    "all_reservations.view",
    "walk_in_booking.view",
    "walk_in_booking.create",
    "hotels.view",
  ];
  return viewPermissions.some(
    (perm) =>
      hasGlobalPermission(access, perm) ||
      hotelIdsForPermission(access, perm).length > 0,
  );
}

function canManageGuests(access: AccessContext): boolean {
  const writePermissions = [
    "guest_management.create",
    "guest_management.update",
    "guest_management.edit",
    "all_reservations.update",
    "all_reservations.edit",
    "all_reservations.create",
    "walk_in_booking.create",
  ];
  return writePermissions.some(
    (perm) =>
      hasGlobalPermission(access, perm) ||
      hotelIdsForPermission(access, perm).length > 0,
  );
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
  const phoneKey = `p:${normalizeIndianPhone(row.phone)}`;
  const emailKey = `e:${row.email.trim().toLowerCase()}`;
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

    const keys: string[] = [];
    const normalizedPhone = normalizeIndianPhone(booking.guestPhone);
    if (normalizedPhone) keys.push(`p:${normalizedPhone}`);
    const normalizedEmail = booking.guestEmail.trim().toLowerCase();
    if (normalizedEmail) keys.push(`e:${normalizedEmail}`);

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
  if (!canViewGuests(access)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to view guest profiles.");
  }

  const [existingGuestRows, bookings, allHotels] = await Promise.all([
    listAllGuests(),
    listGuestBookingActivity(),
    listHotels({ status: "active" }),
  ]);

  const seenPhones = new Set(
    existingGuestRows
      .map((g) => normalizeIndianPhone(g.phone))
      .filter((p) => p.length > 0),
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
    if (!normPhone || seenPhones.has(normPhone)) continue;
    seenPhones.add(normPhone);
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
  if (!canViewGuests(access)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to view guest profiles.");
  }

  const [row, bookings] = await Promise.all([
    findGuestById(guestId),
    listGuestBookingActivity(),
  ]);
  if (!row) {
    throw new AppError(404, "NOT_FOUND", "Guest profile not found.");
  }

  const activityMap = buildGuestActivityMap(bookings);
  return { guest: toGuestDto(row, activityMap) };
}

export async function createGuestProfile(userId: string, input: UpsertGuestInput) {
  const access = await requireActiveAccess(userId);
  if (!canManageGuests(access)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to add guest profiles.");
  }

  const conflict = await findGuestConflict(input.phone, input.email);
  if (conflict) {
    const fieldLabel = conflict.phone === input.phone ? "mobile number" : "email address";
    throw new AppError(
      409,
      "DUPLICATE_GUEST",
      `A guest profile with this ${fieldLabel} already exists.`,
    );
  }

  let storedIdNumber: string | null = null;
  if (input.idNumber) {
    const idError = validateIdNumberForType(input.idProofType, input.idNumber, false);
    if (idError) {
      throw new AppError(400, "VALIDATION_ERROR", idError);
    }
    storedIdNumber = maskIdNumber(input.idProofType, input.idNumber);
  }

  const kycVerified = Boolean(storedIdNumber);
  const created = await insertGuest({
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
    hotelId: null,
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

  const bookings = await listGuestBookingActivity();
  const activityMap = buildGuestActivityMap(bookings);
  return { guest: toGuestDto(created, activityMap) };
}

export async function updateGuestProfile(
  userId: string,
  guestId: string,
  input: UpsertGuestInput,
) {
  const access = await requireActiveAccess(userId);
  if (!canManageGuests(access)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to edit guest profiles.");
  }

  const existing = await findGuestById(guestId);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Guest profile not found.");
  }

  const conflict = await findGuestConflict(input.phone, input.email, guestId);
  if (conflict) {
    const fieldLabel = conflict.phone === input.phone ? "mobile number" : "email address";
    throw new AppError(
      409,
      "DUPLICATE_GUEST",
      `Another guest profile with this ${fieldLabel} already exists.`,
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
      const idError = validateIdNumberForType(input.idProofType, input.idNumber, false);
      if (idError) {
        throw new AppError(400, "VALIDATION_ERROR", idError);
      }
      storedIdNumber = maskIdNumber(input.idProofType, input.idNumber);
    }
  }

  const kycVerified = Boolean(storedIdNumber);
  const updated = await updateGuestById(guestId, {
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
    hotelId: null,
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

  const bookings = await listGuestBookingActivity();
  const activityMap = buildGuestActivityMap(bookings);
  return { guest: toGuestDto(updated, activityMap) };
}

export async function toggleGuestAccountStatus(
  userId: string,
  guestId: string,
  nextStatus: GuestStatus,
) {
  const access = await requireActiveAccess(userId);
  if (!canManageGuests(access)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to update guest status.");
  }

  const existing = await findGuestById(guestId);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Guest profile not found.");
  }

  const updated = await updateGuestById(guestId, { status: nextStatus });
  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Guest profile not found.");
  }

  await writeAuditLog({
    userId,
    hotelId: null,
    action: nextStatus === "disabled" ? "guests.disable" : "guests.enable",
    entityType: "guest",
    entityId: updated.id,
    metadata: {
      guestCode: updated.guestCode,
      previousStatus: existing.status,
      nextStatus,
    },
  });

  const bookings = await listGuestBookingActivity();
  const activityMap = buildGuestActivityMap(bookings);
  return { guest: toGuestDto(updated, activityMap) };
}

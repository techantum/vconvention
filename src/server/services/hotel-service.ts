import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { hasGlobalPermission, hasPermission, hotelIdsForPermission } from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import type { HotelCreateInput, HotelUpdateInput } from "@/lib/validations/hotels";
import {
  createHotel,
  findHotelById,
  listHotelCodes,
  listHotels,
  updateHotel,
} from "@/server/repositories/hotel-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";

async function requireActiveAccess(userId: string) {
  const access = await loadAccessContext(userId);
  if (!access) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }
  if (access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "This account cannot access hotels.");
  }
  return access;
}

export async function getNextPropertyCode(): Promise<string> {
  const codes = await listHotelCodes();
  let maxNumber = 0;
  for (const code of codes) {
    const match = code.trim().match(/^ORG[\s-]*(\d+)$/i);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNumber) {
        maxNumber = parsed;
      }
    }
  }
  return `ORG ${String(maxNumber + 1).padStart(2, "0")}`;
}

export async function listAuthorizedHotels(userId: string, status?: "active" | "inactive") {
  const access = await requireActiveAccess(userId);
  const scope = hotelIdsForPermission(access, "hotels.view");
  if (scope === "all") return listHotels({ status });
  return listHotels({ status, ids: scope });
}

export async function getAuthorizedHotel(userId: string, hotelId: string) {
  const access = await requireActiveAccess(userId);
  if (!hasPermission(access, "hotels.view", hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to view this property.");
  }

  const hotel = await findHotelById(hotelId);
  if (!hotel) {
    throw new AppError(404, "HOTEL_NOT_FOUND", "Property not found.");
  }

  return hotel;
}

const HOTEL_LOGO_DIR = path.join(process.cwd(), "public", "uploads", "hotels");
const ALLOWED_HOTEL_LOGO_TYPES = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
  ["image/svg+xml", "svg"],
]);

export async function uploadHotelLogoFile(userId: string, file: File) {
  const access = await requireActiveAccess(userId);
  if (!hasGlobalPermission(access, "hotels.create") && hotelIdsForPermission(access, "hotels.update") !== "all") {
    const updatable = hotelIdsForPermission(access, "hotels.update");
    if (Array.isArray(updatable) && updatable.length === 0) {
      throw new AppError(403, "FORBIDDEN", "You do not have permission to upload hotel logos.");
    }
  }

  const extension = ALLOWED_HOTEL_LOGO_TYPES.get(file.type);
  if (!extension) {
    throw new AppError(400, "INVALID_LOGO_TYPE", "Logo must be PNG, JPG, WEBP, or SVG.");
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new AppError(400, "LOGO_TOO_LARGE", "Logo must be 2MB or smaller.");
  }

  await mkdir(HOTEL_LOGO_DIR, { recursive: true });
  const filename = `hotel-logo-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extension}`;
  const absolute = path.join(HOTEL_LOGO_DIR, filename);
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(absolute, buffer);

  return `/uploads/hotels/${filename}`;
}

export async function createAuthorizedHotel(userId: string, input: HotelCreateInput) {
  const access = await requireActiveAccess(userId);
  if (!hasGlobalPermission(access, "hotels.create")) {
    throw new AppError(403, "FORBIDDEN", "Creating a property requires Super Admin access.");
  }

  const generatedCode = await getNextPropertyCode();

  const created = await createHotel({
    name: input.name,
    code: generatedCode,
    email: input.email,
    phone: input.phone ?? null,
    address: input.address ?? null,
    logoUrl: input.logoUrl ?? null,
    totalFloors: input.totalFloors ?? null,
    gstNumber: input.gstNumber ?? null,
    checkInTime: input.checkInTime ?? null,
    checkOutTime: input.checkOutTime ?? null,
    status: input.status,
  });

  await writeAuditLog({
    userId,
    hotelId: created.id,
    action: "hotel.created",
    entityType: "hotel",
    entityId: created.id,
    metadata: { code: created.code, name: created.name, status: created.status },
  });

  return created;
}

export async function updateAuthorizedHotel(userId: string, hotelId: string, input: HotelUpdateInput) {
  const access = await requireActiveAccess(userId);
  if (!hasPermission(access, "hotels.update", hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to update this property.");
  }

  const current = await findHotelById(hotelId);
  if (!current) {
    throw new AppError(404, "HOTEL_NOT_FOUND", "Property not found.");
  }

  const updated = await updateHotel(hotelId, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.email !== undefined ? { email: input.email } : {}),
    ...(input.phone !== undefined ? { phone: input.phone } : {}),
    ...(input.address !== undefined ? { address: input.address } : {}),
    ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
    ...(input.totalFloors !== undefined ? { totalFloors: input.totalFloors } : {}),
    ...(input.gstNumber !== undefined ? { gstNumber: input.gstNumber } : {}),
    ...(input.checkInTime !== undefined ? { checkInTime: input.checkInTime } : {}),
    ...(input.checkOutTime !== undefined ? { checkOutTime: input.checkOutTime } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
  });

  if (!updated) {
    throw new AppError(404, "HOTEL_NOT_FOUND", "Property not found.");
  }

  await writeAuditLog({
    userId,
    hotelId: updated.id,
    action: input.status !== undefined && Object.keys(input).length === 1 ? "hotel.status_changed" : "hotel.updated",
    entityType: "hotel",
    entityId: updated.id,
    metadata: { code: updated.code, name: updated.name, status: updated.status },
  });

  return updated;
}

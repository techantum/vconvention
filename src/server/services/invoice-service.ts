import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import {
  hotels,
  miscellaneousCharges,
  otaReservations,
  paymentTransactions,
  roomAllocations,
  roomCategories,
  rooms,
  stayExtensions,
  walkInBookings,
  type InvoiceLineItemRecord,
} from "@/lib/db/domain-schema";
import {
  hasGlobalPermission,
  hasPermission,
  hotelIdsForPermission,
  type AccessContext,
} from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import {
  createInvoiceWithSequence,
  findInvoiceById,
  listInvoicesForHotels,
  updateInvoiceRecord,
  type InvoiceRow,
} from "@/server/repositories/invoice-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";
import { getGstInvoiceSettings } from "@/server/services/gst-settings-service";
import {
  normalizePaymentCategory,
  resolveEffectiveGstFlag,
} from "@/lib/payments/payment-tax";

const INVOICE_VIEW_PERMISSIONS = ["invoices.view", "payments_gst_invoices.view"] as const;
const INVOICE_CREATE_PERMISSIONS = ["invoices.create", "payments_gst_invoices.create"] as const;
const INVOICE_UPDATE_PERMISSIONS = ["invoices.update", "payments_gst_invoices.update"] as const;

function hasAnyHotelPermission(
  access: AccessContext,
  permissions: readonly string[],
  hotelId: string,
): boolean {
  return permissions.some((p) => hasPermission(access, p, hotelId));
}

function resolveHotelScopeForAnyPermission(
  access: AccessContext,
  permissions: readonly string[],
  requestedHotelId?: string | null,
): readonly string[] | "all" {
  if (requestedHotelId) {
    if (!hasAnyHotelPermission(access, permissions, requestedHotelId)) {
      throw new AppError(403, "FORBIDDEN", "You do not have invoice permission for this hotel.");
    }
    return [requestedHotelId];
  }

  for (const permission of permissions) {
    if (hasGlobalPermission(access, permission)) {
      return "all";
    }
  }

  const allowedIds = new Set<string>();
  for (const permission of permissions) {
    const scope = hotelIdsForPermission(access, permission);
    if (scope === "all") return "all";
    for (const id of scope) allowedIds.add(id);
  }

  if (allowedIds.size === 0) {
    throw new AppError(403, "FORBIDDEN", "You do not have invoice permissions.");
  }
  return [...allowedIds];
}

export const invoiceLineItemSchema = z.object({
  description: z.string().trim().min(1).max(200),
  category: z.enum(["room", "extension", "misc", "discount"]),
  quantity: z.coerce.number().finite().min(0).default(1),
  unitRate: z.coerce.number().finite().min(0).default(0),
  amount: z.coerce.number().finite().min(0),
  gstRate: z.coerce.number().finite().min(0).max(100).default(0),
  gstAmount: z.coerce.number().finite().min(0).default(0),
});

export const createInvoiceSchema = z.object({
  hotelId: z.string().uuid(),
  walkInId: z.string().uuid().nullable().optional(),
  allocationId: z.string().uuid().nullable().optional(),
  bookingCode: z.string().trim().min(1, "Booking code is required.").max(80),
  invoiceNumber: z.string().trim().max(64).optional(),
  invoiceDate: z.string().trim().min(8).max(20).optional(),
  status: z.enum(["draft", "issued"]).default("issued"),
  guestName: z.string().trim().min(1, "Guest name is required.").max(160),
  guestPhone: z.string().trim().max(40).default(""),
  guestEmail: z.string().trim().max(160).default(""),
  guestAddress: z.string().trim().max(400).default(""),
  guestGstin: z.string().trim().max(32).default(""),
  guestIdProof: z.string().trim().max(120).default(""),
  roomSummary: z.string().trim().max(160).default(""),
  checkInDate: z.string().trim().max(20).default(""),
  checkOutDate: z.string().trim().max(20).default(""),
  nights: z.coerce.number().int().min(1).max(365).default(1),
  source: z.string().trim().max(60).default("walk_in"),
  paymentCollectionType: z
    .enum(["hotel_collected", "ota_prepaid", "pay_at_hotel"])
    .default("hotel_collected"),
  paymentCategory: z.enum(["online", "offline"]).default("online"),
  gstApplicable: z.boolean().default(true),
  taxExemptionReason: z.string().trim().max(240).default(""),
  documentType: z.enum(["tax_invoice", "bill_of_supply"]).optional(),
  paymentMethod: z.string().trim().max(80).default(""),
  roomCharges: z.coerce.number().finite().min(0).default(0),
  extensionCharges: z.coerce.number().finite().min(0).default(0),
  miscCharges: z.coerce.number().finite().min(0).default(0),
  discountAmount: z.coerce.number().finite().min(0).default(0),
  gstRate: z.coerce.number().finite().min(0).max(100).default(0),
  gstAmount: z.coerce.number().finite().min(0).optional(),
  paidAmount: z.coerce.number().finite().min(0).default(0),
  lineItems: z.array(invoiceLineItemSchema).optional(),
  notes: z.string().trim().max(2000).default(""),
  footerText: z.string().trim().max(5000).optional(),
  termsAndConditions: z.string().trim().max(5000).optional(),
});

export const updateInvoiceSchema = z.object({
  status: z.enum(["draft", "issued", "void"]).optional(),
  invoiceDate: z.string().trim().min(8).max(20).optional(),
  guestName: z.string().trim().min(1).max(160).optional(),
  guestPhone: z.string().trim().max(40).optional(),
  guestEmail: z.string().trim().max(160).optional(),
  guestAddress: z.string().trim().max(400).optional(),
  guestGstin: z.string().trim().max(32).optional(),
  guestIdProof: z.string().trim().max(120).optional(),
  paymentMethod: z.string().trim().max(80).optional(),
  paymentCategory: z.enum(["online", "offline"]).optional(),
  gstApplicable: z.boolean().optional(),
  taxExemptionReason: z.string().trim().max(240).optional(),
  documentType: z.enum(["tax_invoice", "bill_of_supply"]).optional(),
  roomCharges: z.coerce.number().finite().min(0).optional(),
  extensionCharges: z.coerce.number().finite().min(0).optional(),
  miscCharges: z.coerce.number().finite().min(0).optional(),
  discountAmount: z.coerce.number().finite().min(0).optional(),
  gstRate: z.coerce.number().finite().min(0).max(100).optional(),
  gstAmount: z.coerce.number().finite().min(0).optional(),
  paidAmount: z.coerce.number().finite().min(0).optional(),
  lineItems: z.array(invoiceLineItemSchema).optional(),
  notes: z.string().trim().max(2000).optional(),
  footerText: z.string().trim().max(5000).optional(),
  termsAndConditions: z.string().trim().max(5000).optional(),
});

export type InvoiceDto = {
  id: string;
  hotelId: string;
  walkInId: string | null;
  allocationId: string | null;
  invoiceNumber: string;
  bookingCode: string;
  status: "draft" | "issued" | "void";
  invoiceDate: string;
  hotelName: string;
  hotelAddress: string;
  hotelPhone: string;
  hotelEmail: string;
  hotelGstin: string;
  sacCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  guestAddress: string;
  guestGstin: string;
  guestIdProof: string;
  roomSummary: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  source: string;
  paymentCollectionType: string;
  paymentCategory: "online" | "offline";
  gstApplicable: boolean;
  taxExemptionReason: string;
  documentType: "tax_invoice" | "bill_of_supply";
  paymentMethod: string;
  roomCharges: number;
  extensionCharges: number;
  miscCharges: number;
  discountAmount: number;
  subtotal: number;
  gstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  lineItems: InvoiceLineItemRecord[];
  notes: string;
  footerText: string;
  termsAndConditions: string;
  issuedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BillableBookingDto = {
  id: string;
  walkInId: string | null;
  allocationId: string | null;
  hotelId: string;
  hotelName: string;
  hotelAddress: string;
  hotelPhone: string;
  hotelEmail: string;
  hotelGstin: string;
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  guestIdProof: string;
  roomSummary: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  source: string;
  paymentCollectionType: "hotel_collected" | "ota_prepaid" | "pay_at_hotel";
  paymentMethod: string;
  originalRoomCharges: number;
  extensionCharges: number;
  miscCharges: number;
  miscGstAmount: number;
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  lineItems: InvoiceLineItemRecord[];
};

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function calcNights(checkIn: string, checkOut: string): number {
  const start = new Date(`${checkIn}T00:00:00Z`).getTime();
  const end = new Date(`${checkOut}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 1;
  return Math.max(1, Math.round((end - start) / 86_400_000));
}

function formatHotelAddress(hotel: { address: string | null }): string {
  return hotel.address?.trim() ?? "";
}

function toInvoiceDto(row: InvoiceRow): InvoiceDto {
  return {
    id: row.id,
    hotelId: row.hotelId,
    walkInId: row.walkInId,
    allocationId: row.allocationId,
    invoiceNumber: row.invoiceNumber,
    bookingCode: row.bookingCode,
    status: (row.status as "draft" | "issued" | "void") ?? "draft",
    invoiceDate: row.invoiceDate,
    hotelName: row.hotelName,
    hotelAddress: row.hotelAddress,
    hotelPhone: row.hotelPhone,
    hotelEmail: row.hotelEmail,
    hotelGstin: row.hotelGstin,
    sacCode: row.sacCode,
    guestName: row.guestName,
    guestPhone: row.guestPhone,
    guestEmail: row.guestEmail,
    guestAddress: row.guestAddress,
    guestGstin: row.guestGstin,
    guestIdProof: row.guestIdProof,
    roomSummary: row.roomSummary,
    checkInDate: row.checkInDate,
    checkOutDate: row.checkOutDate,
    nights: row.nights,
    source: row.source,
    paymentCollectionType: row.paymentCollectionType,
    paymentCategory: normalizePaymentCategory(row.paymentCategory),
    gstApplicable: Boolean(row.gstApplicable),
    taxExemptionReason: row.taxExemptionReason ?? "",
    documentType: row.documentType === "bill_of_supply" ? "bill_of_supply" : "tax_invoice",
    paymentMethod: row.paymentMethod,
    roomCharges: Number(row.roomCharges) || 0,
    extensionCharges: Number(row.extensionCharges) || 0,
    miscCharges: Number(row.miscCharges) || 0,
    discountAmount: Number(row.discountAmount) || 0,
    subtotal: Number(row.subtotal) || 0,
    gstRate: Number(row.gstRate) || 0,
    cgstAmount: Number(row.cgstAmount) || 0,
    sgstAmount: Number(row.sgstAmount) || 0,
    gstAmount: Number(row.gstAmount) || 0,
    totalAmount: Number(row.totalAmount) || 0,
    paidAmount: Number(row.paidAmount) || 0,
    balanceDue: Number(row.balanceDue) || 0,
    lineItems: Array.isArray(row.lineItems) ? row.lineItems : [],
    notes: row.notes,
    footerText: row.footerText,
    termsAndConditions: row.termsAndConditions,
    issuedAt: row.issuedAt ? row.issuedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildDefaultLineItems(params: {
  roomSummary: string;
  nights: number;
  roomCharges: number;
  extensionCharges: number;
  miscCharges: number;
  discountAmount: number;
  gstRate: number;
}): InvoiceLineItemRecord[] {
  const items: InvoiceLineItemRecord[] = [];
  if (params.roomCharges > 0) {
    items.push({
      description: `Room Accommodation${params.roomSummary ? ` (${params.roomSummary})` : ""}`,
      category: "room",
      quantity: params.nights,
      unitRate: round2(params.roomCharges / Math.max(1, params.nights)),
      amount: round2(params.roomCharges),
      gstRate: params.gstRate,
      gstAmount: round2((params.roomCharges * params.gstRate) / 100),
    });
  }
  if (params.extensionCharges > 0) {
    items.push({
      description: "Stay Extension Charges",
      category: "extension",
      quantity: 1,
      unitRate: round2(params.extensionCharges),
      amount: round2(params.extensionCharges),
      gstRate: params.gstRate,
      gstAmount: round2((params.extensionCharges * params.gstRate) / 100),
    });
  }
  if (params.miscCharges > 0) {
    items.push({
      description: "Miscellaneous & Additional Charges",
      category: "misc",
      quantity: 1,
      unitRate: round2(params.miscCharges),
      amount: round2(params.miscCharges),
      gstRate: 0,
      gstAmount: 0,
    });
  }
  if (params.discountAmount > 0) {
    items.push({
      description: "Discount",
      category: "discount",
      quantity: 1,
      unitRate: round2(params.discountAmount),
      amount: round2(params.discountAmount),
      gstRate: 0,
      gstAmount: 0,
    });
  }
  return items;
}

export async function listInvoicesForUser(
  userId: string,
  hotelId?: string | null,
): Promise<{
  invoices: InvoiceDto[];
  hotels: Array<{ id: string; name: string }>;
}> {
  const access = await loadAccessContext(userId);
  if (!access || access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "An active account is required.");
  }

  const scope = resolveHotelScopeForAnyPermission(access, INVOICE_VIEW_PERMISSIONS, hotelId);
  const [rows, hotelRows] = await Promise.all([
    listInvoicesForHotels(scope),
    scope === "all"
      ? db.select({ id: hotels.id, name: hotels.name }).from(hotels).where(eq(hotels.status, "active"))
      : db
          .select({ id: hotels.id, name: hotels.name })
          .from(hotels)
          .where(and(inArray(hotels.id, [...scope]), eq(hotels.status, "active"))),
  ]);

  return {
    invoices: rows.map(toInvoiceDto),
    hotels: hotelRows,
  };
}

export async function getInvoiceForUser(userId: string, invoiceId: string): Promise<InvoiceDto> {
  const access = await loadAccessContext(userId);
  if (!access || access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "An active account is required.");
  }

  const row = await findInvoiceById(invoiceId);
  if (!row) {
    throw new AppError(404, "INVOICE_NOT_FOUND", "Invoice not found.");
  }

  if (!hasAnyHotelPermission(access, INVOICE_VIEW_PERMISSIONS, row.hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to view this invoice.");
  }

  return toInvoiceDto(row);
}

export async function listBillableBookingsForUser(
  userId: string,
  hotelId?: string | null,
): Promise<BillableBookingDto[]> {
  const access = await loadAccessContext(userId);
  if (!access || access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "An active account is required.");
  }

  const scope = resolveHotelScopeForAnyPermission(access, INVOICE_VIEW_PERMISSIONS, hotelId);
  const settings = await getGstInvoiceSettings();

  const hotelFilter = scope === "all" ? undefined : inArray(hotels.id, [...scope]);
  const hotelRows = await db.select().from(hotels).where(hotelFilter);
  const hotelMap = new Map(hotelRows.map((h) => [h.id, h]));
  const hotelIds = hotelRows.map((h) => h.id);
  if (hotelIds.length === 0) return [];

  const [walkInRows, allocationRows, otaRows, extRows, miscRows, paymentRows] = await Promise.all([
    db
      .select({
        id: walkInBookings.id,
        allocationId: walkInBookings.allocationId,
        hotelId: walkInBookings.hotelId,
        bookingCode: walkInBookings.bookingCode,
        guestName: walkInBookings.guestName,
        guestPhone: walkInBookings.guestPhone,
        guestEmail: walkInBookings.guestEmail,
        idProofType: walkInBookings.idProofType,
        checkInDate: walkInBookings.checkInDate,
        checkOutDate: walkInBookings.checkOutDate,
        roomTariff: walkInBookings.roomTariff,
        gstAmount: walkInBookings.gstAmount,
        totalPayable: walkInBookings.totalPayable,
        advanceAmount: walkInBookings.advanceAmount,
        paymentMode: walkInBookings.paymentMode,
        status: walkInBookings.bookingStatus,
        roomNumber: rooms.roomNumber,
        categoryName: roomCategories.name,
      })
      .from(walkInBookings)
      .innerJoin(rooms, eq(walkInBookings.roomId, rooms.id))
      .innerJoin(roomCategories, eq(walkInBookings.categoryId, roomCategories.id))
      .where(inArray(walkInBookings.hotelId, hotelIds)),
    db
      .select({
        id: roomAllocations.id,
        hotelId: roomAllocations.hotelId,
        bookingCode: roomAllocations.reservationCode,
        guestName: roomAllocations.guestName,
        source: roomAllocations.source,
        channelName: roomAllocations.channelName,
        checkInDate: roomAllocations.checkInDate,
        checkOutDate: roomAllocations.checkOutDate,
        status: roomAllocations.status,
        roomNumber: rooms.roomNumber,
        categoryName: roomCategories.name,
        categoryBaseRate: roomCategories.baseRate,
      })
      .from(roomAllocations)
      .innerJoin(rooms, eq(roomAllocations.roomId, rooms.id))
      .innerJoin(roomCategories, eq(roomAllocations.categoryId, roomCategories.id))
      .where(inArray(roomAllocations.hotelId, hotelIds)),
    db.select().from(otaReservations).where(inArray(otaReservations.hotelId, hotelIds)),
    db
      .select()
      .from(stayExtensions)
      .where(and(inArray(stayExtensions.hotelId, hotelIds), eq(stayExtensions.status, "confirmed"))),
    db.select().from(miscellaneousCharges).where(inArray(miscellaneousCharges.hotelId, hotelIds)),
    db
      .select()
      .from(paymentTransactions)
      .where(
        and(
          inArray(paymentTransactions.hotelId, hotelIds),
          inArray(paymentTransactions.status, ["succeeded", "captured"]),
        ),
      ),
  ]);

  const otaByAllocationId = new Map<string, (typeof otaRows)[number]>();
  const otaByRef = new Map<string, (typeof otaRows)[number]>();
  for (const ota of otaRows) {
    if (ota.allocationId) otaByAllocationId.set(ota.allocationId, ota);
    otaByRef.set(`${ota.hotelId}:${ota.externalBookingId}`, ota);
  }

  const extByBookingCode = new Map<string, (typeof extRows)[number][]>();
  for (const ext of extRows) {
    const key = `${ext.hotelId}:${ext.bookingCode}`;
    const list = extByBookingCode.get(key) ?? [];
    list.push(ext);
    extByBookingCode.set(key, list);
  }

  const miscByBookingCode = new Map<string, (typeof miscRows)[number][]>();
  for (const m of miscRows) {
    if (m.folioStatus === "voided" || !m.bookingRef) continue;
    const key = `${m.hotelId}:${m.bookingRef}`;
    const list = miscByBookingCode.get(key) ?? [];
    list.push(m);
    miscByBookingCode.set(key, list);
  }

  const paidByAllocationId = new Map<string, number>();
  for (const p of paymentRows) {
    if (p.allocationId) {
      paidByAllocationId.set(
        p.allocationId,
        round2((paidByAllocationId.get(p.allocationId) ?? 0) + (Number(p.amount) || 0)),
      );
    }
  }

  const result: BillableBookingDto[] = [];
  const linkedAllocationIds = new Set<string>();

  for (const w of walkInRows) {
    if (w.status === "cancelled") continue;
    if (w.allocationId) linkedAllocationIds.add(w.allocationId);
    const hotel = hotelMap.get(w.hotelId);
    if (!hotel) continue;

    const nights = calcNights(w.checkInDate, w.checkOutDate);
    const totalRoomTariff = Number(w.roomTariff) || 0;
    const roomGst = Number(w.gstAmount) || 0;
    const gstRate = totalRoomTariff > 0 && roomGst > 0 ? round2((roomGst / totalRoomTariff) * 100) : 0;

    // Separate approved stay extensions from original room charges
    const approvedExts = extByBookingCode.get(`${w.hotelId}:${w.bookingCode}`) ?? [];
    const extTotalGross = approvedExts.reduce((s, e) => s + (Number(e.additionalCharges) || 0), 0);
    const extBase =
      gstRate > 0 ? round2(extTotalGross / (1 + gstRate / 100)) : round2(extTotalGross);
    const originalRoomCharges = round2(Math.max(0, totalRoomTariff - extBase));
    const extensionCharges = round2(Math.min(totalRoomTariff, extBase));

    const miscList = miscByBookingCode.get(`${w.hotelId}:${w.bookingCode}`) ?? [];
    const miscBase = round2(
      miscList.reduce((s, m) => s + (Number(m.unitRate) || 0) * (Number(m.quantity) || 1), 0),
    );
    const miscTotal = round2(miscList.reduce((s, m) => s + (Number(m.amount) || 0), 0));
    const miscGstAmount = round2(Math.max(0, miscTotal - miscBase));

    const totalGst = round2(roomGst + miscGstAmount);
    const totalAmount = round2(originalRoomCharges + extensionCharges + miscBase + totalGst);
    const paidAmount = round2(Number(w.advanceAmount) || 0);
    const balanceDue = round2(Math.max(0, totalAmount - paidAmount));

    const lineItems: InvoiceLineItemRecord[] = [
      {
        description: `Room ${w.roomNumber} (${w.categoryName})`,
        category: "room",
        quantity: nights,
        unitRate: round2(originalRoomCharges / Math.max(1, nights)),
        amount: originalRoomCharges,
        gstRate,
        gstAmount: round2((originalRoomCharges * gstRate) / 100),
      },
    ];
    if (extensionCharges > 0) {
      lineItems.push({
        description: `Stay Extension (${approvedExts.reduce((s, e) => s + e.extraNights, 0)} extra night(s))`,
        category: "extension",
        quantity: approvedExts.reduce((s, e) => s + e.extraNights, 0) || 1,
        unitRate: round2(
          extensionCharges / Math.max(1, approvedExts.reduce((s, e) => s + e.extraNights, 0) || 1),
        ),
        amount: extensionCharges,
        gstRate,
        gstAmount: round2(Math.max(0, roomGst - (originalRoomCharges * gstRate) / 100)),
      });
    }
    for (const m of miscList) {
      const mBase = round2((Number(m.unitRate) || 0) * (Number(m.quantity) || 1));
      const mTotal = round2(Number(m.amount) || mBase);
      lineItems.push({
        description: m.description || m.chargeCategory,
        category: "misc",
        quantity: Number(m.quantity) || 1,
        unitRate: Number(m.unitRate) || mBase,
        amount: mBase,
        gstRate: Number(m.gstRate) || 0,
        gstAmount: round2(Math.max(0, mTotal - mBase)),
      });
    }

    result.push({
      id: w.id,
      walkInId: w.id,
      allocationId: w.allocationId,
      hotelId: w.hotelId,
      hotelName: hotel.name,
      hotelAddress: formatHotelAddress(hotel),
      hotelPhone: hotel.phone ?? "",
      hotelEmail: hotel.email ?? "",
      hotelGstin: hotel.gstNumber ?? settings.propertyGstin,
      bookingCode: w.bookingCode,
      guestName: w.guestName,
      guestPhone: w.guestPhone ?? "",
      guestEmail: w.guestEmail ?? "",
      guestIdProof: w.idProofType ?? "",
      roomSummary: `Room ${w.roomNumber} (${w.categoryName})`,
      checkInDate: w.checkInDate,
      checkOutDate: w.checkOutDate,
      nights,
      source: "walk_in",
      paymentCollectionType: "hotel_collected",
      paymentMethod: w.paymentMode,
      originalRoomCharges,
      extensionCharges,
      miscCharges: miscBase,
      miscGstAmount,
      gstRate,
      gstAmount: totalGst,
      totalAmount,
      paidAmount,
      balanceDue,
      lineItems,
    });
  }

  for (const a of allocationRows) {
    if (a.status === "cancelled" || linkedAllocationIds.has(a.id)) continue;
    const hotel = hotelMap.get(a.hotelId);
    if (!hotel) continue;

    const ota = otaByAllocationId.get(a.id) ?? otaByRef.get(`${a.hotelId}:${a.bookingCode}`);
    const nights = calcNights(a.checkInDate, a.checkOutDate);
    const fallbackTotal = round2(nights * (Number(a.categoryBaseRate) || 0));
    const roomGross = ota ? Number(ota.grossAmount) || fallbackTotal : fallbackTotal;
    const paymentCollectionType: "hotel_collected" | "ota_prepaid" | "pay_at_hotel" =
      ota?.paymentCollectionType === "ota_prepaid"
        ? "ota_prepaid"
        : ota?.paymentCollectionType === "pay_at_hotel"
          ? "pay_at_hotel"
          : "hotel_collected";

    const miscList = miscByBookingCode.get(`${a.hotelId}:${a.bookingCode}`) ?? [];
    const extMisc = miscList.filter((m) => m.chargeCategory === "Stay Extension");
    const otherMisc = miscList.filter((m) => m.chargeCategory !== "Stay Extension");

    const extensionCharges = round2(
      extMisc.reduce((s, m) => s + (Number(m.unitRate) || 0) * (Number(m.quantity) || 1), 0),
    );
    const miscBase = round2(
      otherMisc.reduce((s, m) => s + (Number(m.unitRate) || 0) * (Number(m.quantity) || 1), 0),
    );
    const miscTotal = round2(miscList.reduce((s, m) => s + (Number(m.amount) || 0), 0));
    const miscGstAmount = round2(Math.max(0, miscTotal - extensionCharges - miscBase));

    const totalAmount = round2(roomGross + extensionCharges + miscBase + miscGstAmount);
    const recordedPayments = paidByAllocationId.get(a.id) ?? 0;
    const paidAmount =
      paymentCollectionType === "ota_prepaid"
        ? round2(Math.min(totalAmount, roomGross + recordedPayments))
        : round2(recordedPayments);
    const balanceDue = round2(Math.max(0, totalAmount - paidAmount));

    const lineItems: InvoiceLineItemRecord[] = [
      {
        description: `Room ${a.roomNumber} (${a.categoryName}) — ${a.channelName}`,
        category: "room",
        quantity: nights,
        unitRate: round2(roomGross / Math.max(1, nights)),
        amount: roomGross,
        gstRate: 0,
        gstAmount: 0,
      },
    ];
    for (const m of miscList) {
      const mBase = round2((Number(m.unitRate) || 0) * (Number(m.quantity) || 1));
      const mTotal = round2(Number(m.amount) || mBase);
      lineItems.push({
        description: m.description || m.chargeCategory,
        category: m.chargeCategory === "Stay Extension" ? "extension" : "misc",
        quantity: Number(m.quantity) || 1,
        unitRate: Number(m.unitRate) || mBase,
        amount: mBase,
        gstRate: Number(m.gstRate) || 0,
        gstAmount: round2(Math.max(0, mTotal - mBase)),
      });
    }

    result.push({
      id: a.id,
      walkInId: null,
      allocationId: a.id,
      hotelId: a.hotelId,
      hotelName: hotel.name,
      hotelAddress: formatHotelAddress(hotel),
      hotelPhone: hotel.phone ?? "",
      hotelEmail: hotel.email ?? "",
      hotelGstin: hotel.gstNumber ?? settings.propertyGstin,
      bookingCode: a.bookingCode,
      guestName: a.guestName,
      guestPhone: ota?.guestPhone ?? "",
      guestEmail: ota?.guestEmail ?? "",
      guestIdProof: "",
      roomSummary: `Room ${a.roomNumber} (${a.categoryName})`,
      checkInDate: a.checkInDate,
      checkOutDate: a.checkOutDate,
      nights,
      source: a.source,
      paymentCollectionType,
      paymentMethod:
        paymentCollectionType === "ota_prepaid" ? `${a.channelName} Prepaid` : "Pay at Hotel",
      originalRoomCharges: roomGross,
      extensionCharges,
      miscCharges: miscBase,
      miscGstAmount,
      gstRate: 0,
      gstAmount: miscGstAmount,
      totalAmount,
      paidAmount,
      balanceDue,
      lineItems,
    });
  }

  return result;
}

export async function createInvoiceForUser(
  userId: string,
  input: z.infer<typeof createInvoiceSchema>,
): Promise<InvoiceDto> {
  const access = await loadAccessContext(userId);
  if (!access || access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "An active account is required.");
  }
  if (!hasAnyHotelPermission(access, INVOICE_CREATE_PERMISSIONS, input.hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to create invoices for this hotel.");
  }

  const [hotel] = await db.select().from(hotels).where(eq(hotels.id, input.hotelId)).limit(1);
  if (!hotel) {
    throw new AppError(404, "HOTEL_NOT_FOUND", "Hotel not found.");
  }

  const settings = await getGstInvoiceSettings();
  const paymentCategory = normalizePaymentCategory(input.paymentCategory);
  const effectiveGstApplicable = resolveEffectiveGstFlag(paymentCategory, input.gstApplicable);
  const trimmedReason = effectiveGstApplicable ? "" : input.taxExemptionReason.trim();
  const effectiveGstRate = effectiveGstApplicable ? input.gstRate : 0;
  const subtotal = round2(
    Math.max(
      0,
      input.roomCharges + input.extensionCharges + input.miscCharges - input.discountAmount,
    ),
  );
  const computedGst = effectiveGstApplicable
    ? input.gstAmount !== undefined
      ? round2(input.gstAmount)
      : round2(((input.roomCharges + input.extensionCharges) * effectiveGstRate) / 100)
    : 0;
  const cgst = round2(computedGst / 2);
  const sgst = round2(computedGst - cgst);
  const totalAmount = round2(subtotal + computedGst);
  const balanceDue = round2(Math.max(0, totalAmount - input.paidAmount));
  const documentType = effectiveGstApplicable ? "tax_invoice" : "bill_of_supply";
  const invoiceDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const lineItems =
    input.lineItems && input.lineItems.length > 0
      ? input.lineItems
      : buildDefaultLineItems({
          roomSummary: input.roomSummary,
          nights: input.nights,
          roomCharges: input.roomCharges,
          extensionCharges: input.extensionCharges,
          miscCharges: input.miscCharges,
          discountAmount: input.discountAmount,
          gstRate: input.gstRate,
        });

  const created = await createInvoiceWithSequence({
    hotelId: input.hotelId,
    walkInId: input.walkInId ?? null,
    allocationId: input.allocationId ?? null,
    invoiceNumber: input.invoiceNumber,
    bookingCode: input.bookingCode,
    status: input.status,
    invoiceDate,
    hotelName: hotel.name,
    hotelAddress: formatHotelAddress(hotel),
    hotelPhone: hotel.phone ?? "",
    hotelEmail: hotel.email ?? "",
    hotelGstin: hotel.gstNumber?.trim() || settings.propertyGstin,
    sacCode: settings.accommodationHsnCode || "996311",
    guestName: input.guestName,
    guestPhone: input.guestPhone,
    guestEmail: input.guestEmail,
    guestAddress: input.guestAddress,
    guestGstin: input.guestGstin,
    guestIdProof: input.guestIdProof,
    roomSummary: input.roomSummary,
    checkInDate: input.checkInDate,
    checkOutDate: input.checkOutDate,
    nights: input.nights,
    source: input.source,
    paymentCollectionType: input.paymentCollectionType,
    paymentCategory,
    gstApplicable: effectiveGstApplicable,
    taxExemptionReason: trimmedReason,
    documentType,
    paymentMethod: input.paymentMethod,
    roomCharges: round2(input.roomCharges).toFixed(2),
    extensionCharges: round2(input.extensionCharges).toFixed(2),
    miscCharges: round2(input.miscCharges).toFixed(2),
    discountAmount: round2(input.discountAmount).toFixed(2),
    subtotal: subtotal.toFixed(2),
    gstRate: round2(effectiveGstRate).toFixed(2),
    cgstAmount: cgst.toFixed(2),
    sgstAmount: sgst.toFixed(2),
    gstAmount: computedGst.toFixed(2),
    totalAmount: totalAmount.toFixed(2),
    paidAmount: round2(input.paidAmount).toFixed(2),
    balanceDue: balanceDue.toFixed(2),
    lineItems,
    notes: input.notes,
    footerText: input.footerText ?? settings.defaultFooter,
    termsAndConditions: input.termsAndConditions ?? settings.termsAndConditions,
    issuedAt: input.status === "issued" ? new Date() : null,
    issuedBy: input.status === "issued" ? userId : null,
    createdBy: userId,
  });

  await writeAuditLog({
    userId,
    hotelId: input.hotelId,
    action: input.status === "issued" ? "invoice.issued" : "invoice.created",
    entityType: "invoice",
    entityId: created.id,
    metadata: {
      invoiceNumber: created.invoiceNumber,
      bookingCode: created.bookingCode,
      status: created.status,
      totalAmount,
    },
  });

  return toInvoiceDto(created);
}

export async function updateInvoiceForUser(
  userId: string,
  invoiceId: string,
  input: z.infer<typeof updateInvoiceSchema>,
): Promise<InvoiceDto> {
  const access = await loadAccessContext(userId);
  if (!access || access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "An active account is required.");
  }

  const existing = await findInvoiceById(invoiceId);
  if (!existing) {
    throw new AppError(404, "INVOICE_NOT_FOUND", "Invoice not found.");
  }

  if (!hasAnyHotelPermission(access, INVOICE_UPDATE_PERMISSIONS, existing.hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to update this invoice.");
  }

  // SOW M12 #17: Restrict unauthorised changes to issued invoices
  if (existing.status === "issued" || existing.status === "void") {
    const isSuperAdmin = access.assignments.some(
      (a) => a.isGlobalRole && a.roleKey === "super_admin",
    );
    const isVoidActionOnly =
      existing.status === "issued" &&
      input.status === "void" &&
      isSuperAdmin &&
      Object.keys(input).every((k) => k === "status" || k === "notes");

    if (!isVoidActionOnly) {
      throw new AppError(
        409,
        "INVOICE_LOCKED",
        `Invoice ${existing.invoiceNumber} is ${existing.status} and cannot be modified.`,
      );
    }

    const voided = await updateInvoiceRecord(invoiceId, {
      status: "void",
      notes: input.notes ?? existing.notes,
    });
    if (!voided) {
      throw new AppError(500, "INVOICE_UPDATE_FAILED", "Could not void invoice.");
    }
    await writeAuditLog({
      userId,
      hotelId: existing.hotelId,
      action: "invoice.voided",
      entityType: "invoice",
      entityId: existing.id,
      metadata: { invoiceNumber: existing.invoiceNumber },
    });
    return toInvoiceDto(voided);
  }

  const roomCharges = input.roomCharges ?? (Number(existing.roomCharges) || 0);
  const extensionCharges = input.extensionCharges ?? (Number(existing.extensionCharges) || 0);
  const miscCharges = input.miscCharges ?? (Number(existing.miscCharges) || 0);
  const discountAmount = input.discountAmount ?? (Number(existing.discountAmount) || 0);
  const gstRate = input.gstRate ?? (Number(existing.gstRate) || 0);
  const paidAmount = input.paidAmount ?? (Number(existing.paidAmount) || 0);

  const paymentCategory = normalizePaymentCategory(
    input.paymentCategory ?? existing.paymentCategory,
  );
  const effectiveGstApplicable = resolveEffectiveGstFlag(
    paymentCategory,
    input.gstApplicable ?? existing.gstApplicable,
  );
  const trimmedReason = effectiveGstApplicable
    ? ""
    : (input.taxExemptionReason ?? existing.taxExemptionReason ?? "").trim();
  const effectiveGstRate = effectiveGstApplicable ? gstRate : 0;
  const documentType = effectiveGstApplicable ? "tax_invoice" : "bill_of_supply";
  const subtotal = round2(Math.max(0, roomCharges + extensionCharges + miscCharges - discountAmount));
  const computedGst = effectiveGstApplicable
    ? input.gstAmount !== undefined
      ? round2(input.gstAmount)
      : round2(((roomCharges + extensionCharges) * effectiveGstRate) / 100)
    : 0;
  const cgst = round2(computedGst / 2);
  const sgst = round2(computedGst - cgst);
  const totalAmount = round2(subtotal + computedGst);
  const balanceDue = round2(Math.max(0, totalAmount - paidAmount));
  const nextStatus = input.status ?? existing.status;

  const updated = await updateInvoiceRecord(invoiceId, {
    status: nextStatus,
    invoiceDate: input.invoiceDate ?? existing.invoiceDate,
    guestName: input.guestName ?? existing.guestName,
    guestPhone: input.guestPhone ?? existing.guestPhone,
    guestEmail: input.guestEmail ?? existing.guestEmail,
    guestAddress: input.guestAddress ?? existing.guestAddress,
    guestGstin: input.guestGstin ?? existing.guestGstin,
    guestIdProof: input.guestIdProof ?? existing.guestIdProof,
    paymentCategory,
    gstApplicable: effectiveGstApplicable,
    taxExemptionReason: trimmedReason,
    documentType,
    paymentMethod: input.paymentMethod ?? existing.paymentMethod,
    roomCharges: round2(roomCharges).toFixed(2),
    extensionCharges: round2(extensionCharges).toFixed(2),
    miscCharges: round2(miscCharges).toFixed(2),
    discountAmount: round2(discountAmount).toFixed(2),
    subtotal: subtotal.toFixed(2),
    gstRate: round2(effectiveGstRate).toFixed(2),
    cgstAmount: cgst.toFixed(2),
    sgstAmount: sgst.toFixed(2),
    gstAmount: computedGst.toFixed(2),
    totalAmount: totalAmount.toFixed(2),
    paidAmount: round2(paidAmount).toFixed(2),
    balanceDue: balanceDue.toFixed(2),
    lineItems: input.lineItems ?? existing.lineItems,
    notes: input.notes ?? existing.notes,
    footerText: input.footerText ?? existing.footerText,
    termsAndConditions: input.termsAndConditions ?? existing.termsAndConditions,
    issuedAt: nextStatus === "issued" ? new Date() : existing.issuedAt,
    issuedBy: nextStatus === "issued" ? userId : existing.issuedBy,
  });

  if (!updated) {
    throw new AppError(500, "INVOICE_UPDATE_FAILED", "Could not update invoice.");
  }

  await writeAuditLog({
    userId,
    hotelId: existing.hotelId,
    action: nextStatus === "issued" ? "invoice.issued" : "invoice.updated",
    entityType: "invoice",
    entityId: updated.id,
    metadata: {
      invoiceNumber: updated.invoiceNumber,
      status: updated.status,
      totalAmount,
    },
  });

  return toInvoiceDto(updated);
}

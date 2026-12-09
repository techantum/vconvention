import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { hotels, miscellaneousCharges } from "@/lib/db/domain-schema";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import {
  allowedMiscChargeHotels,
  assertCanManageMiscCharges,
  requireMiscChargesAccess,
} from "@/server/services/misc-charges-service";
import { requireRoutePermission } from "@/server/services/route-permission";

const lineItemSchema = z.object({
  chargeCategory: z.string().trim().min(1, "Charge category is required.").max(80),
  description: z.string().trim().min(1, "Description is required.").max(400),
  quantity: z.number().int().min(1).max(1000).default(1),
  unitRate: z.number().int().min(0).max(10_000_000).default(0),
  gstRate: z.number().int().min(0).max(100).default(18),
  amount: z.number().int().min(0).max(100_000_000).optional(),
  folioStatus: z.enum(["Draft", "Unpaid", "Posted to Folio", "Voided"]).default("Unpaid"),
  inspectionItemId: z.uuid().nullable().optional(),
});

const createChargeSchema = z.object({
  hotelId: z.uuid("Select a hotel."),
  roomId: z.uuid().nullable().optional(),
  roomNumber: z.string().trim().min(1, "Room number is required.").max(32),
  bookingRef: z.string().trim().max(80).nullable().optional(),
  guestName: z.string().trim().max(120).nullable().optional(),
  items: z.array(lineItemSchema).min(1, "Add at least one charge item."),
});

function computeAmount(item: z.infer<typeof lineItemSchema>): number {
  if (item.amount !== undefined && item.amount >= 0) {
    return item.amount;
  }
  const base = item.quantity * item.unitRate;
  return Math.round(base + (base * item.gstRate) / 100);
}

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const access = await requireMiscChargesAccess(session.user.id);
    const allowedHotels = allowedMiscChargeHotels(access);
    if (allowedHotels !== "all" && allowedHotels.length === 0) {
      return apiSuccess({ charges: [] });
    }

    const url = new URL(request.url);
    const hotelIdParam = url.searchParams.get("hotelId");
    const categoryParam = url.searchParams.get("category");
    const statusParam = url.searchParams.get("status");
    const requestedHotelId =
      hotelIdParam && hotelIdParam !== "all" ? z.uuid().parse(hotelIdParam) : null;

    const { allowedHotelIds } = await requireRoutePermission(
      request.headers,
      ["room_operations_audits.view", "misc_charges.view"],
      requestedHotelId,
    );

    const conditions = [];
    if (allowedHotels !== "all") {
      conditions.push(inArray(miscellaneousCharges.hotelId, allowedHotels));
    }
    if (requestedHotelId) {
      conditions.push(eq(miscellaneousCharges.hotelId, requestedHotelId));
    } else if (allowedHotelIds !== "all") {
      conditions.push(inArray(miscellaneousCharges.hotelId, allowedHotelIds));
    }
    if (categoryParam && categoryParam !== "all") {
      conditions.push(eq(miscellaneousCharges.chargeCategory, categoryParam));
    }
    if (statusParam && statusParam !== "all") {
      conditions.push(eq(miscellaneousCharges.folioStatus, statusParam));
    }

    const rows = await db
      .select({
        id: miscellaneousCharges.id,
        chargeCode: miscellaneousCharges.chargeCode,
        hotelId: miscellaneousCharges.hotelId,
        hotelName: hotels.name,
        hotelCode: hotels.code,
        roomId: miscellaneousCharges.roomId,
        roomNumber: miscellaneousCharges.roomNumber,
        bookingRef: miscellaneousCharges.bookingRef,
        guestName: miscellaneousCharges.guestName,
        inspectionItemId: miscellaneousCharges.inspectionItemId,
        chargeCategory: miscellaneousCharges.chargeCategory,
        description: miscellaneousCharges.description,
        quantity: miscellaneousCharges.quantity,
        unitRate: miscellaneousCharges.unitRate,
        gstRate: miscellaneousCharges.gstRate,
        amount: miscellaneousCharges.amount,
        folioStatus: miscellaneousCharges.folioStatus,
        createdBy: miscellaneousCharges.createdBy,
        createdAt: miscellaneousCharges.createdAt,
        updatedAt: miscellaneousCharges.updatedAt,
      })
      .from(miscellaneousCharges)
      .innerJoin(hotels, eq(miscellaneousCharges.hotelId, hotels.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(miscellaneousCharges.createdAt));

    return apiSuccess({
      charges: rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = createChargeSchema.parse(await request.json());
    const { session } = await requireRoutePermission(
      request.headers,
      ["room_operations_audits.create", "misc_charges.create"],
      body.hotelId,
    );
    const access = await requireMiscChargesAccess(session.user.id);
    assertCanManageMiscCharges(access, body.hotelId);

    const created = await db.transaction(async (tx) => {
      const insertedRows = [];
      for (let i = 0; i < body.items.length; i += 1) {
        const item = body.items[i];
        const codeNum = Math.floor(100 + Math.random() * 900);
        const chargeCode = `CHG-${codeNum}${i > 0 ? `-${i + 1}` : ""}`;
        const [inserted] = await tx
          .insert(miscellaneousCharges)
          .values({
            chargeCode,
            hotelId: body.hotelId,
            roomId: body.roomId ?? null,
            roomNumber: body.roomNumber,
            bookingRef: body.bookingRef ?? null,
            guestName: body.guestName ?? null,
            inspectionItemId: item.inspectionItemId ?? null,
            chargeCategory: item.chargeCategory,
            description: item.description,
            quantity: item.quantity,
            unitRate: item.unitRate,
            gstRate: item.gstRate,
            amount: computeAmount(item),
            folioStatus: item.folioStatus,
            createdBy: session.user.name || session.user.id,
          })
          .returning();
        insertedRows.push(inserted);
      }
      return insertedRows;
    });

    return apiSuccess({ charges: created }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}

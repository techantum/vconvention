import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { hotels, miscellaneousCharges } from "@/lib/db/domain-schema";
import { apiSuccess, AppError, toErrorResponse } from "@/lib/utils/api";
import { requireRoutePermission } from "@/server/services/route-permission";
import {
  allowedMiscChargeHotels,
  assertCanManageMiscCharges,
  requireMiscChargesAccess,
} from "@/server/services/misc-charges-service";

const patchChargeSchema = z
  .object({
    hotelId: z.uuid().optional(),
    roomId: z.uuid().nullable().optional(),
    roomNumber: z.string().trim().min(1).max(32).optional(),
    bookingRef: z.string().trim().max(80).nullable().optional(),
    guestName: z.string().trim().max(120).nullable().optional(),
    chargeCategory: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().min(1).max(400).optional(),
    quantity: z.number().int().min(1).max(1000).optional(),
    unitRate: z.number().int().min(0).max(10_000_000).optional(),
    gstRate: z.number().int().min(0).max(100).optional(),
    amount: z.number().int().min(0).max(100_000_000).optional(),
    folioStatus: z.enum(["Draft", "Unpaid", "Posted to Folio", "Voided"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided.");

export async function GET(
  request: Request,
  context: { params: Promise<{ chargeId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const access = await requireMiscChargesAccess(session.user.id);
    const allowedHotels = allowedMiscChargeHotels(access);
    const { chargeId } = await context.params;
    const validId = z.uuid().parse(chargeId);

    const [row] = await db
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
      .where(eq(miscellaneousCharges.id, validId))
      .limit(1);

    if (!row) {
      throw new AppError(404, "CHARGE_NOT_FOUND", "Miscellaneous charge not found.");
    }
    if (allowedHotels !== "all" && !allowedHotels.includes(row.hotelId)) {
      throw new AppError(403, "FORBIDDEN", "You do not have access to this charge.");
    }

    await requireRoutePermission(
      request.headers,
      ["room_operations_audits.view", "misc_charges.view"],
      row.hotelId,
    );

    return apiSuccess({
      charge: {
        ...row,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ chargeId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const access = await requireMiscChargesAccess(session.user.id);
    const { chargeId } = await context.params;
    const validId = z.uuid().parse(chargeId);
    const body = patchChargeSchema.parse(await request.json());

    const [existing] = await db
      .select()
      .from(miscellaneousCharges)
      .where(eq(miscellaneousCharges.id, validId))
      .limit(1);

    if (!existing) {
      throw new AppError(404, "CHARGE_NOT_FOUND", "Miscellaneous charge not found.");
    }

    assertCanManageMiscCharges(access, existing.hotelId);
    if (body.hotelId !== undefined && body.hotelId !== existing.hotelId) {
      assertCanManageMiscCharges(access, body.hotelId);
    }

    await requireRoutePermission(
      request.headers,
      ["room_operations_audits.update", "misc_charges.update"],
      body.hotelId ?? existing.hotelId,
    );

    if (existing.folioStatus === "Voided") {
      throw new AppError(400, "CHARGE_VOIDED", "Voided charges cannot be modified.");
    }

    const editsNonStatusFields =
      body.hotelId !== undefined ||
      body.roomId !== undefined ||
      body.roomNumber !== undefined ||
      body.bookingRef !== undefined ||
      body.guestName !== undefined ||
      body.chargeCategory !== undefined ||
      body.description !== undefined ||
      body.quantity !== undefined ||
      body.unitRate !== undefined ||
      body.gstRate !== undefined ||
      body.amount !== undefined;

    if (existing.folioStatus !== "Draft" && editsNonStatusFields) {
      throw new AppError(400, "CHARGE_NOT_DRAFT", "Only draft charges can be modified.");
    }

    const nextQuantity = body.quantity ?? existing.quantity;
    const nextUnitRate = body.unitRate ?? existing.unitRate;
    const nextGstRate = body.gstRate ?? existing.gstRate;
    const shouldRecalculateAmount =
      body.amount === undefined &&
      (body.quantity !== undefined || body.unitRate !== undefined || body.gstRate !== undefined);
    const computedAmount = shouldRecalculateAmount
      ? Math.round(nextQuantity * nextUnitRate + (nextQuantity * nextUnitRate * nextGstRate) / 100)
      : body.amount;

    const [updated] = await db
      .update(miscellaneousCharges)
      .set({
        ...(body.hotelId !== undefined ? { hotelId: body.hotelId } : {}),
        ...(body.roomId !== undefined ? { roomId: body.roomId } : {}),
        ...(body.roomNumber !== undefined ? { roomNumber: body.roomNumber } : {}),
        ...(body.bookingRef !== undefined ? { bookingRef: body.bookingRef } : {}),
        ...(body.guestName !== undefined ? { guestName: body.guestName } : {}),
        ...(body.chargeCategory !== undefined ? { chargeCategory: body.chargeCategory } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.quantity !== undefined ? { quantity: body.quantity } : {}),
        ...(body.unitRate !== undefined ? { unitRate: body.unitRate } : {}),
        ...(body.gstRate !== undefined ? { gstRate: body.gstRate } : {}),
        ...(computedAmount !== undefined ? { amount: computedAmount } : {}),
        ...(body.folioStatus !== undefined ? { folioStatus: body.folioStatus } : {}),
        updatedAt: new Date(),
      })
      .where(eq(miscellaneousCharges.id, validId))
      .returning();

    if (!updated) {
      throw new AppError(404, "CHARGE_NOT_FOUND", "Miscellaneous charge not found.");
    }

    return apiSuccess({
      charge: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

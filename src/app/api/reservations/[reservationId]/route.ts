import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { reservationIdParamSchema, updateReservationSchema } from "@/lib/validations/reservations";
import {
  cancelReservation,
  getReservationDetailForEdit,
  updateReservation,
} from "@/server/services/reservation-service";

function parseReservationId(raw: string): string {
  const parsed = reservationIdParamSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(400, "INVALID_RESERVATION_ID", "Invalid reservation identifier.");
  }
  return parsed.data;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ reservationId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { reservationId } = await context.params;
    const validId = parseReservationId(reservationId);
    const detail = await getReservationDetailForEdit(session.user.id, validId);
    return apiSuccess(detail);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ reservationId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { reservationId } = await context.params;
    const validId = parseReservationId(reservationId);
    const body = await parseJsonBody(request);
    const parsed = updateReservationSchema.parse(body);
    const updated = await updateReservation(session.user.id, validId, parsed);
    return apiSuccess(updated);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ reservationId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { reservationId } = await context.params;
    const validId = parseReservationId(reservationId);
    const cancelled = await cancelReservation(session.user.id, validId);
    return apiSuccess(cancelled);
  } catch (error) {
    return toErrorResponse(error);
  }
}

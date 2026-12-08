import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import {
  guestIdParamSchema,
  toggleGuestStatusSchema,
  upsertGuestSchema,
} from "@/lib/validations/guests";
import {
  getGuestDetailForEdit,
  toggleGuestAccountStatus,
  updateGuestProfile,
} from "@/server/services/guest-service";

function parseGuestId(raw: string): string {
  const parsed = guestIdParamSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(400, "INVALID_GUEST_ID", "Invalid guest identifier.");
  }
  return parsed.data;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ guestId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { guestId } = await context.params;
    const validId = parseGuestId(guestId);
    const data = await getGuestDetailForEdit(session.user.id, validId);
    return apiSuccess(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ guestId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { guestId } = await context.params;
    const validId = parseGuestId(guestId);
    const body = await parseJsonBody(request);
    const parsed = upsertGuestSchema.parse(body);
    const data = await updateGuestProfile(session.user.id, validId, parsed);
    return apiSuccess(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ guestId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { guestId } = await context.params;
    const validId = parseGuestId(guestId);
    const body = await parseJsonBody(request);
    const parsed = toggleGuestStatusSchema.parse(body);
    const data = await toggleGuestAccountStatus(session.user.id, validId, parsed.status);
    return apiSuccess(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}

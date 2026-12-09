import { requireSession } from "@/lib/auth/session";
import { parseIsoDate } from "@/lib/rooms/rules";
import { apiSuccess, AppError, toErrorResponse } from "@/lib/utils/api";
import {
  computePeakOtaHoldsForRange,
  getLiveOtaHoldsForHotel,
} from "@/server/services/ota-live-holds";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  try {
    await requireSession(request.headers);
    const url = new URL(request.url);
    const hotelId = url.searchParams.get("hotelId")?.trim() ?? "";
    if (!hotelId || !UUID_RE.test(hotelId)) {
      throw new AppError(400, "INVALID_HOTEL_ID", "A valid hotelId is required.");
    }

    const categoryId = url.searchParams.get("categoryId")?.trim() || null;
    const checkInDate = url.searchParams.get("checkInDate")?.trim() || null;
    const checkOutDate = url.searchParams.get("checkOutDate")?.trim() || null;

    const { holds, version, checkedAt } = await getLiveOtaHoldsForHotel(hotelId);

    const hasValidRange =
      Boolean(categoryId) &&
      Boolean(checkInDate && parseIsoDate(checkInDate) !== null) &&
      Boolean(checkOutDate && parseIsoDate(checkOutDate) !== null) &&
      checkOutDate! > checkInDate!;

    const selection = hasValidRange
      ? computePeakOtaHoldsForRange(holds, categoryId!, checkInDate!, checkOutDate!)
      : { overlapping: [], peakNightlyHolds: 0 };

    return apiSuccess({
      hotelId,
      version,
      checkedAt,
      totalUnassignedHolds: holds.length,
      holds,
      selectionHolds: selection.overlapping,
      peakNightlyHoldsForSelection: selection.peakNightlyHolds,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

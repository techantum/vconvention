import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import {
  createStayExtensionSchema,
  listStayExtensionsQuerySchema,
} from "@/lib/validations/stay-extensions";
import {
  createStayExtensionRequest,
  listStayExtensionsWorkspace,
  previewExtensionAvailabilityAndCharges,
} from "@/server/services/stay-extension-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const { searchParams } = new URL(request.url);

    if (searchParams.get("preview") === "true") {
      const parsedPreview = z
        .object({
          bookingKind: z.enum(["walk_in", "allocation"]),
          bookingId: z.string().uuid("Select a valid booking."),
          requestedCheckoutDate: z.string().trim().min(1),
          requestedCheckoutTime: z.string().trim().default("11:00"),
          extensionId: z.string().uuid().optional(),
        })
        .parse({
          bookingKind: searchParams.get("bookingKind"),
          bookingId: searchParams.get("bookingId"),
          requestedCheckoutDate: searchParams.get("requestedCheckoutDate"),
          requestedCheckoutTime: searchParams.get("requestedCheckoutTime") ?? "11:00",
          extensionId: searchParams.get("extensionId") || undefined,
        });

      const preview = await previewExtensionAvailabilityAndCharges(session.user.id, parsedPreview);
      return apiSuccess(preview);
    }

    const query = listStayExtensionsQuerySchema.parse({
      hotelId: searchParams.get("hotelId") ?? "all",
      categoryId: searchParams.get("categoryId") ?? "all",
      status: searchParams.get("status") ?? "all",
      activeOnly: searchParams.get("activeOnly") === "true",
      fromDate: searchParams.get("fromDate") ?? "",
      toDate: searchParams.get("toDate") ?? "",
      q: searchParams.get("q") ?? "",
    });
    const result = await listStayExtensionsWorkspace(session.user.id, query);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await parseJsonBody(request);
    const parsed = createStayExtensionSchema.parse(body);
    const result = await createStayExtensionRequest(session.user.id, parsed);
    return apiSuccess(result, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}

import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { acceptInvitationSchema } from "@/lib/validations/management";
import { acceptUserInvitation } from "@/server/services/management-service";

export async function POST(request: Request) {
  try {
    const body = acceptInvitationSchema.parse(await parseJsonBody(request));
    return apiSuccess(await acceptUserInvitation(body));
  } catch (error) {
    return toErrorResponse(error);
  }
}

import { auth } from "@/lib/auth/auth";
import { toNextJsHandler } from "better-auth/next-js";
import { verifyRecaptchaToken } from "@/lib/security/recaptcha";

const handlers = toNextJsHandler(auth);

export const GET = handlers.GET;
export const PATCH = handlers.PATCH;
export const PUT = handlers.PUT;
export const DELETE = handlers.DELETE;

export async function POST(request: Request) {
  const url = new URL(request.url);

  if (url.pathname === "/api/auth/sign-in/email") {
    const body = await request.clone().json().catch(() => null);
    const verification = await verifyRecaptchaToken(
      body && typeof body === "object" ? (body as Record<string, unknown>).captchaToken : null,
    );

    if (!verification.ok) {
      return Response.json(
        {
          ok: false,
          error: {
            code: "RECAPTCHA_FAILED",
            message: verification.reason ?? "Login verification failed.",
          },
        },
        { status: 403 },
      );
    }
  }

  return handlers.POST(request);
}

import { getServerEnv } from "@/config/env";

type RecaptchaVerifyResponse = {
  success: boolean;
  score?: number;
  action?: string;
  "error-codes"?: string[];
};

export type RecaptchaVerification = {
  ok: boolean;
  reason?: string;
};

export async function verifyRecaptchaToken(
  token: unknown,
  expectedAction = "login",
): Promise<RecaptchaVerification> {
  if (typeof token !== "string" || token.trim() === "") {
    return { ok: false, reason: "Missing reCAPTCHA token." };
  }

  const env = getServerEnv();
  const secretKey = env.RECAPTCHA_SECRET_KEY?.trim();

  if (!secretKey) {
    if (env.NODE_ENV !== "production") {
      return { ok: true };
    }
    return { ok: false, reason: "Login verification is not configured." };
  }

  let response: Response;
  try {
    response = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        secret: secretKey,
        response: token,
      }),
    });
  } catch {
    return { ok: false, reason: "Unable to verify reCAPTCHA." };
  }

  if (!response.ok) {
    return { ok: false, reason: "Unable to verify reCAPTCHA." };
  }

  let result: RecaptchaVerifyResponse;
  try {
    result = (await response.json()) as RecaptchaVerifyResponse;
  } catch {
    return { ok: false, reason: "Unable to verify reCAPTCHA." };
  }
  if (!result.success) {
    return { ok: false, reason: "reCAPTCHA verification failed." };
  }

  if (result.action !== expectedAction) {
    return { ok: false, reason: "Invalid reCAPTCHA action." };
  }

  if (typeof result.score !== "number" || result.score < env.RECAPTCHA_MIN_SCORE) {
    return { ok: false, reason: "Login risk check failed." };
  }

  return { ok: true };
}

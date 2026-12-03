import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { sanitizeErrorMessage } from "@/lib/utils/redact";
import type { ApiFailure, ApiSuccess } from "@/types/api";

export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function apiSuccess<T>(data: T, status = 200) {
  const body: ApiSuccess<T> = { ok: true, data };
  return NextResponse.json(body, { status });
}

export function apiFailure(status: number, code: string, message: string, details?: unknown) {
  const body: ApiFailure = {
    ok: false,
    error: details === undefined ? { code, message } : { code, message, details },
  };
  return NextResponse.json(body, { status });
}

export function toErrorResponse(error: unknown) {
  unstable_rethrow(error);

  if (error instanceof AppError) {
    return apiFailure(error.status, error.code, error.message);
  }

  if (error instanceof ZodError) {
    return apiFailure(
      400,
      "VALIDATION_ERROR",
      "Invalid request.",
      error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }

  console.error(`Unhandled API error: ${sanitizeErrorMessage(error)}`);
  return apiFailure(500, "INTERNAL_ERROR", "Something went wrong.");
}

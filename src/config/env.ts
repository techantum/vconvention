import "dotenv/config";
import { z } from "zod";

const emptyToUndefined = (value: unknown) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
};

const serverSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  NEXT_PUBLIC_APP_NAME: z.string().min(1),
  NEXT_PUBLIC_RECAPTCHA_SITE_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  RECAPTCHA_SECRET_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  RECAPTCHA_MIN_SCORE: z.preprocess(
    (value) => {
      if (typeof value !== "string" || value.trim() === "") return undefined;
      return Number(value);
    },
    z.number().min(0).max(1).optional().default(0.5),
  ),
  BOOTSTRAP_ADMIN_EMAIL: z.preprocess(emptyToUndefined, z.email().optional()),
  BOOTSTRAP_ADMIN_PASSWORD: z.preprocess(emptyToUndefined, z.string().min(12).max(128).optional()),
  CHANNEX_API_BASE_URL: z.preprocess(
    emptyToUndefined,
    z.url().optional().default("https://staging.channex.io/api/v1"),
  ),
  CHANNEX_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  CHANNEX_WEBHOOK_SECRET: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  OTA_CREDENTIALS_ENCRYPTION_KEY: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
  OTA_AUTO_SYNC_SECRET: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
});

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | undefined;
let cachedDatabaseUrl: string | undefined;

export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("Server environment cannot be read in the browser.");
  }

  // Next.js can reload .env without restarting the process; refresh when DATABASE_URL changes.
  if (cached && process.env.DATABASE_URL === cachedDatabaseUrl) return cached;

  const parsed = serverSchema.safeParse(process.env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".") || "environment").join(", ");
    throw new Error(`Invalid server environment: ${fields}`);
  }

  cached = parsed.data;
  cachedDatabaseUrl = parsed.data.DATABASE_URL;
  return cached;
}

export function getPublicAppName(): string {
  return process.env.NEXT_PUBLIC_APP_NAME?.trim() || "VCONVENTION";
}

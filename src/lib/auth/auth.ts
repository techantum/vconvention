import { eq } from "drizzle-orm";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getServerEnv } from "@/config/env";
import { account, session, user, verification } from "@/lib/db/auth-schema";
import { db } from "@/lib/db/client";
import { sanitizeErrorMessage } from "@/lib/utils/redact";
import { writeAuditLog } from "@/server/services/audit-service";

const env = getServerEnv();

export const auth = betterAuth({
  appName: env.NEXT_PUBLIC_APP_NAME,
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.BETTER_AUTH_URL],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification },
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  user: {
    additionalFields: {
      status: {
        type: "string",
        required: false,
        defaultValue: "active",
        input: false,
      },
      phone: {
        type: "string",
        required: false,
        input: false,
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 8,
    updateAge: 60 * 60,
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },
  advanced: {
    useSecureCookies: env.NODE_ENV === "production",
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: env.NODE_ENV === "production",
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
  },
  databaseHooks: {
    session: {
      create: {
        before: async (sessionData) => {
          const [row] = await db
            .select({ status: user.status })
            .from(user)
            .where(eq(user.id, sessionData.userId))
            .limit(1);

          if (!row || row.status !== "active") return false;
        },
        after: async (sessionData) => {
          try {
            await writeAuditLog({
              userId: sessionData.userId,
              action: "auth.session_created",
              entityType: "session",
              entityId: sessionData.id,
              createdAt: sessionData.createdAt,
            });
          } catch (error) {
            console.error(`Audit log failed: ${sanitizeErrorMessage(error)}`);
          }
        },
      },
      delete: {
        after: async (sessionData) => {
          try {
            await writeAuditLog({
              userId: sessionData.userId,
              action: "auth.session_ended",
              entityType: "session",
              entityId: sessionData.id,
            });
          } catch (error) {
            console.error(`Audit log failed: ${sanitizeErrorMessage(error)}`);
          }
        },
      },
    },
  },
  plugins: [nextCookies()],
});

export type AppSession = typeof auth.$Infer.Session;

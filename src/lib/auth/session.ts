import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { session as sessionTable } from "@/lib/db/auth-schema";
import { db } from "@/lib/db/client";
import { AppError } from "@/lib/utils/api";

async function revokeSessions(userId: string) {
  await db.delete(sessionTable).where(eq(sessionTable.userId, userId));
}

export async function requireSession(requestHeaders: Headers) {
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }

  if (session.user.status !== "active") {
    await revokeSessions(session.user.id);
    throw new AppError(403, "ACCOUNT_INACTIVE", "This account cannot sign in.");
  }

  return session;
}

export async function requirePageSession() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.status !== "active") {
    if (session && session.user.status !== "active") {
      await revokeSessions(session.user.id);
    }
    redirect("/login");
  }

  return session;
}

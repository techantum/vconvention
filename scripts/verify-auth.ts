import { eq } from "drizzle-orm";
import { getServerEnv } from "../src/config/env";
import { closePool, db } from "../src/lib/db/client";
import { user } from "../src/lib/db/auth-schema";
import { auditLogs, hotels, roles, userHotelRoles } from "../src/lib/db/domain-schema";
import { auth } from "../src/lib/auth/auth";
import { sanitizeErrorMessage } from "../src/lib/utils/redact";

const baseUrl = process.env.VERIFY_BASE_URL ?? "http://localhost:3000";
const tempHotelCode = "VCH-TEMP";
const tempEmail = "scoped-check@vconvention.local";

type CookieJar = string[];

function cookieHeader(jar: CookieJar) {
  return jar.map((cookie) => cookie.split(";")[0]).join("; ");
}

function storeCookies(jar: CookieJar, response: Response) {
  const cookies = response.headers.getSetCookie?.() ?? [];
  for (const cookie of cookies) {
    const name = cookie.split("=")[0];
    const next = jar.filter((item) => !item.startsWith(`${name}=`));
    next.push(cookie);
    jar.splice(0, jar.length, ...next);
  }
}

async function request(path: string, jar: CookieJar, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("origin", baseUrl);
  const cookies = cookieHeader(jar);
  if (cookies) headers.set("cookie", cookies);
  const response = await fetch(`${baseUrl}${path}`, { ...init, headers });
  storeCookies(jar, response);
  return response;
}

async function expectStatus(response: Response, status: number, label: string) {
  if (response.status !== status) {
    const body = await response.text();
    throw new Error(`${label} expected ${status} but received ${response.status}: ${body.slice(0, 300)}`);
  }
}

async function signIn(jar: CookieJar, email: string, password: string) {
  return request("/api/auth/sign-in/email", jar, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

async function createScopedUser(password: string) {
  const context = await auth.$context;
  const passwordHash = await context.password.hash(password);
  const created = await context.internalAdapter.createUser(
    {
      email: tempEmail,
      name: "Scoped Check",
      emailVerified: true,
      status: "active",
    },
    { method: "admin" },
  );
  await context.internalAdapter.linkAccount({
    userId: created.id,
    accountId: created.id,
    providerId: "credential",
    password: passwordHash,
  });

  const [hotel] = await db.select().from(hotels).where(eq(hotels.code, "VCH-DEMO")).limit(1);
  const [role] = await db.select().from(roles).where(eq(roles.key, "booking_manager")).limit(1);
  if (!hotel || !role) throw new Error("Sample hotel or booking manager role is missing.");

  await db.insert(hotels).values({
    name: "Temporary Hotel",
    code: tempHotelCode,
    email: "temp-hotel@vconvention.local",
    phone: "+91-0000000001",
    address: "Temporary address",
    status: "active",
  });
  await db.insert(userHotelRoles).values({
    userId: created.id,
    hotelId: hotel.id,
    roleId: role.id,
  });

  return created.id;
}

async function removeScopedUser() {
  const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.email, tempEmail)).limit(1);
  if (existing) {
    await db.delete(auditLogs).where(eq(auditLogs.userId, existing.id));
    await db.delete(user).where(eq(user.id, existing.id));
  }
  await db.delete(hotels).where(eq(hotels.code, tempHotelCode));
}

async function main() {
  const env = getServerEnv();
  if (!env.BOOTSTRAP_ADMIN_EMAIL || !env.BOOTSTRAP_ADMIN_PASSWORD) {
    throw new Error("Bootstrap administrator credentials are missing from the environment.");
  }

  const anonymous = await request("/api/health", []);
  await expectStatus(anonymous, 200, "health");
  const health = (await anonymous.json()) as { data?: { database?: string } };
  if (health.data?.database !== "up") throw new Error("Health check did not report the database as up.");

  const unauthenticated = await request("/api/me", []);
  await expectStatus(unauthenticated, 401, "unauthenticated profile");
  const unauthenticatedHotels = await request("/api/hotels", []);
  await expectStatus(unauthenticatedHotels, 401, "unauthenticated hotels");

  const invalid = await signIn([], "missing@vconvention.local", "not-a-real-password");
  if (invalid.status < 400) throw new Error("Invalid credentials were accepted.");

  const adminJar: CookieJar = [];
  const adminLogin = await signIn(adminJar, env.BOOTSTRAP_ADMIN_EMAIL, env.BOOTSTRAP_ADMIN_PASSWORD);
  await expectStatus(adminLogin, 200, "admin login");

  const profile = await request("/api/me", adminJar);
  await expectStatus(profile, 200, "admin profile");
  const profileBody = (await profile.json()) as { data?: { roles?: Array<{ key: string }> } };
  if (!profileBody.data?.roles?.some((role) => role.key === "super_admin")) {
    throw new Error("Admin profile is missing the Super Admin role.");
  }

  const hotelsResponse = await request("/api/hotels", adminJar);
  await expectStatus(hotelsResponse, 200, "admin hotels");
  const hotelsBody = (await hotelsResponse.json()) as { data?: { hotels?: Array<{ code: string }> } };
  if (!hotelsBody.data?.hotels?.some((hotel) => hotel.code === "VCH-DEMO")) {
    throw new Error("Admin cannot see the sample hotel.");
  }

  const invalidFilter = await request("/api/hotels?status=archived", adminJar);
  await expectStatus(invalidFilter, 400, "invalid hotel filter");

  const scopedPassword = `Scoped-${crypto.randomUUID()}`;
  await removeScopedUser();
  await createScopedUser(scopedPassword);
  const scopedJar: CookieJar = [];
  const scopedLogin = await signIn(scopedJar, tempEmail, scopedPassword);
  await expectStatus(scopedLogin, 200, "scoped login");
  const scopedHotels = await request("/api/hotels", scopedJar);
  await expectStatus(scopedHotels, 200, "scoped hotels");
  const scopedBody = (await scopedHotels.json()) as { data?: { hotels?: Array<{ code: string }> } };
  const codes = scopedBody.data?.hotels?.map((hotel) => hotel.code) ?? [];
  if (!codes.includes("VCH-DEMO") || codes.includes(tempHotelCode)) {
    throw new Error(`Hotel scope check failed: ${codes.join(", ")}`);
  }

  const signedOut = await request("/api/auth/sign-out", adminJar, { method: "POST" });
  await expectStatus(signedOut, 200, "admin logout");
  const afterLogout = await request("/api/me", adminJar);
  await expectStatus(afterLogout, 401, "profile after logout");

  console.log("HTTP authentication and authorization checks passed.");
}

main()
  .catch((error: unknown) => {
    console.error(sanitizeErrorMessage(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await removeScopedUser();
    } catch (error) {
      console.error(sanitizeErrorMessage(error));
      process.exitCode = 1;
    }
    await closePool();
  });

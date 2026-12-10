import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIES = ["better-auth.session_token", "__Secure-better-auth.session_token"];

function hasSessionCookie(request: NextRequest) {
  return SESSION_COOKIES.some((name) => Boolean(request.cookies.get(name)?.value));
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const protectedPage =
    pathname === "/dashboard" ||
    pathname.startsWith("/dashboard/") ||
    pathname === "/role-management" ||
    pathname.startsWith("/role-management/");
  const protectedApi = pathname === "/api/me" || pathname === "/api/hotels" || pathname.startsWith("/api/hotels/");

  if ((protectedPage || protectedApi) && !hasSessionCookie(request)) {
    if (protectedApi) {
      return NextResponse.json(
        { ok: false, error: { code: "UNAUTHORIZED", message: "Authentication required." } },
        { status: 401 },
      );
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard",
    "/dashboard/:path*",
    "/role-management",
    "/role-management/:path*",
    "/api/me",
    "/api/hotels",
    "/api/hotels/:path*",
  ],
};

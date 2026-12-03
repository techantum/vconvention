import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { requireSession } from "@/lib/auth/session";
import { AppError } from "@/lib/utils/api";
import { requireGlobalManagementPermission } from "@/server/services/management-service";
import { getBrandingForTheme } from "@/server/services/branding-service";

const pageRoot = path.join(process.cwd(), "src/stitch-pages");

function injectBranding(html: string, branding: Awaited<ReturnType<typeof getBrandingForTheme>>) {
  const css = brandingThemeCss(branding);
  const fontLink = `<link rel="stylesheet" href="${googleFontsHref(branding.fontFamily)}">`;
  const styleTag = `<style id="vconvention-branding">${css}</style>`;

  let next = html.includes("</head>")
    ? html.replace("</head>", `${fontLink}${styleTag}</head>`)
    : `${fontLink}${styleTag}${html}`;

  if (branding.logoUrl) {
    next = next.replace(
      /(<a href="\/dashboard"[^>]*>)([\s\S]*?)(<\/a>)/,
      (_match, open: string, _inner: string, close: string) =>
        `${open}<img src="${branding.logoUrl}" alt="${branding.companyName}" class="h-8 w-auto max-w-[160px] object-contain" /><span class="sr-only">${branding.companyName}</span>${close}`,
    );
  } else {
    next = next.replace(/>VCONVENTION</g, `>${branding.companyName}<`);
  }

  return next;
}

export async function GET(request: Request, context: { params: Promise<{ slug?: string[] }> }) {
  let session: Awaited<ReturnType<typeof requireSession>>;
  try {
    session = await requireSession(request.headers);
  } catch {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const { slug } = await context.params;
  if (slug && slug.length > 1) {
    return new NextResponse("Not found", { status: 404 });
  }

  const key = slug?.[0] ?? "super-admin-dashboard";
  if (!/^[a-z0-9-]+$/.test(key)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const requiredPermission =
    key === "all-users" || key === "add-edit-user"
      ? "users.view"
      : key === "roles-permissions" || key === "add-edit-role-and-permissions"
        ? "roles.view"
        : null;
  if (requiredPermission) {
    try {
      await requireGlobalManagementPermission(session.user.id, requiredPermission);
    } catch (error) {
      if (error instanceof AppError) {
        return new NextResponse(error.message, { status: error.status });
      }
      throw error;
    }
  }

  try {
    const html = await readFile(path.join(pageRoot, `${key}.html`), "utf8");
    let body = html;
    try {
      const branding = await getBrandingForTheme();
      body = injectBranding(html, branding);
    } catch {
      // Serve the page even if branding lookup fails.
    }

    return new NextResponse(body, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}

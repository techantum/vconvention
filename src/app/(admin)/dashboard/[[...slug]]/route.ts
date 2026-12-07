import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { requireSession } from "@/lib/auth/session";
import { getAllowedHrefSet } from "@/lib/navigation/rbac-navigation";
import { AppError } from "@/lib/utils/api";
import { loadAccessContext, toPublicAccess } from "@/server/services/access-service";
import { requireGlobalManagementPermission } from "@/server/services/management-service";
import { getBrandingForTheme } from "@/server/services/branding-service";

const pageRoot = path.join(process.cwd(), "src/stitch-pages");
const htmlCache = new Map<string, string>();
let baseNavCache: string | null = null;

const SIDEBAR_TOGGLE_SCRIPT = `<script data-vconvention-sidebar>
document.addEventListener('DOMContentLoaded', function () {
  var nav = document.querySelector('nav[aria-label="Main Navigation"]');
  if (!nav) return;

  function setGroupOpen(group, open) {
    var btn = group.querySelector('.nav-group-toggle');
    var items = group.querySelector('.nav-group-items');
    if (!btn || !items) return;
    group.setAttribute('data-open', open ? 'true' : 'false');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    items.classList.toggle('hidden', !open);
    var chev = btn.querySelector('[data-lucide="chevron-down"], [data-lucide="chevron-right"]');
    if (chev) {
      chev.setAttribute('data-lucide', open ? 'chevron-down' : 'chevron-right');
    }
  }

  nav.addEventListener('click', function (event) {
    var btn = event.target && event.target.closest ? event.target.closest('.nav-group-toggle') : null;
    if (!btn || !nav.contains(btn)) return;
    event.stopImmediatePropagation();
    var group = btn.closest('.nav-group');
    if (!group) return;
    var nextOpen = group.getAttribute('data-open') !== 'true';
    nav.querySelectorAll('.nav-group').forEach(function (other) {
      if (other !== group) setGroupOpen(other, false);
    });
    setGroupOpen(group, nextOpen);
    if (window.lucide) window.lucide.createIcons();
  }, true);
});
</script>`;

async function getBaseNav(): Promise<string | null> {
  if (process.env.NODE_ENV === "production" && baseNavCache) {
    return baseNavCache;
  }

  const dashboardHtml = await readFile(path.join(pageRoot, "super-admin-dashboard.html"), "utf8");
  const match = dashboardHtml.match(/<nav aria-label="Main Navigation"[\s\S]*?<\/nav>/);
  if (!match) return null;

  // Reset the default-open Dashboard group so we can activate whichever group matches the current route.
  const closed = match[0]
    .replace(
      '<div class="nav-group" data-open="true">',
      '<div class="nav-group" data-open="false">',
    )
    .replace(
      'aria-expanded="true">',
      'aria-expanded="false">',
    )
    .replace(
      'data-lucide="layout-dashboard" class="w-4 h-4 text-primary"',
      'data-lucide="layout-dashboard" class="w-4 h-4 text-on-surface-muted"',
    )
    .replace(
      'data-lucide="chevron-down"',
      'data-lucide="chevron-right"',
    )
    .replace(
      '<div class="nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs">',
      '<div class="nav-group-items hidden mt-gutter-xs pl-7 flex flex-col gap-gutter-xs">',
    )
    .replace(
      '<a href="/dashboard" class="flex items-center px-gutter-md py-gutter-sm rounded-control bg-primary-container text-primary transition-colors duration-state-change ease-state-change"><span data-design-text-token="supporting-sm" class="font-supporting text-supporting-sm font-medium whitespace-nowrap">',
      '<a href="/dashboard" class="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted transition-colors duration-state-change"><span data-design-text-token="supporting-sm" class="font-supporting text-supporting-sm">',
    );

  if (process.env.NODE_ENV === "production") {
    baseNavCache = closed;
  }
  return closed;
}

function buildNavForKey(baseNav: string, key: string): string {
  const targetHref = key === "super-admin-dashboard" ? "/dashboard" : `/dashboard/${key}`;

  if (targetHref === "/dashboard/branding") {
    return baseNav.replace(
      '<a href="/dashboard/branding" class="w-full flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted',
      '<a href="/dashboard/branding" class="w-full flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-control bg-primary-container text-primary',
    );
  }

  const hrefToken = `href="${targetHref}"`;
  const parts = baseNav.split(/(?=<div class="nav-group")/);

  return parts
    .map((part) => {
      if (!part.startsWith('<div class="nav-group"') || !part.includes(hrefToken)) {
        return part;
      }

      return part
        .replace('data-open="false"', 'data-open="true"')
        .replace('aria-expanded="false"', 'aria-expanded="true"')
        .replace('class="w-4 h-4 text-on-surface-muted"', 'class="w-4 h-4 text-primary"')
        .replace('data-lucide="chevron-right"', 'data-lucide="chevron-down"')
        .replace('class="nav-group-items hidden ', 'class="nav-group-items ')
        .replace(
          new RegExp(
            `<a href="${targetHref}" class="flex items-center px-gutter-md py-1\\.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted[^"]*"><span data-design-text-token="supporting-sm" class="font-supporting text-supporting-sm">`,
          ),
          `<a href="${targetHref}" class="flex items-center px-gutter-md py-gutter-sm rounded-control bg-primary-container text-primary transition-colors duration-state-change ease-state-change"><span data-design-text-token="supporting-sm" class="font-supporting text-supporting-sm font-medium whitespace-nowrap">`,
        );
    })
    .join("");
}

async function loadPageHtml(key: string) {
  if (process.env.NODE_ENV === "production") {
    const cached = htmlCache.get(key);
    if (cached !== undefined) return cached;
  }

  let html = await readFile(path.join(pageRoot, `${key}.html`), "utf8");
  html = html.replace(/(<main\b[^>]*?)\s*\bmax-w-[^\s"'>]+/g, "$1");
  const baseNav = await getBaseNav();
  if (baseNav) {
    const navForPage = buildNavForKey(baseNav, key);
    html = html.replace(/<nav aria-label="Main Navigation"[\s\S]*?<\/nav>/, navForPage);
  }

  html = html.includes("</body>")
    ? html.replace("</body>", `${SIDEBAR_TOGGLE_SCRIPT}</body>`)
    : `${html}${SIDEBAR_TOGGLE_SCRIPT}`;

  if (process.env.NODE_ENV === "production") {
    htmlCache.set(key, html);
  }
  return html;
}

function injectBranding(html: string, branding: Awaited<ReturnType<typeof getBrandingForTheme>>) {
  const css = brandingThemeCss(branding);
  const fontLink = `<link rel="stylesheet" href="${googleFontsHref(branding.fontFamily)}">`;
  const faviconLink = branding.faviconUrl
    ? `<link id="vconvention-favicon" rel="icon" href="${branding.faviconUrl}">`
    : "";
  const styleTag = `<style id="vconvention-branding">${css}</style>`;

  let next = html.includes("</head>")
    ? html.replace("</head>", `${fontLink}${faviconLink}${styleTag}</head>`)
    : `${fontLink}${faviconLink}${styleTag}${html}`;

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

function filterStitchNavByAllowedHrefs(html: string, allowedHrefs: Set<string>): string {
  return html.replace(/<nav aria-label="Main Navigation"[\s\S]*?<\/nav>/, (navBlock) => {
    const filteredLinks = navBlock.replace(
      /<a\s+href="(\/dashboard(?:\/[^"]*)?)"[\s\S]*?<\/a>/g,
      (anchor, href: string) => (allowedHrefs.has(href) ? anchor : ""),
    );

    const parts = filteredLinks.split(/(?=<div class="nav-group")/);
    return parts
      .filter((part) => {
        if (!part.startsWith('<div class="nav-group"')) return true;
        return /<a\s+href="/.test(part);
      })
      .join("");
  });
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
    const html = await loadPageHtml(key);
    let body = html;
    try {
      const branding = await getBrandingForTheme();
      body = injectBranding(body, branding);
    } catch {
      // Serve the page even if branding lookup fails.
    }

    try {
      const access = await loadAccessContext(session.user.id);
      if (access) {
        const pub = toPublicAccess(access);
        const allowedHrefs = getAllowedHrefSet({
          globalAccess: pub.globalAccess,
          permissions: pub.permissions,
          roleKeys: pub.roles.map((r) => r.key),
        });
        if (allowedHrefs) {
          body = filterStitchNavByAllowedHrefs(body, allowedHrefs);
        }
      }
    } catch {
      // Fall back to unfiltered nav if access lookup fails unexpectedly.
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

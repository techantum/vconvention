import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { hasGlobalPermission, hotelIdsForPermission } from "@/lib/permissions/access";
import { loadAccessContext } from "@/server/services/access-service";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { DropdownSettingsClient } from "./dropdown-settings-client";

export const metadata: Metadata = {
  title: "Dropdown Settings — VCONVENTION Super Admin",
};

async function DropdownSettingsContent() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.status !== "active") {
    redirect("/login");
  }

  const access = await loadAccessContext(session.user.id);
  const scopedHotels = access ? hotelIdsForPermission(access, "dropdown_settings.view") : [];
  const canView =
    Boolean(access) &&
    (hasGlobalPermission(access!, "dropdown_settings.view") ||
      (Array.isArray(scopedHotels) && scopedHotels.length > 0));

  if (!canView) {
    return (
      <main className="p-8">
        <p role="alert" className="text-sm text-on-error-container">
          You do not have permission to view dropdown settings.
        </p>
      </main>
    );
  }

  const branding = await getBrandingForTheme();
  const themeCss = brandingThemeCss(branding);
  const fontHref = googleFontsHref(branding.fontFamily);

  return (
    <>
      <link rel="stylesheet" href={fontHref} />
      {branding.faviconUrl ? (
        <link id="vconvention-favicon" rel="icon" href={branding.faviconUrl} />
      ) : null}
      <style id="vconvention-branding">{themeCss}</style>
      <DropdownSettingsClient
        companyName={branding.companyName}
        logoUrl={branding.logoUrl}
        userName={session.user.name}
      />
    </>
  );
}

export default function DropdownSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-on-surface-muted">
          Loading dropdown settings...
        </div>
      }
    >
      <DropdownSettingsContent />
    </Suspense>
  );
}

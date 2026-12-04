import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { BrandingClient } from "./branding-client";

export const metadata: Metadata = {
  title: "Branding — VCONVENTION Super Admin",
};

async function BrandingContent() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.status !== "active") {
    redirect("/login");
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
      <BrandingClient
        initialBranding={{
          companyName: branding.companyName,
          logoUrl: branding.logoUrl,
          faviconUrl: branding.faviconUrl,
          contactEmail: branding.contactEmail,
          contactPhone: branding.contactPhone,
          contactAddress: branding.contactAddress,
          primaryButtonColor: branding.primaryButtonColor,
          primaryButtonTextColor: branding.primaryButtonTextColor,
          secondaryButtonColor: branding.secondaryButtonColor,
          secondaryButtonTextColor: branding.secondaryButtonTextColor,
          activeStatusColor: branding.activeStatusColor,
          hoverColor: branding.hoverColor,
          fontFamily: branding.fontFamily,
          paragraphSize: branding.paragraphSize,
          h1Size: branding.h1Size,
          h2Size: branding.h2Size,
          h3Size: branding.h3Size,
          h4Size: branding.h4Size,
          h5Size: branding.h5Size,
          h6Size: branding.h6Size,
        }}
      />
    </>
  );
}

export default function BrandingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-on-surface-muted">
          Loading branding settings...
        </div>
      }
    >
      <BrandingContent />
    </Suspense>
  );
}

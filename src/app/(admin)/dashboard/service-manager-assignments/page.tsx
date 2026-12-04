import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { ServiceManagerAssignmentsClient } from "./service-manager-assignments-client";

export const metadata: Metadata = {
  title: "Service Manager Assignments — VCONVENTION Super Admin",
};

async function ServiceManagerAssignmentsContent() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.status !== "active") {
    redirect("/login");
  }

  const branding = await getBrandingForTheme();
  const themeCss = brandingThemeCss({
    ...branding,
    primaryColor: branding.primaryButtonColor,
    secondaryColor: branding.secondaryButtonColor,
  });

  return (
    <>
      <link rel="stylesheet" href={googleFontsHref(branding.fontFamily)} />
      {branding.faviconUrl ? (
        <link id="vconvention-favicon" rel="icon" href={branding.faviconUrl} />
      ) : null}
      <style id="vconvention-branding">{themeCss}</style>
      <ServiceManagerAssignmentsClient
        companyName={branding.companyName}
        logoUrl={branding.logoUrl}
        userName={session.user.name}
      />
    </>
  );
}

export default function ServiceManagerAssignmentsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-on-surface-muted">
          Loading service manager assignments...
        </div>
      }
    >
      <ServiceManagerAssignmentsContent />
    </Suspense>
  );
}

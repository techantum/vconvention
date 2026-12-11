import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { getBrandingForTheme } from "@/server/services/branding-service";

export const metadata: Metadata = {
  title: "Service Manager Assignments Temporarily Unavailable — VCONVENTION",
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
      <main className="flex-1 min-w-0 p-gutter-lg sm:p-gutter-xl">
        <section
          role="status"
          className="mx-auto max-w-2xl rounded-card border border-border bg-surface-card p-gutter-xl"
        >
          <h1 className="font-title text-page-title text-on-surface">
            Service Manager Assignments
          </h1>
          <p className="mt-2 text-body-md text-on-surface-muted">
            This page is temporarily unavailable. Please try again later.
          </p>
        </section>
      </main>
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

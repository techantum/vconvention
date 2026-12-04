import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { RoomAvailabilityClient } from "./room-availability-client";

export const metadata: Metadata = {
  title: "Room Availability — VCONVENTION",
};

async function RoomAvailabilityContent() {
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
      <RoomAvailabilityClient
        companyName={branding.companyName}
        logoUrl={branding.logoUrl}
        userName={session.user.name}
      />
    </>
  );
}

export default function RoomAvailabilityPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-on-surface-muted">
          Loading room availability...
        </div>
      }
    >
      <RoomAvailabilityContent />
    </Suspense>
  );
}

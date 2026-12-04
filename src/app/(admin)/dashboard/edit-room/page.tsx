import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { AddEditRoomClient } from "../add-edit-room/add-edit-room-client";

export const metadata: Metadata = {
  title: "Edit Room — VCONVENTION Super Admin",
};

async function EditRoomContent() {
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
      <AddEditRoomClient
        companyName={branding.companyName}
        logoUrl={branding.logoUrl}
        userName={session.user.name}
        fixedMode="edit"
      />
    </>
  );
}

export default function EditRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-on-surface-muted">
          Loading edit room page...
        </div>
      }
    >
      <EditRoomContent />
    </Suspense>
  );
}

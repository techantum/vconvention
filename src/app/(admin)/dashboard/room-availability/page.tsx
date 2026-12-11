import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { addDaysIso, todayIsoDate } from "@/lib/rooms/rules";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { listAuthorizedHotels } from "@/server/services/hotel-service";
import { getRoomAvailabilityData } from "@/server/services/room-service";
import {
  RoomAvailabilityClient,
  type RoomAvailabilityPayload,
} from "./room-availability-client";

export const metadata: Metadata = {
  title: "Room Availability — VCONVENTION Super Admin",
};

async function RoomAvailabilityContent() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.status !== "active") {
    redirect("/login");
  }

  const branding = await getBrandingForTheme();
  const themeCss = brandingThemeCss(branding);
  const fontHref = googleFontsHref(branding.fontFamily);

  const defaultStart = todayIsoDate();
  const defaultEnd = addDaysIso(defaultStart, 1);

  let initialData: RoomAvailabilityPayload | null = null;
  let initialError: string | null = null;

  try {
    const authorizedHotels = await listAuthorizedHotels(session.user.id);
    const defaultHotelId = pickDefaultVConventionHotelId(authorizedHotels);
    const raw = await getRoomAvailabilityData(session.user.id, {
      hotelId: defaultHotelId || undefined,
      startDate: defaultStart,
      endDate: defaultEnd,
    });
    initialData = JSON.parse(JSON.stringify(raw)) as RoomAvailabilityPayload;
  } catch (error) {
    initialError =
      error instanceof Error ? error.message : "Unable to load room availability data.";
  }

  return (
    <>
      <link rel="stylesheet" href={fontHref} />
      {branding.faviconUrl ? (
        <link id="vconvention-favicon" rel="icon" href={branding.faviconUrl} />
      ) : null}
      <style id="vconvention-branding">{themeCss}</style>
      <RoomAvailabilityClient
        initialData={initialData}
        initialError={initialError}
        defaultStartDate={defaultStart}
        defaultEndDate={defaultEnd}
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
          Loading live room availability...
        </div>
      }
    >
      <RoomAvailabilityContent />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { AvailabilitySyncClient } from "./availability-sync-client";

export const metadata: Metadata = {
  title: "Availability Synchronisation — VCONVENTION",
};

function getInitials(name: string | null | undefined): string {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function AvailabilitySyncContent() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.status !== "active") {
    redirect("/login");
  }

  const branding = await getBrandingForTheme();

  return (
    <AvailabilitySyncClient
      branding={branding}
      userInitials={getInitials(session.user.name)}
    />
  );
}

export default function AvailabilitySyncPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-on-surface-muted">
          Loading availability synchronisation...
        </div>
      }
    >
      <AvailabilitySyncContent />
    </Suspense>
  );
}

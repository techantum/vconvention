import { headers } from "next/headers";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { loadAccessContext, toPublicAccess } from "@/server/services/access-service";
import { getDashboardSnapshot } from "@/server/services/dashboard-service";
import { DashboardOverviewClient } from "./dashboard-overview-client";

export const instant = false;

export default function DashboardOverviewPage() {
  return (
    <Suspense fallback={<DashboardOverviewLoading />}>
      <DashboardOverviewData />
    </Suspense>
  );
}

async function DashboardOverviewData() {
  const requestHeaders = await headers();
  const session = await requireSession(requestHeaders);
  const [snapshot, access] = await Promise.all([
    getDashboardSnapshot(session.user.id),
    loadAccessContext(session.user.id).catch(() => null),
  ]);
  const publicAccess = access && access.accountStatus === "active" ? toPublicAccess(access) : null;

  return (
    <DashboardOverviewClient
      snapshot={snapshot}
      access={
        publicAccess
          ? { isSuperAdmin: publicAccess.isSuperAdmin, permissions: publicAccess.permissions }
          : { isSuperAdmin: false, permissions: [] }
      }
    />
  );
}

function DashboardOverviewLoading() {
  return (
    <main aria-busy="true" className="flex-1 min-w-0 bg-surface p-gutter-xl">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-gutter-xl">
        <p className="sr-only">Loading dashboard data</p>
        <div className="h-16 animate-pulse rounded-card bg-surface-muted" />
        <div className="grid gap-gutter-lg sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-32 animate-pulse rounded-card bg-surface-muted" />
          ))}
        </div>
        <div className="grid gap-gutter-lg xl:grid-cols-3">
          <div className="h-80 animate-pulse rounded-card bg-surface-muted xl:col-span-2" />
          <div className="h-80 animate-pulse rounded-card bg-surface-muted" />
        </div>
      </div>
    </main>
  );
}

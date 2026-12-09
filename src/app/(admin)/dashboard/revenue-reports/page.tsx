import { headers } from "next/headers";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { getDashboardSnapshot } from "@/server/services/dashboard-service";
import { LiveReportClient } from "../live-report-client";
import { ReservationPageShell } from "../reservation-page-shell";

export const instant = false;

async function RevenueReportsData() {
  const session = await requireSession(await headers());
  const snapshot = await getDashboardSnapshot(session.user.id);
  return <LiveReportClient kind="revenue" snapshot={snapshot} />;
}

export default function RevenueReportsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/revenue-reports">
      <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading revenue reports...</div>}>
        <RevenueReportsData />
      </Suspense>
    </ReservationPageShell>
  );
}

import { headers } from "next/headers";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { getReportsSnapshot } from "@/server/services/reports-service";
import { LiveReportClient } from "../live-report-client";
import { ReservationPageShell } from "../reservation-page-shell";

export const instant = false;

async function OccupancyReportsData() {
  const session = await requireSession(await headers());
  const snapshot = await getReportsSnapshot(session.user.id, "occupancy_reports");
  return <LiveReportClient kind="occupancy" snapshot={snapshot} />;
}

export default function OccupancyReportsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/occupancy-reports">
      <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading occupancy reports...</div>}>
        <OccupancyReportsData />
      </Suspense>
    </ReservationPageShell>
  );
}

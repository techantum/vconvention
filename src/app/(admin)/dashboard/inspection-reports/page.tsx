import { headers } from "next/headers";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { getReportsSnapshot } from "@/server/services/reports-service";
import { LiveReportClient } from "../live-report-client";
import { ReservationPageShell } from "../reservation-page-shell";

export const instant = false;

async function InspectionReportsData() {
  const session = await requireSession(await headers());
  const snapshot = await getReportsSnapshot(session.user.id, "inspection_reports");
  return <LiveReportClient kind="inspections" snapshot={snapshot} />;
}

export default function InspectionReportsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/inspection-reports">
      <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading inspection reports...</div>}>
        <InspectionReportsData />
      </Suspense>
    </ReservationPageShell>
  );
}

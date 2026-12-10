import { headers } from "next/headers";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { getReportsSnapshot } from "@/server/services/reports-service";
import { LiveReportClient } from "../live-report-client";
import { ReservationPageShell } from "../reservation-page-shell";

export const instant = false;

async function ReservationReportsData() {
  const session = await requireSession(await headers());
  const snapshot = await getReportsSnapshot(session.user.id, "reservation_reports");
  return <LiveReportClient kind="reservations" snapshot={snapshot} />;
}

export default function ReservationReportsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/reservation-reports">
      <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading reservation reports...</div>}>
        <ReservationReportsData />
      </Suspense>
    </ReservationPageShell>
  );
}

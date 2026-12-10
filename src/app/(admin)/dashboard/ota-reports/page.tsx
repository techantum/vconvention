import { headers } from "next/headers";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { getReportsSnapshot } from "@/server/services/reports-service";
import { LiveReportClient } from "../live-report-client";
import { ReservationPageShell } from "../reservation-page-shell";

export const instant = false;

async function OtaReportsData() {
  const session = await requireSession(await headers());
  const snapshot = await getReportsSnapshot(session.user.id, "ota_reports");
  return <LiveReportClient kind="ota" snapshot={snapshot} />;
}

export default function OtaReportsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/ota-reports">
      <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading OTA reports...</div>}>
        <OtaReportsData />
      </Suspense>
    </ReservationPageShell>
  );
}

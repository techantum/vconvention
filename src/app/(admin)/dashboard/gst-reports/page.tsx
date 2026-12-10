import { headers } from "next/headers";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { getReportsSnapshot } from "@/server/services/reports-service";
import { PaymentGstReportsClient } from "../payment-gst-reports-client";
import { ReservationPageShell } from "../reservation-page-shell";

export const instant = false;

async function GstReportsData() {
  const session = await requireSession(await headers());
  const snapshot = await getReportsSnapshot(session.user.id, "gst_reports");
  return <PaymentGstReportsClient kind="gst" snapshot={snapshot} />;
}

export default function GstReportsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/gst-reports">
      <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading GST reports...</div>}>
        <GstReportsData />
      </Suspense>
    </ReservationPageShell>
  );
}

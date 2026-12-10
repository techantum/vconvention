import { headers } from "next/headers";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { getReportsSnapshot } from "@/server/services/reports-service";
import { PaymentGstReportsClient } from "../payment-gst-reports-client";
import { ReservationPageShell } from "../reservation-page-shell";

export const instant = false;

async function PaymentReportsData() {
  const session = await requireSession(await headers());
  const snapshot = await getReportsSnapshot(session.user.id, "payment_reports");
  return <PaymentGstReportsClient kind="payment" snapshot={snapshot} />;
}

export default function PaymentReportsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/payment-reports">
      <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading payment reports...</div>}>
        <PaymentReportsData />
      </Suspense>
    </ReservationPageShell>
  );
}

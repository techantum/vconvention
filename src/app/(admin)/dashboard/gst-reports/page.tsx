import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default function GstReportsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/gst-reports">
      <PaymentPageContent page="gst-reports" />
    </ReservationPageShell>
  );
}

import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default function GstConfigPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/gst-config">
      <PaymentPageContent page="gst-config" />
    </ReservationPageShell>
  );
}

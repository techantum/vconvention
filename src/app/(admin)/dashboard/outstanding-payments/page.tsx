import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default function OutstandingPaymentsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/outstanding-payments">
      <PaymentPageContent page="outstanding" />
    </ReservationPageShell>
  );
}

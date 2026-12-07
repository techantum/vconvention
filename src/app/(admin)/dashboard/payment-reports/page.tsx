import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default function PaymentReportsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/payment-reports">
      <PaymentPageContent page="reports" />
    </ReservationPageShell>
  );
}

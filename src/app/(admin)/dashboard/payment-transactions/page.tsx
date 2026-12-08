import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default function PaymentTransactionsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/payment-transactions">
      <PaymentPageContent page="transactions" />
    </ReservationPageShell>
  );
}

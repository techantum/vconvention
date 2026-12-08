import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default function PaymentConfigPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/payment-config">
      <PaymentPageContent page="payment-config" />
    </ReservationPageShell>
  );
}

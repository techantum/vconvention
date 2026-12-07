import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default function EdcPaymentsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/edc-payments">
      <PaymentPageContent page="edc" />
    </ReservationPageShell>
  );
}

import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default function RecordEditPaymentPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/record-edit-payment">
      <PaymentPageContent page="record-payment" />
    </ReservationPageShell>
  );
}

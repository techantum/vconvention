import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default function GenerateEditInvoicePage() {
  return (
    <ReservationPageShell activeHref="/dashboard/generate-edit-invoice">
      <PaymentPageContent page="generate-invoice" />
    </ReservationPageShell>
  );
}

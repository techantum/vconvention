import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default function GenerateInvoicePage() {
  return (
    <ReservationPageShell activeHref="/dashboard/invoices">
      <PaymentPageContent page="generate-invoice" />
    </ReservationPageShell>
  );
}

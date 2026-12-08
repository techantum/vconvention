import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default function InvoicesPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/invoices">
      <PaymentPageContent page="invoices" />
    </ReservationPageShell>
  );
}

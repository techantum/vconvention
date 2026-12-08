import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default function InvoiceSettingsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/invoice-settings">
      <PaymentPageContent page="invoice-settings" />
    </ReservationPageShell>
  );
}

import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default function CashCollectionsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/cash-collections">
      <PaymentPageContent page="cash" />
    </ReservationPageShell>
  );
}

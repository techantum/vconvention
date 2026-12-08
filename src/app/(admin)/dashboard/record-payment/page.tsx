import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

export default async function RecordPaymentPage({
  searchParams,
}: PageProps<"/dashboard/record-payment">) {
  const query = await searchParams;
  const transactionMode = query.mode === "edit" ? "edit" : "record";

  return (
    <ReservationPageShell activeHref="/dashboard/record-payment">
      <PaymentPageContent page="record-payment" transactionMode={transactionMode} />
    </ReservationPageShell>
  );
}

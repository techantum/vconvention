import { notFound } from "next/navigation";

export const instant = false;

export default function OutstandingPaymentsPage() {
  notFound();

  /*
  return (
    <ReservationPageShell activeHref="/dashboard/outstanding-payments">
      <PaymentPageContent page="outstanding" />
    </ReservationPageShell>
  );
  */
}

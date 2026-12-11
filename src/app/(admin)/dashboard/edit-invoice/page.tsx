import { Suspense } from "react";
import { ReservationPageShell } from "../reservation-page-shell";
import { PaymentPageContent } from "../payment-pages";

export const instant = false;

async function EditInvoiceResolver({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  return <PaymentPageContent page="edit-invoice" invoiceId={rawId} />;
}

export default function EditInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[] }>;
}) {
  return (
    <ReservationPageShell activeHref="/dashboard/invoices">
      <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading invoice...</div>}>
        <EditInvoiceResolver searchParams={searchParams} />
      </Suspense>
    </ReservationPageShell>
  );
}

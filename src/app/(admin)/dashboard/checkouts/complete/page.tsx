import { Suspense } from "react";
import { ReservationPageShell } from "../../reservation-page-shell";
import { CheckoutsContent } from "../page-content";

export const instant = false;

type CompleteCheckoutPageProps = {
  searchParams: Promise<{
    id?: string | string[];
    recordKind?: string | string[];
    hotelId?: string | string[];
  }>;
};

function firstValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

async function CompleteCheckoutBody({ searchParams }: CompleteCheckoutPageProps) {
  const params = await searchParams;

  return (
    <ReservationPageShell activeHref="/dashboard/checkouts">
      <CheckoutsContent
        pageMode="form"
        actionId={firstValue(params.id)}
        actionRecordKind={firstValue(params.recordKind)}
        actionHotelId={firstValue(params.hotelId)}
      />
    </ReservationPageShell>
  );
}

function CompleteCheckoutLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen items-center justify-center bg-surface text-sm text-on-surface-muted"
    >
      Loading checkout form...
    </div>
  );
}

export default function CompleteCheckoutPage({ searchParams }: CompleteCheckoutPageProps) {
  return (
    <Suspense fallback={<CompleteCheckoutLoading />}>
      <CompleteCheckoutBody searchParams={searchParams} />
    </Suspense>
  );
}

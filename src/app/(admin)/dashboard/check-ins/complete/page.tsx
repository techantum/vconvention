import { Suspense } from "react";
import { ReservationPageShell } from "../../reservation-page-shell";
import { CheckInsContent } from "../page-content";

export const instant = false;

type CompleteCheckInPageProps = {
  searchParams: Promise<{
    id?: string | string[];
    recordKind?: string | string[];
    hotelId?: string | string[];
  }>;
};

function firstValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

async function CompleteCheckInBody({ searchParams }: CompleteCheckInPageProps) {
  const params = await searchParams;

  return (
    <ReservationPageShell activeHref="/dashboard/check-ins">
      <CheckInsContent
        pageMode="form"
        actionId={firstValue(params.id)}
        actionRecordKind={firstValue(params.recordKind)}
        actionHotelId={firstValue(params.hotelId)}
      />
    </ReservationPageShell>
  );
}

function CompleteCheckInLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen items-center justify-center bg-surface text-sm text-on-surface-muted"
    >
      Loading check-in form...
    </div>
  );
}

export default function CompleteCheckInPage({ searchParams }: CompleteCheckInPageProps) {
  return (
    <Suspense fallback={<CompleteCheckInLoading />}>
      <CompleteCheckInBody searchParams={searchParams} />
    </Suspense>
  );
}

import { ReservationPageShell } from "../../reservation-page-shell";
import { CheckoutsContent } from "../page-content";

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

export default async function CompleteCheckoutPage({ searchParams }: CompleteCheckoutPageProps) {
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

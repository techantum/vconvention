import { ReservationPageShell } from "../../reservation-page-shell";
import { CheckInsContent } from "../page-content";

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

export default async function CompleteCheckInPage({ searchParams }: CompleteCheckInPageProps) {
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

import { Suspense } from "react";
import { ReservationPageShell } from "../reservation-page-shell";
import { ReservationPaymentsContent } from "./page-content";

export const instant = false;

export default function ReservationPaymentsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/all-reservations">
      <Suspense fallback={null}>
        <ReservationPaymentsContent />
      </Suspense>
    </ReservationPageShell>
  );
}

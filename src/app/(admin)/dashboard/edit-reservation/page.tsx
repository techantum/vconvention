import { Suspense } from "react";
import { ReservationPageShell } from "../reservation-page-shell";
import { AddEditReservationContent } from "../add-edit-reservation/page-content";

export const instant = false;

export default function EditReservationPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/all-reservations">
      <Suspense fallback={null}>
        <AddEditReservationContent fixedMode="edit" />
      </Suspense>
    </ReservationPageShell>
  );
}

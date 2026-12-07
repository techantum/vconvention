import { Suspense } from "react";
import { ReservationPageShell } from "../reservation-page-shell";
import { AddEditReservationContent } from "./page-content";

export const instant = false;

export default function AddEditReservationPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/all-reservations">
      <Suspense fallback={null}>
        <AddEditReservationContent />
      </Suspense>
    </ReservationPageShell>
  );
}

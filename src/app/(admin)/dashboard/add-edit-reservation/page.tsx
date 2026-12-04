import { ReservationPageInteractions } from "../reservation-page-interactions";
import { ReservationPageShell } from "../reservation-page-shell";
import { AddEditReservationContent } from "./page-content";

export const instant = false;

export default function AddEditReservationPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/all-reservations">
      <ReservationPageInteractions>
        <AddEditReservationContent />
      </ReservationPageInteractions>
    </ReservationPageShell>
  );
}

import { ReservationPageShell } from "../reservation-page-shell";
import { AllReservationsContent } from "./page-content";

export const instant = false;

export default function AllReservationsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/all-reservations">
      <AllReservationsContent />
    </ReservationPageShell>
  );
}

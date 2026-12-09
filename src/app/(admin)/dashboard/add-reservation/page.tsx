import { ReservationPageShell } from "../reservation-page-shell";
import { WalkInBookingContent } from "../walk-in-booking/page-content";

export const instant = false;

export default function AddReservationPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/all-reservations">
      <WalkInBookingContent />
    </ReservationPageShell>
  );
}

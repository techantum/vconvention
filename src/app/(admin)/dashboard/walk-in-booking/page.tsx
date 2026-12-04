import { ReservationPageInteractions } from "../reservation-page-interactions";
import { ReservationPageShell } from "../reservation-page-shell";
import { WalkInBookingContent } from "./page-content";

export const instant = false;

export default function WalkInBookingPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/walk-in-booking">
      <ReservationPageInteractions>
        <WalkInBookingContent />
      </ReservationPageInteractions>
    </ReservationPageShell>
  );
}

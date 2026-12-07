import { ReservationPageShell } from "../reservation-page-shell";
import { WalkInBookingContent } from "./page-content";

export const instant = false;

export default function WalkInBookingPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/walk-in-booking">
      <WalkInBookingContent />
    </ReservationPageShell>
  );
}

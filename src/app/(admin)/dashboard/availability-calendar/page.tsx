import { ReservationPageInteractions } from "../reservation-page-interactions";
import { ReservationPageShell } from "../reservation-page-shell";
import { AvailabilityCalendarContent } from "./page-content";

export const instant = false;

export default function AvailabilityCalendarPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/availability-calendar">
      <ReservationPageInteractions>
        <AvailabilityCalendarContent />
      </ReservationPageInteractions>
    </ReservationPageShell>
  );
}

import { ReservationPageInteractions } from "../reservation-page-interactions";
import { ReservationPageShell } from "../reservation-page-shell";
import { CheckoutsContent } from "./page-content";

export const instant = false;

export default function CheckoutsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/checkouts">
      <ReservationPageInteractions>
        <CheckoutsContent />
      </ReservationPageInteractions>
    </ReservationPageShell>
  );
}

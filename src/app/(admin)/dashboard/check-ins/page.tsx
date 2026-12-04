import { ReservationPageInteractions } from "../reservation-page-interactions";
import { ReservationPageShell } from "../reservation-page-shell";
import { CheckInsContent } from "./page-content";

export const instant = false;

export default function CheckInsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/check-ins">
      <ReservationPageInteractions>
        <CheckInsContent />
      </ReservationPageInteractions>
    </ReservationPageShell>
  );
}

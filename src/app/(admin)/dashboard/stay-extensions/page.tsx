import { ReservationPageInteractions } from "../reservation-page-interactions";
import { ReservationPageShell } from "../reservation-page-shell";
import { StayExtensionsContent } from "./page-content";

export const instant = false;

export default function StayExtensionsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/stay-extensions">
      <ReservationPageInteractions>
        <StayExtensionsContent />
      </ReservationPageInteractions>
    </ReservationPageShell>
  );
}

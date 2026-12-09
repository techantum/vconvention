import { ReservationPageShell } from "../reservation-page-shell";
import { StayExtensionsContent } from "./page-content";

export const instant = false;

export default function StayExtensionsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/stay-extensions">
      <StayExtensionsContent />
    </ReservationPageShell>
  );
}

import { ReservationPageInteractions } from "../reservation-page-interactions";
import { ReservationPageShell } from "../reservation-page-shell";
import { GuestManagementContent } from "./page-content";

export const instant = false;

export default function GuestManagementPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/guest-management">
      <ReservationPageInteractions>
        <GuestManagementContent />
      </ReservationPageInteractions>
    </ReservationPageShell>
  );
}

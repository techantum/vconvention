import { ReservationPageShell } from "../reservation-page-shell";
import { GuestManagementContent } from "./page-content";

export const instant = false;

export default function GuestManagementPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/guest-management">
      <GuestManagementContent />
    </ReservationPageShell>
  );
}

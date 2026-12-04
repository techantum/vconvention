import { ReservationPageInteractions } from "../reservation-page-interactions";
import { ReservationPageShell } from "../reservation-page-shell";
import { AddEditGuestContent } from "./page-content";

export const instant = false;

export default function AddEditGuestPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/guest-management">
      <ReservationPageInteractions>
        <AddEditGuestContent />
      </ReservationPageInteractions>
    </ReservationPageShell>
  );
}

import { Suspense } from "react";
import { ReservationPageShell } from "../reservation-page-shell";
import { AddEditGuestContent } from "../add-edit-guest/page-content";

export const instant = false;

export default function AddGuestPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/guest-management">
      <Suspense fallback={null}>
        <AddEditGuestContent mode="add" />
      </Suspense>
    </ReservationPageShell>
  );
}

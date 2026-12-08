import { Suspense } from "react";
import { ReservationPageShell } from "../reservation-page-shell";
import { AddEditGuestContent } from "./page-content";

export const instant = false;

export default function AddEditGuestPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/guest-management">
      <Suspense fallback={null}>
        <AddEditGuestContent />
      </Suspense>
    </ReservationPageShell>
  );
}

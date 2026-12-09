import { Suspense } from "react";
import { ReservationPageShell } from "../../reservation-page-shell";
import { AddEditGuestContent } from "../../add-edit-guest/page-content";

export const instant = false;

export default async function EditGuestByIdPage(context: {
  params: Promise<{ guestId: string }>;
}) {
  const { guestId } = await context.params;
  return (
    <ReservationPageShell activeHref="/dashboard/guest-management">
      <Suspense fallback={null}>
        <AddEditGuestContent mode="edit" guestId={guestId} />
      </Suspense>
    </ReservationPageShell>
  );
}

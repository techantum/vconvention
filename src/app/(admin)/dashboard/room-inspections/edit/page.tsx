import { Suspense } from "react";
import { InspectionFormServer } from "../inspection-form-server";

export const instant = false;

export default function EditRoomInspectionPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading inspection form...</p>}>
      <InspectionFormServer mode="edit" />
    </Suspense>
  );
}

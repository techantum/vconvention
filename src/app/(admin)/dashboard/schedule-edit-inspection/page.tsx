import { Suspense } from "react";
import { InspectionFormServer } from "../room-inspections/inspection-form-server";

export default function ScheduleEditInspectionPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading inspection form...</p>}>
      <InspectionFormServer mode="auto" />
    </Suspense>
  );
}

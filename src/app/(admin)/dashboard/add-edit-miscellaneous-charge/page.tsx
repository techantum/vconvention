import { Suspense } from "react";
import { MiscChargeFormPageContent } from "./misc-charge-form-server";

export default function AddEditMiscChargePage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading charge form...</p>}>
      <MiscChargeFormPageContent />
    </Suspense>
  );
}

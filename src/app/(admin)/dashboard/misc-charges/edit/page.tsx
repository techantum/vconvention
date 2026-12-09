import { Suspense } from "react";
import { MiscChargeFormPageContent } from "../../add-edit-miscellaneous-charge/misc-charge-form-server";

export default function EditMiscChargeQueryPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading charge form...</p>}>
      <MiscChargeFormPageContent />
    </Suspense>
  );
}

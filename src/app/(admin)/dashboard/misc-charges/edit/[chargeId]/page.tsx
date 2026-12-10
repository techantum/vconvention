import { Suspense } from "react";
import { MiscChargeFormPageContent } from "../../../add-edit-miscellaneous-charge/misc-charge-form-server";

async function EditMiscChargeInner({
  params,
}: {
  params: Promise<{ chargeId: string }>;
}) {
  const { chargeId } = await params;
  return <MiscChargeFormPageContent chargeId={chargeId} />;
}

export default function EditMiscChargePage({
  params,
}: {
  params: Promise<{ chargeId: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading charge form...</p>}>
      <EditMiscChargeInner params={params} />
    </Suspense>
  );
}

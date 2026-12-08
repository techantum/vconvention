import { redirect } from "next/navigation";

export const instant = false;

export default function LegacyRecordEditPaymentPage() {
  redirect("/dashboard/record-payment");
}

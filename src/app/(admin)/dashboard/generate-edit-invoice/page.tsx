import { redirect } from "next/navigation";

export const instant = false;

export default function GenerateEditInvoicePage() {
  redirect("/dashboard/edit-invoice");
}

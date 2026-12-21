import type { Metadata } from "next";
import { Suspense } from "react";
import { EmployeeFormServer } from "../employee-form-server";

export const metadata: Metadata = {
  title: "Edit Employee — VCONVENTION",
};

export default function EditEmployeePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center bg-surface text-sm text-on-surface-muted">
          Loading edit employee form...
        </div>
      }
    >
      <EmployeeFormServer mode="edit" />
    </Suspense>
  );
}

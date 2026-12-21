"use client";

import { Select } from "@/components/ui/select";
import { type PaymentCategory } from "@/lib/payments/payment-tax";

export type PaymentCategoryFieldsProps = {
  idPrefix: string;
  paymentCategory: PaymentCategory;
  gstApplicable: boolean;
  gstRate?: number;
  disabled?: boolean;
  lockCategory?: boolean;
  taxExemptionReason?: string;
  reasonError?: string;
  onPaymentCategoryChange: (next: PaymentCategory) => void;
  onGstApplicableChange: (next: boolean) => void;
  onTaxExemptionReasonChange?: (next: string) => void;
  compact?: boolean;
};

export function PaymentCategoryFields({
  idPrefix,
  paymentCategory,
  gstApplicable,
  gstRate = 12,
  disabled = false,
  lockCategory = false,
  onPaymentCategoryChange,
  onGstApplicableChange,
  compact = false,
}: PaymentCategoryFieldsProps) {
  return (
    <div
      className={
        compact
          ? "grid grid-cols-1 gap-gutter-sm"
          : "grid grid-cols-1 md:grid-cols-2 gap-gutter-lg"
      }
    >
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`${idPrefix}-payment-category`}
          className="font-label text-label-md text-on-surface"
        >
          Payment Category
        </label>
        <Select
          id={`${idPrefix}-payment-category`}
          aria-label="Payment Category"
          name="paymentCategory"
          value={paymentCategory}
          disabled={disabled || lockCategory}
          onChange={(e) => {
            if (lockCategory) return;
            const next = e.target.value === "offline" ? "offline" : "online";
            onPaymentCategoryChange(next);
          }}
          wrapperClassName="relative w-full"
          className="w-full pl-3 pr-9"
          iconClassName="w-4 h-4 right-3"
        >
          <option value="online">Online</option>
          <option value="offline">Offline</option>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="font-label text-label-md text-on-surface">
          GST &amp; Taxes ({gstRate}%)
        </span>
        <label
          htmlFor={`${idPrefix}-apply-gst`}
          className={`flex h-10 items-center justify-between gap-gutter-md rounded-control border border-border px-gutter-md ${
            disabled
              ? "bg-surface-muted text-on-surface-muted cursor-not-allowed"
              : "bg-surface-card text-on-surface cursor-pointer"
          }`}
        >
          <span className="font-body text-body-md">
            {gstApplicable ? `Apply GST (${gstRate}%)` : "GST Exempt (Bill of Supply)"}
          </span>
          <input
            id={`${idPrefix}-apply-gst`}
            type="checkbox"
            checked={gstApplicable}
            disabled={disabled}
            onChange={(e) => onGstApplicableChange(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-primary cursor-pointer disabled:cursor-not-allowed"
          />
        </label>
      </div>
    </div>
  );
}

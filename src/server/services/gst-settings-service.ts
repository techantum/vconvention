import { z } from "zod";
import { hasGlobalPermission } from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import {
  ensureGstInvoiceSettings,
  updateGstInvoiceSettings,
} from "@/server/repositories/gst-settings-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";

export const DEFAULT_GST_TAX_PERCENTAGE = 12;

export const RESET_SEQUENCE_OPTIONS = [
  "Never",
  "Every financial year",
  "Every calendar year",
] as const;

export const gstInvoiceSettingsUpdateSchema = z.object({
  propertyGstin: z.string().trim().max(32).default("29AABCT1332L1ZW"),
  accommodationHsnCode: z.string().trim().max(24).default("996311"),
  gstTaxPercentage: z.coerce
    .number()
    .finite("GST tax percentage must be a valid number.")
    .min(0, "GST tax percentage cannot be negative.")
    .max(100, "GST tax percentage cannot exceed 100%."),
  invoicePrefix: z.string().trim().min(1, "Invoice prefix is required.").max(32).default("INV-VC-"),
  nextSequenceNumber: z
    .string()
    .trim()
    .min(1, "Next sequence number is required.")
    .max(32)
    .default("0892"),
  resetSequence: z.enum(RESET_SEQUENCE_OPTIONS).default("Never"),
  defaultFooter: z.string().trim().max(5000).default(""),
  termsAndConditions: z.string().trim().max(5000).default(""),
  paymentTerms: z.string().trim().max(200).default(""),
});

export type GstInvoiceSettingsUpdateInput = z.infer<typeof gstInvoiceSettingsUpdateSchema>;

export type GstInvoiceSettingsData = {
  propertyGstin: string;
  accommodationHsnCode: string;
  gstTaxPercentage: number;
  invoicePrefix: string;
  nextSequenceNumber: string;
  resetSequence: (typeof RESET_SEQUENCE_OPTIONS)[number];
  defaultFooter: string;
  termsAndConditions: string;
  paymentTerms: string;
};

export const DEFAULT_GST_INVOICE_SETTINGS: GstInvoiceSettingsData = {
  propertyGstin: "29AABCT1332L1ZW",
  accommodationHsnCode: "996311",
  gstTaxPercentage: DEFAULT_GST_TAX_PERCENTAGE,
  invoicePrefix: "INV-VC-",
  nextSequenceNumber: "0892",
  resetSequence: "Never",
  defaultFooter: "Thank you for staying at V Convention.",
  termsAndConditions:
    "Check-out time is 11:00 AM. Late check-out is subject to availability and additional charges.\nAll disputes are subject to local jurisdiction.\nPlease retain this invoice for your records.",
  paymentTerms: "Due on receipt",
};

function parseTaxPercentage(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return DEFAULT_GST_TAX_PERCENTAGE;
  }
  return Math.round(num * 100) / 100;
}

function normalizeResetSequence(raw: string): (typeof RESET_SEQUENCE_OPTIONS)[number] {
  return (RESET_SEQUENCE_OPTIONS as readonly string[]).includes(raw)
    ? (raw as (typeof RESET_SEQUENCE_OPTIONS)[number])
    : "Never";
}

function toSettingsData(
  row: Awaited<ReturnType<typeof ensureGstInvoiceSettings>>,
): GstInvoiceSettingsData {
  return {
    propertyGstin: row.propertyGstin,
    accommodationHsnCode: row.accommodationHsnCode,
    gstTaxPercentage: parseTaxPercentage(row.gstTaxPercentage),
    invoicePrefix: row.invoicePrefix,
    nextSequenceNumber: row.nextSequenceNumber,
    resetSequence: normalizeResetSequence(row.resetSequence),
    defaultFooter: row.defaultFooter,
    termsAndConditions: row.termsAndConditions,
    paymentTerms: row.paymentTerms,
  };
}

export async function getGstInvoiceSettings(): Promise<GstInvoiceSettingsData> {
  try {
    const row = await ensureGstInvoiceSettings();
    return toSettingsData(row);
  } catch {
    return DEFAULT_GST_INVOICE_SETTINGS;
  }
}

export async function getEffectiveGstTaxPercentage(): Promise<number> {
  const settings = await getGstInvoiceSettings();
  return settings.gstTaxPercentage;
}

export async function saveGstInvoiceSettings(
  userId: string,
  input: GstInvoiceSettingsUpdateInput,
): Promise<GstInvoiceSettingsData> {
  const access = await loadAccessContext(userId);
  const canUpdate =
    Boolean(access) &&
    (hasGlobalPermission(access!, "gst_config.update") ||
      hasGlobalPermission(access!, "invoice_settings.update"));

  if (!canUpdate) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to update GST & Invoice settings.");
  }

  const normalizedPct = parseTaxPercentage(input.gstTaxPercentage);
  const updated = await updateGstInvoiceSettings({
    propertyGstin: input.propertyGstin,
    accommodationHsnCode: input.accommodationHsnCode,
    gstTaxPercentage: normalizedPct.toFixed(2),
    invoicePrefix: input.invoicePrefix,
    nextSequenceNumber: input.nextSequenceNumber,
    resetSequence: input.resetSequence,
    defaultFooter: input.defaultFooter,
    termsAndConditions: input.termsAndConditions,
    paymentTerms: input.paymentTerms,
  });

  if (!updated) {
    throw new AppError(500, "GST_SETTINGS_SAVE_FAILED", "Could not save GST & Invoice settings.");
  }

  await writeAuditLog({
    userId,
    action: "gst_invoice_settings.updated",
    entityType: "gst_invoice_settings",
    entityId: updated.id,
    metadata: {
      gstTaxPercentage: normalizedPct,
      propertyGstin: updated.propertyGstin,
      invoicePrefix: updated.invoicePrefix,
    },
  });

  return toSettingsData(updated);
}

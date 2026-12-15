"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import type { MiscChargeRecord } from "../misc-charges/misc-charges-client";

export type BookingRoomOption = {
  key: string;
  hotelId: string;
  hotelName: string;
  roomId: string;
  roomNumber: string;
  bookingRef: string | null;
  guestName: string | null;
  label: string;
};

export type PrefilledInspectionCharge = {
  inspectionItemId: string;
  hotelId: string;
  roomId: string;
  roomNumber: string;
  guestName: string | null;
  bookingRef: string | null;
  itemName: string;
  conditionStatus: string;
  quantity: number;
  unitRate: number;
  remarks: string | null;
};

const CHARGE_CATEGORIES = [
  "Minibar Consumption",
  "Laundry",
  "Extra Bed",
  "Airport Pickup",
  "Damage / Missing Item",
  "Late Checkout",
  "Other Incidental",
] as const;

const GST_SLABS = [
  { value: 0, label: "0% GST" },
  { value: 5, label: "5% GST" },
  { value: 12, label: "12% GST" },
  { value: 18, label: "18% GST" },
] as const;

const FOLIO_STATUSES = ["Draft", "Unpaid", "Posted to Folio"] as const;

type DraftLineItem = {
  chargeCategory: string;
  quantity: number;
  unitRate: number;
  gstRate: number;
  amount: number;
  description: string;
  inspectionItemId?: string | null;
};

function computeTotal(quantity: number, unitRate: number, gstRate: number): number {
  const safeQty = Number.isFinite(quantity) ? Math.max(1, quantity) : 1;
  const safeRate = Number.isFinite(unitRate) ? Math.max(0, unitRate) : 0;
  const safeGst = Number.isFinite(gstRate) ? Math.max(0, gstRate) : 0;
  const base = safeQty * safeRate;
  return Math.round(base + (base * safeGst) / 100);
}

function parseIntSafe(raw: string, min: number, fallback: number): number {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, parsed);
}

export function AddEditMiscChargeClient({
  bookingRoomOptions,
  existingCharges,
  inspectionItems,
  chargeId,
}: {
  bookingRoomOptions: BookingRoomOption[];
  existingCharges: MiscChargeRecord[];
  inspectionItems: PrefilledInspectionCharge[];
  chargeId?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryId = chargeId ?? searchParams.get("id");
  const queryInspectionItemId = searchParams.get("inspectionItemId");
  const queryHotelId = searchParams.get("hotelId");

  const editingCharge = useMemo(
    () => (queryId ? existingCharges.find((c) => c.id === queryId) ?? null : null),
    [existingCharges, queryId],
  );

  const prefilledInspection = useMemo(
    () =>
      !editingCharge && queryInspectionItemId
        ? inspectionItems.find((i) => i.inspectionItemId === queryInspectionItemId) ?? null
        : null,
    [editingCharge, inspectionItems, queryInspectionItemId],
  );

  const isEditing = Boolean(editingCharge);

  const initialOptionKey = useMemo(() => {
    if (editingCharge) {
      const matchedBooking = bookingRoomOptions.find(
        (o) =>
          (editingCharge.bookingRef && o.bookingRef === editingCharge.bookingRef) ||
          (editingCharge.roomId && o.roomId === editingCharge.roomId),
      );
      if (matchedBooking) return matchedBooking.key;
    }
    if (prefilledInspection) {
      const matched = bookingRoomOptions.find(
        (o) => o.roomId === prefilledInspection.roomId,
      );
      if (matched) return matched.key;
    }
    return "";
  }, [bookingRoomOptions, editingCharge, prefilledInspection]);

  const [selectedKey, setSelectedKey] = useState(initialOptionKey);
  const [folioStatus, setFolioStatus] = useState<string>(
    editingCharge?.folioStatus ?? "Posted to Folio",
  );
  const [lineItems, setLineItems] = useState<DraftLineItem[]>(() => {
    if (editingCharge) {
      return [
        {
          chargeCategory: editingCharge.chargeCategory,
          quantity: editingCharge.quantity,
          unitRate: editingCharge.unitRate,
          gstRate: editingCharge.gstRate,
          amount: editingCharge.amount,
          description: editingCharge.description,
          inspectionItemId: editingCharge.inspectionItemId,
        },
      ];
    }
    if (prefilledInspection) {
      const qty = prefilledInspection.quantity;
      const rate = prefilledInspection.unitRate;
      const descParts = [
        `${prefilledInspection.itemName} (${prefilledInspection.conditionStatus})`,
        prefilledInspection.remarks,
      ].filter(Boolean);
      return [
        {
          chargeCategory: "Damage / Missing Item",
          quantity: qty,
          unitRate: rate,
          gstRate: 0,
          amount: computeTotal(qty, rate, 0),
          description: descParts.join(" — "),
          inspectionItemId: prefilledInspection.inspectionItemId,
        },
      ];
    }
    return [
      {
        chargeCategory: CHARGE_CATEGORIES[0],
        quantity: 1,
        unitRate: 0,
        gstRate: 12,
        amount: 0,
        description: "",
        inspectionItemId: null,
      },
    ];
  });

  const [defaultGstRate, setDefaultGstRate] = useState(12);
  const [submitting, setSubmitting] = useState(false);
  const [toastState, setToastState] = useState<{
    message: string;
    variant: "success" | "error";
  } | null>(null);

  useEffect(() => {
    if (!toastState) return;
    const timer = window.setTimeout(() => setToastState(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastState]);

  const filteredBookingRoomOptions = useMemo(() => {
    if (!queryHotelId || isEditing || prefilledInspection) return bookingRoomOptions;
    const byHotel = bookingRoomOptions.filter((o) => o.hotelId === queryHotelId);
    return byHotel.length > 0 ? byHotel : bookingRoomOptions;
  }, [bookingRoomOptions, queryHotelId, isEditing, prefilledInspection]);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/gst-settings", { credentials: "same-origin" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { ok?: boolean; data?: { settings?: { gstTaxPercentage?: number } } } | null) => {
        const pct = body?.data?.settings?.gstTaxPercentage;
        if (!cancelled && typeof pct === "number" && Number.isFinite(pct) && pct >= 0 && pct <= 100) {
          const rounded = Math.round(pct);
          setDefaultGstRate(rounded);
          if (!editingCharge && !prefilledInspection) {
            setLineItems((prev) =>
              prev.map((item) =>
                item.unitRate === 0 && item.amount === 0 && item.description === ""
                  ? { ...item, gstRate: rounded }
                  : item,
              ),
            );
          }
        }
      })
      .catch(() => {
        // Keep fallback 12% GST rate if settings lookup fails
      });
    return () => {
      cancelled = true;
    };
  }, [editingCharge, prefilledInspection]);

  const gstSlabOptions = useMemo(() => {
    const values = new Set<number>(GST_SLABS.map((s) => s.value));
    values.add(defaultGstRate);
    for (const item of lineItems) {
      if (Number.isFinite(item.gstRate)) values.add(item.gstRate);
    }
    return [...values]
      .sort((a, b) => a - b)
      .map((value) => ({ value, label: `${value}% GST` }));
  }, [defaultGstRate, lineItems]);

  const selectedBookingRoom = useMemo(
    () => bookingRoomOptions.find((o) => o.key === selectedKey) ?? null,
    [bookingRoomOptions, selectedKey],
  );

  const grandTotal = useMemo(
    () => lineItems.reduce((sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0), 0),
    [lineItems],
  );

  function updateLineItem(idx: number, patch: Partial<DraftLineItem>, recalc = false) {
    setLineItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        if (recalc) {
          next.amount = computeTotal(next.quantity, next.unitRate, next.gstRate);
        }
        return next;
      }),
    );
  }

  function addLineItem() {
    setLineItems((prev) => [
      ...prev,
      {
        chargeCategory: CHARGE_CATEGORIES[0],
        quantity: 1,
        unitRate: 0,
        gstRate: defaultGstRate,
        amount: 0,
        description: "",
        inspectionItemId: null,
      },
    ]);
  }

  function removeLineItem(idx: number) {
    setLineItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setToastState(null);

    if (!selectedBookingRoom) {
      setToastState({ message: "Select a booking or room.", variant: "error" });
      return;
    }

    for (let i = 0; i < lineItems.length; i += 1) {
      if (!lineItems[i].description.trim()) {
        setToastState({
          message: `Description is required for charge #${i + 1}.`,
          variant: "error",
        });
        return;
      }
      if (!Number.isFinite(lineItems[i].amount) || lineItems[i].amount <= 0) {
        setToastState({
          message: `Amount must be greater than ₹0 for charge #${i + 1}.`,
          variant: "error",
        });
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isEditing && editingCharge) {
        const item = lineItems[0];
        const response = await fetch(`/api/misc-charges/${encodeURIComponent(editingCharge.id)}`, {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId: selectedBookingRoom.hotelId,
            roomId: selectedBookingRoom.roomId,
            roomNumber: selectedBookingRoom.roomNumber,
            bookingRef: selectedBookingRoom.bookingRef,
            guestName: selectedBookingRoom.guestName,
            chargeCategory: item.chargeCategory,
            description: item.description.trim(),
            quantity: item.quantity,
            unitRate: item.unitRate,
            gstRate: item.gstRate,
            amount: item.amount,
            folioStatus,
          }),
        });
        const body = (await response.json()) as {
          ok?: boolean;
          error?: { message?: string };
        };
        if (!response.ok || !body.ok) {
          throw new Error(body.error?.message ?? "Failed to update charge.");
        }
      } else {
        const response = await fetch("/api/misc-charges", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId: selectedBookingRoom.hotelId,
            roomId: selectedBookingRoom.roomId,
            roomNumber: selectedBookingRoom.roomNumber,
            bookingRef: selectedBookingRoom.bookingRef,
            guestName: selectedBookingRoom.guestName,
            items: lineItems.map((item) => ({
              chargeCategory: item.chargeCategory,
              description: item.description.trim(),
              quantity: item.quantity,
              unitRate: item.unitRate,
              gstRate: item.gstRate,
              amount: item.amount,
              folioStatus,
              inspectionItemId: item.inspectionItemId ?? null,
            })),
          }),
        });
        const body = (await response.json()) as {
          ok?: boolean;
          error?: { message?: string };
        };
        if (!response.ok || !body.ok) {
          throw new Error(body.error?.message ?? "Failed to save charge.");
        }
      }

      setToastState({
        message: isEditing ? "Charge updated successfully." : "Charge saved successfully.",
        variant: "success",
      });
      router.push("/dashboard/misc-charges");
      router.refresh();
    } catch (err) {
      setToastState({
        message: err instanceof Error ? err.message : "Failed to save charge.",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col gap-4 p-4 sm:px-6 sm:py-4">
      <div className="sticky top-16 z-10 -mx-4 -mt-4 flex flex-col gap-2 border-b border-border bg-surface px-4 py-3 sm:-mx-6 sm:-mt-4 sm:px-6">
        <Link
          href="/dashboard/misc-charges"
          className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-on-surface-muted hover:text-primary"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          <span>Back to Miscellaneous Charges</span>
        </Link>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
              {isEditing || prefilledInspection
                ? "Edit Miscellaneous Charge"
                : "Add Miscellaneous Charge"}
            </h1>
            <p className="text-sm leading-5 text-on-surface-muted">
              Post or adjust minibar, laundry, extra bed, airport pickup, or damage charges to a guest bill.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isEditing && editingCharge ? (
              <span className="inline-flex h-10 items-center rounded-control border border-border bg-surface-muted px-3 text-xs font-medium text-on-surface">
                #{editingCharge.chargeCode}
              </span>
            ) : null}
            <Button href="/dashboard/misc-charges" variant="secondary" size="md">
              Cancel
            </Button>
            <PermissionGate
              permission={
                isEditing
                  ? ["misc_charges.update", "room_operations_audits.update"]
                  : ["misc_charges.create", "room_operations_audits.create"]
              }
              hotelId={selectedBookingRoom?.hotelId || undefined}
            >
              <Button
                type="submit"
                form="misc-charge-form"
                variant="primary"
                size="md"
                disabled={submitting}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                <span>{submitting ? "Saving..." : "Save Charge"}</span>
              </Button>
            </PermissionGate>
          </div>
        </div>
      </div>

      <form
        id="misc-charge-form"
        onSubmit={onSubmit}
        className="flex flex-col gap-4 rounded-card border border-border bg-surface-card p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div>
            <h2 className="text-[18px] leading-6 font-semibold tracking-[-0.2px] text-on-surface">
              Charge Details
            </h2>
            <p className="mt-0.5 text-xs text-on-surface-muted">
              Automatically linked to the guest&apos;s active room bill.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-info-container px-3 py-1 text-xs font-medium text-on-info-container">
            {folioStatus === "Posted to Folio" ? "Added to Bill" : folioStatus}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="mc-booking-room" className="text-[13px] leading-[18px] font-medium text-on-surface">
              Booking / Room <span className="text-error">*</span>
            </label>
            <Select
              id="mc-booking-room"
              value={selectedKey}
              onChange={(e) => setSelectedKey(e.target.value)}
              wrapperClassName="relative flex w-full items-center"
              className="w-full"
            >
              <option value="">Select booking or room</option>
              {filteredBookingRoomOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="mc-folio-status" className="text-[13px] leading-[18px] font-medium text-on-surface">
              Billing Status
            </label>
            <Select
              id="mc-folio-status"
              value={folioStatus}
              onChange={(e) => setFolioStatus(e.target.value)}
              wrapperClassName="relative flex w-full items-center"
              className="w-full"
            >
              {FOLIO_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status === "Posted to Folio" ? "Added to Bill" : status}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {lineItems.map((item, idx) => (
            <div
              key={idx}
              className="flex flex-col gap-3 rounded-control border border-border bg-surface/40 p-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-on-surface-muted">
                  Charge Item #{idx + 1}
                </span>
                {!isEditing && lineItems.length > 1 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeLineItem(idx)}
                    className="h-7 px-2 text-xs text-error hover:bg-error-container/40 hover:text-error"
                  >
                    Remove
                  </Button>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                <div className="flex flex-col gap-1.5 lg:col-span-2">
                  <label htmlFor={`mc-category-${idx}`} className="text-[13px] leading-[18px] font-medium text-on-surface">
                    Charge Category
                  </label>
                  <Select
                    id={`mc-category-${idx}`}
                    value={item.chargeCategory}
                    onChange={(e) =>
                      updateLineItem(idx, { chargeCategory: e.target.value })
                    }
                    wrapperClassName="relative flex w-full items-center"
                    className="w-full"
                  >
                    {CHARGE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`mc-qty-${idx}`} className="text-[13px] leading-[18px] font-medium text-on-surface">
                    Quantity
                  </label>
                  <input
                    id={`mc-qty-${idx}`}
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) =>
                      updateLineItem(
                        idx,
                        { quantity: parseIntSafe(e.target.value, 1, 1) },
                        true,
                      )
                    }
                    className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`mc-rate-${idx}`} className="text-[13px] leading-[18px] font-medium text-on-surface">
                    Unit Rate (₹)
                  </label>
                  <input
                    id={`mc-rate-${idx}`}
                    type="number"
                    min={0}
                    value={item.unitRate}
                    onChange={(e) =>
                      updateLineItem(
                        idx,
                        { unitRate: parseIntSafe(e.target.value, 0, 0) },
                        true,
                      )
                    }
                    className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`mc-gst-${idx}`} className="text-[13px] leading-[18px] font-medium text-on-surface">
                    GST Slab
                  </label>
                  <Select
                    id={`mc-gst-${idx}`}
                    value={String(item.gstRate)}
                    onChange={(e) =>
                      updateLineItem(
                        idx,
                        { gstRate: parseIntSafe(e.target.value, 0, defaultGstRate) },
                        true,
                      )
                    }
                    wrapperClassName="relative flex w-full items-center"
                    className="w-full"
                  >
                    {gstSlabOptions.map((slab) => (
                      <option key={slab.value} value={String(slab.value)}>
                        {slab.label}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`mc-amount-${idx}`} className="text-[13px] leading-[18px] font-medium text-on-surface">
                    Amount (₹)
                  </label>
                  <input
                    id={`mc-amount-${idx}`}
                    type="number"
                    min={0}
                    value={item.amount}
                    onChange={(e) =>
                      updateLineItem(idx, {
                        amount: parseIntSafe(e.target.value, 0, 0),
                      })
                    }
                    className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm font-medium text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5 lg:col-span-2">
                  <label htmlFor={`mc-desc-${idx}`} className="text-[13px] leading-[18px] font-medium text-on-surface">
                    Description / Itemized Note
                  </label>
                  <input
                    id={`mc-desc-${idx}`}
                    type="text"
                    required
                    maxLength={400}
                    value={item.description}
                    onChange={(e) =>
                      updateLineItem(idx, { description: e.target.value })
                    }
                    placeholder="e.g. 2x Sparkling Water, 1x Cold Brew, 1x Cashew Tin"
                    className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          ))}

          {!isEditing ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={addLineItem}
              >
                <span>+ Add Another Charge</span>
              </Button>
              <span className="text-sm font-semibold text-on-surface tabular-nums">
                Total: ₹{grandTotal.toLocaleString("en-IN")}
              </span>
            </div>
          ) : null}
        </div>
      </form>

      {toastState ? (
        <Toast
          message={toastState.message}
          variant={toastState.variant}
          onDismiss={() => setToastState(null)}
        />
      ) : null}
    </main>
  );
}

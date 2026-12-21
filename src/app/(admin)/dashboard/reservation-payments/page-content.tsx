"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { PaymentCategoryFields } from "@/components/ui/payment-category-fields";
import { type PaymentCategory } from "@/lib/payments/payment-tax";

type ReservationSummaryDto = {
  id: string;
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  hotelId: string;
  hotelName: string;
  roomNumber: string;
  categoryName: string;
  checkInDate: string;
  checkOutDate: string;
  totalPayable: number;
  advanceAmount: number;
  dueAmount: number;
  paymentLabel: string;
  paymentTone: "success" | "warning" | "muted";
  status: "confirmed" | "checked_in" | "checked_out" | "cancelled";
  statusLabel: string;
  statusTone: "success" | "info" | "warning" | "muted" | "error";
};

type PaymentTransactionDto = {
  id: string;
  amount: number;
  method: string;
  status: string;
  providerReference: string | null;
  receivedBy: string | null;
  createdAt: string;
};

type PaymentMethodValue = "upi" | "debit_card" | "credit_card" | "cash";

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(amount);
}

function formatDateDisplay(iso: string): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatMethodLabel(method: string): string {
  switch (method) {
    case "upi":
      return "UPI";
    case "debit_card":
      return "Debit Card (EDC)";
    case "credit_card":
      return "Credit Card (EDC)";
    case "cash":
      return "Cash";
    default:
      return method.replace(/_/g, " ");
  }
}

export function ReservationPaymentsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reservationId = searchParams.get("id") ?? "";

  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [reservation, setReservation] = useState<ReservationSummaryDto | null>(null);
  const [payments, setPayments] = useState<PaymentTransactionDto[]>([]);

  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethodValue>("upi");
  const [paymentCategory, setPaymentCategory] = useState<PaymentCategory>("online");
  const [gstApplicable, setGstApplicable] = useState(true);
  const [taxExemptionReason, setTaxExemptionReason] = useState("");
  const [payRef, setPayRef] = useState("");
  const [payStaff, setPayStaff] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);

  const [toast, setToast] = useState<{ message: string; variant: "success" | "error" } | null>(
    null,
  );

  const showToast = useCallback((message: string, variant: "success" | "error" = "success") => {
    setToast({ message, variant });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadData = useCallback(async () => {
    if (!reservationId) {
      setLoading(false);
      setErrorBanner("No reservation specified. Return to All Reservations and select a booking.");
      return;
    }

    setLoading(true);
    setErrorBanner(null);
    try {
      const resDetail = await fetch(
        `/api/reservations/${encodeURIComponent(reservationId)}`,
        { credentials: "same-origin", cache: "no-store" },
      );
      if (resDetail.status === 401) {
        router.replace("/login");
        return;
      }
      const detailBody = (await resDetail.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: { reservation?: ReservationSummaryDto };
        error?: { message?: string };
      };
      if (!resDetail.ok || !detailBody.ok || !detailBody.data?.reservation) {
        throw new Error(detailBody.error?.message || "Unable to load reservation details.");
      }

      const booking = detailBody.data.reservation;
      setReservation(booking);
      setPayAmount(booking.dueAmount > 0 ? String(booking.dueAmount) : "");

      const resPay = await fetch(
        `/api/payments?bookingCode=${encodeURIComponent(booking.bookingCode)}`,
        { credentials: "same-origin", cache: "no-store" },
      );
      const payBody = (await resPay.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: { payments?: PaymentTransactionDto[] };
      };
      setPayments(resPay.ok && payBody.ok && Array.isArray(payBody.data?.payments) ? payBody.data.payments : []);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Failed to load payment details.");
    } finally {
      setLoading(false);
    }
  }, [reservationId, router]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      return loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  async function handleRecordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reservation || savingPayment) return;

    const amount = Number(payAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("Enter a payment amount greater than zero.", "error");
      return;
    }

    setSavingPayment(true);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: reservation.hotelId,
          bookingCode: reservation.bookingCode,
          guestName: reservation.guestName,
          paymentType: payMethod === "cash" ? "payment" : "edc",
          paymentCategory,
          gstApplicable,
          taxExemptionReason: !gstApplicable ? taxExemptionReason.trim() || null : null,
          method: payMethod,
          flow: payMethod === "cash" ? "counter" : "terminal",
          amount,
          status: "succeeded",
          providerReference: payRef.trim() || undefined,
          receivedBy: payStaff.trim() || undefined,
          notes: "Reservation payment",
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: { message?: string };
      };
      if (!res.ok || !body.ok) {
        throw new Error(body.error?.message || "Unable to record payment.");
      }

      showToast(
        `Recorded ₹${formatInr(amount)} for ${reservation.bookingCode} (${reservation.guestName}).`,
        "success",
      );
      setPayRef("");
      setPayStaff("");
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Unable to record payment.", "error");
    } finally {
      setSavingPayment(false);
    }
  }

  const paidPercent =
    reservation && reservation.totalPayable > 0
      ? Math.min(100, Math.round((reservation.advanceAmount / reservation.totalPayable) * 100))
      : 0;

  return (
    <main className="flex-1 p-gutter-md sm:p-gutter-xl flex flex-col gap-gutter-xl w-full">
      {/* Sticky Header */}
      <div className="sticky top-16 z-10 -mx-gutter-md sm:-mx-gutter-xl -mt-gutter-md sm:-mt-gutter-xl flex flex-col gap-gutter-sm border-b border-border bg-surface/95 px-gutter-md sm:px-gutter-xl py-gutter-md backdrop-blur-sm">
        <Link
          href="/dashboard/all-reservations"
          prefetch={false}
          className="group inline-flex items-center gap-gutter-xs text-on-surface-muted hover:text-primary transition-colors duration-200 w-fit"
        >
          <svg
            className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          <span data-design-text-token="label-md" className="font-label text-label-md">
            Back to All Reservations
          </span>
        </Link>

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <h1
                data-design-text-token="page-title"
                className="font-title text-page-title text-on-surface"
              >
                Reservation Payments
              </h1>
              {reservation ? (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-muted border border-border font-label text-supporting-sm text-on-surface tabular-nums">
                  {reservation.bookingCode}
                </span>
              ) : null}
              {reservation ? (
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-supporting text-supporting-sm ${
                    reservation.dueAmount <= 0
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full ${
                      reservation.dueAmount <= 0 ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                  />
                  {reservation.paymentLabel}
                </span>
              ) : null}
            </div>
            <p
              data-design-text-token="body-md"
              className="font-body text-body-md text-on-surface-muted"
            >
              {reservation
                ? `${reservation.guestName} · ${reservation.hotelName} · Room ${reservation.roomNumber} (${reservation.categoryName}) · ${formatDateDisplay(reservation.checkInDate)} → ${formatDateDisplay(reservation.checkOutDate)}`
                : "View recorded payment history and collect balance payments."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            {reservation ? (
              <PermissionGate
                permission={["all_reservations.update", "reservations_check_in.update"]}
                hotelId={reservation.hotelId}
              >
                <Button
                  variant="secondary"
                  href={`/dashboard/edit-reservation?id=${encodeURIComponent(reservation.id)}`}
                >
                  Edit Reservation
                </Button>
              </PermissionGate>
            ) : null}
            <Button variant="secondary" href="/dashboard/all-reservations">
              All Reservations
            </Button>
          </div>
        </div>
      </div>

      {errorBanner ? (
        <div
          role="alert"
          className="rounded-control border border-red-200 border-l-4 border-l-red-600 bg-red-50 px-gutter-lg py-gutter-md text-body-md text-red-900 flex items-center justify-between gap-gutter-md"
        >
          <span>{errorBanner}</span>
          {reservationId ? (
            <Button variant="secondary" size="sm" onClick={() => void loadData()}>
              Retry
            </Button>
          ) : null}
        </div>
      ) : null}

      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col items-center justify-center gap-gutter-md min-h-[320px]"
        >
          <span
            aria-hidden="true"
            className="h-8 w-8 rounded-full border-2 border-border border-t-[var(--color-primary)] animate-spin"
          />
          <p className="font-body text-body-md text-on-surface-muted">
            Loading reservation payments...
          </p>
        </div>
      ) : reservation ? (
        <>
          {/* Summary KPI Strip */}
          <section
            aria-label="Payment Summary"
            className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-lg"
          >
            <article className="bg-surface-card border border-border rounded-card p-gutter-lg shadow-xs flex flex-col gap-1">
              <span className="font-supporting text-supporting-sm text-on-surface-muted">
                Total Tariff
              </span>
              <span className="font-kpi text-kpi-value text-on-surface tabular-nums">
                ₹{formatInr(reservation.totalPayable)}
              </span>
              <span className="font-supporting text-supporting-sm text-on-surface-muted">
                Status: {reservation.statusLabel}
              </span>
            </article>

            <article className="bg-surface-card border border-border rounded-card p-gutter-lg shadow-xs flex flex-col gap-1">
              <span className="font-supporting text-supporting-sm text-on-surface-muted">
                Total Paid
              </span>
              <span className="font-kpi text-kpi-value text-emerald-700 tabular-nums">
                ₹{formatInr(reservation.advanceAmount)}
              </span>
              <div className="mt-1 flex items-center gap-2">
                <div className="h-1.5 flex-1 rounded-full bg-surface-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${paidPercent}%` }}
                  />
                </div>
                <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                  {paidPercent}%
                </span>
              </div>
            </article>

            <article className="bg-surface-card border border-border rounded-card p-gutter-lg shadow-xs flex flex-col gap-1">
              <span className="font-supporting text-supporting-sm text-on-surface-muted">
                Balance Due
              </span>
              <span
                className={`font-kpi text-kpi-value tabular-nums ${
                  reservation.dueAmount > 0 ? "text-amber-700" : "text-emerald-700"
                }`}
              >
                ₹{formatInr(reservation.dueAmount)}
              </span>
              <span className="font-supporting text-supporting-sm text-on-surface-muted">
                {reservation.dueAmount > 0 ? "Pending collection" : "Fully settled"}
              </span>
            </article>
          </section>

          {/* 2-Column Content: Payment History + Record Payment */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            {/* Payment History */}
            <section
              aria-label="Recorded Payment History"
              className="lg:col-span-7 bg-surface-card border border-border rounded-card shadow-xs overflow-hidden"
            >
              <div className="px-gutter-lg sm:px-gutter-xl py-gutter-lg border-b border-border flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-section text-section-heading text-on-surface">
                    Recorded Payment History
                  </h2>
                  <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                    {payments.length > 0
                      ? `${payments.length} recorded ${payments.length === 1 ? "transaction" : "transactions"}`
                      : "All counter, UPI, and EDC payments for this booking."}
                  </p>
                </div>
              </div>

              {payments.length === 0 ? (
                <div className="px-gutter-xl py-12 text-center flex flex-col items-center gap-2">
                  <div className="w-10 h-10 rounded-full bg-surface-muted flex items-center justify-center text-on-surface-muted">
                    <svg
                      className="w-5 h-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect width="20" height="14" x="2" y="5" rx="2" />
                      <line x1="2" x2="22" y1="10" y2="10" />
                    </svg>
                  </div>
                  <p className="font-label text-label-md text-on-surface">
                    No separate payment transactions recorded yet
                  </p>
                  <p className="font-body text-body-md text-on-surface-muted max-w-md">
                    {reservation.advanceAmount > 0
                      ? `Initial booking advance of ₹${formatInr(reservation.advanceAmount)} was recorded at booking time.`
                      : "Use the form on the right to record a payment against this reservation."}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-surface/80 border-b border-border">
                      <tr>
                        <th className="py-3 px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                          Date
                        </th>
                        <th className="py-3 px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                          Method
                        </th>
                        <th className="py-3 px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                          Amount
                        </th>
                        <th className="py-3 px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                          Status
                        </th>
                        <th className="py-3 px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                          Reference / Staff
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/80">
                      {payments.map((p) => (
                        <tr
                          key={p.id}
                          className="transition-colors duration-150 hover:bg-surface/75"
                        >
                          <td className="py-3.5 px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap tabular-nums">
                            {formatDateDisplay(p.createdAt)}
                          </td>
                          <td className="py-3.5 px-gutter-lg font-label text-label-md text-on-surface whitespace-nowrap">
                            {formatMethodLabel(p.method)}
                          </td>
                          <td className="py-3.5 px-gutter-lg font-label text-label-md text-on-surface whitespace-nowrap tabular-nums">
                            ₹{formatInr(p.amount)}
                          </td>
                          <td className="py-3.5 px-gutter-lg whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-supporting text-supporting-sm capitalize ${
                                p.status === "succeeded"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : p.status === "failed"
                                    ? "bg-red-50 text-red-700 border-red-200"
                                    : "bg-amber-50 text-amber-800 border-amber-200"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`w-1.5 h-1.5 rounded-full ${
                                  p.status === "succeeded"
                                    ? "bg-emerald-500"
                                    : p.status === "failed"
                                      ? "bg-red-500"
                                      : "bg-amber-500"
                                }`}
                              />
                              {p.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                            {p.providerReference ?? "—"}
                            {p.receivedBy ? ` · ${p.receivedBy}` : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Record Additional Payment */}
            <section
              aria-label="Record Payment"
              className="lg:col-span-5 bg-surface-card border border-border rounded-card shadow-xs p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg lg:sticky lg:top-40"
            >
              <div className="pb-gutter-md border-b border-border">
                <h2 className="font-section text-section-heading text-on-surface">
                  Record Additional Payment
                </h2>
                <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                  Log a UPI, EDC card, or counter cash collection for this reservation.
                </p>
              </div>

              {reservation.status === "cancelled" ? (
                <div className="rounded-control border border-border bg-surface p-gutter-md text-body-md text-on-surface-muted">
                  Payments cannot be recorded for a cancelled reservation.
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleRecordPayment(e)}
                  className="flex flex-col gap-gutter-md"
                >
                  <PaymentCategoryFields
                    idPrefix="res-pay"
                    compact
                    paymentCategory={paymentCategory}
                    gstApplicable={gstApplicable}
                    taxExemptionReason={taxExemptionReason}
                    onPaymentCategoryChange={setPaymentCategory}
                    onGstApplicableChange={setGstApplicable}
                    onTaxExemptionReasonChange={setTaxExemptionReason}
                  />
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="pay-amount"
                        className="font-label text-label-md text-on-surface"
                      >
                        Amount (₹) <span className="text-error">*</span>
                      </label>
                      {reservation.dueAmount > 0 ? (
                        <button
                          type="button"
                          onClick={() => setPayAmount(String(reservation.dueAmount))}
                          className="font-supporting text-supporting-sm text-primary hover:underline cursor-pointer"
                        >
                          Fill due (₹{formatInr(reservation.dueAmount)})
                        </button>
                      ) : null}
                    </div>
                    <input
                      id="pay-amount"
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      placeholder="Enter payment amount (₹)"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="pay-method"
                      className="font-label text-label-md text-on-surface"
                    >
                      Payment Method <span className="text-error">*</span>
                    </label>
                    <Select
                      id="pay-method"
                      aria-label="Payment Method"
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as PaymentMethodValue)}
                      wrapperClassName="relative flex w-full items-center"
                      className="w-full"
                    >
                      <option value="upi">UPI</option>
                      <option value="debit_card">Debit Card (EDC)</option>
                      <option value="credit_card">Credit Card (EDC)</option>
                      <option value="cash">Cash</option>
                    </Select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="pay-ref"
                      className="font-label text-label-md text-on-surface"
                    >
                      UTR / RRN / Reference
                    </label>
                    <input
                      id="pay-ref"
                      type="text"
                      placeholder="Enter UTR, RRN, or receipt reference (optional)"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="pay-staff"
                      className="font-label text-label-md text-on-surface"
                    >
                      Received By Staff
                    </label>
                    <input
                      id="pay-staff"
                      type="text"
                      placeholder="Enter staff name (optional)"
                      value={payStaff}
                      onChange={(e) => setPayStaff(e.target.value)}
                      className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div className="pt-2">
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={savingPayment}
                      className="w-full"
                    >
                      <svg
                        className="w-4 h-4"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                      <span>{savingPayment ? "Recording..." : "Record Payment"}</span>
                    </Button>
                  </div>
                </form>
              )}
            </section>
          </div>
        </>
      ) : null}

      {toast ? (
        <Toast
          message={toast.message}
          variant={toast.variant}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </main>
  );
}

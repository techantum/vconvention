"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";

type CheckoutReservation = {
  id: string;
  bookingCode: string;
  guestName: string;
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
  status: string;
};

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function CheckoutsContent() {
  const [rows, setRows] = useState<CheckoutReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [folioFilter, setFolioFilter] = useState<"all" | "pending" | "settled">("all");

  const dialogRef = useRef<HTMLDialogElement>(null);
  const [activeTarget, setActiveTarget] = useState<CheckoutReservation | null>(null);
  const [collectAmount, setCollectAmount] = useState("");
  const [method, setMethod] = useState<"upi" | "debit_card" | "credit_card" | "cash">("upi");
  const [reference, setReference] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadDepartures = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/reservations?status=checked-in", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const body = (await response.json()) as {
        ok?: boolean;
        data?: { reservations: CheckoutReservation[] };
        error?: { message?: string };
      };
      if (!response.ok || !body.ok || !body.data) {
        throw new Error(body.error?.message || "Unable to load active check-ins for checkout.");
      }
      setRows(body.data.reservations);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load checkout records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/reservations?status=checked-in", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (response) => {
        const body = (await response.json()) as {
          ok?: boolean;
          data?: { reservations: CheckoutReservation[] };
          error?: { message?: string };
        };
        if (!response.ok || !body.ok || !body.data) {
          throw new Error(body.error?.message || "Unable to load active check-ins for checkout.");
        }
        if (active) {
          setRows(body.data.reservations);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to load checkout records.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesQuery =
        !query ||
        `${row.bookingCode} ${row.guestName} ${row.roomNumber} ${row.hotelName}`
          .toLowerCase()
          .includes(query);
      if (!matchesQuery) return false;
      if (folioFilter === "pending") return row.dueAmount > 0.01;
      if (folioFilter === "settled") return row.dueAmount <= 0.01;
      return true;
    });
  }, [rows, search, folioFilter]);

  function openSettleDialog(row: CheckoutReservation) {
    setActiveTarget(row);
    setCollectAmount(row.dueAmount > 0 ? String(row.dueAmount) : "0");
    setMethod("upi");
    setReference("");
    setReceivedBy("");
    setError(null);
    dialogRef.current?.showModal();
  }

  async function completeCheckout(reservationId: string) {
    const response = await fetch(`/api/reservations/${encodeURIComponent(reservationId)}`, {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "checked-out" }),
    });
    const body = (await response.json()) as { ok?: boolean; error?: { message?: string } };
    if (!response.ok || !body.ok) {
      throw new Error(body.error?.message || "Unable to complete checkout.");
    }
  }

  async function handleSettleAndCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeTarget) return;

    const amount = Number(collectAmount || "0");
    if (!Number.isFinite(amount) || amount < 0) {
      setError("Enter a valid payment amount.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (amount > 0) {
        const payRes = await fetch("/api/payments", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId: activeTarget.hotelId,
            bookingCode: activeTarget.bookingCode,
            guestName: activeTarget.guestName,
            paymentType: method === "cash" ? "payment" : "edc",
            method,
            flow: method === "cash" ? "counter" : "terminal",
            amount,
            status: "succeeded",
            providerReference: reference.trim() || undefined,
            receivedBy: receivedBy.trim() || undefined,
            notes: "Checkout balance settlement",
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        const payBody = (await payRes.json()) as { ok?: boolean; error?: { message?: string } };
        if (!payRes.ok || !payBody.ok) {
          throw new Error(payBody.error?.message || "Unable to record checkout payment.");
        }
      }

      await completeCheckout(activeTarget.id);
      dialogRef.current?.close();
      setNotice(`Checked out ${activeTarget.guestName} (${activeTarget.bookingCode}).`);
      await loadDepartures();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to settle and checkout.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDirectCheckout(row: CheckoutReservation) {
    setSubmitting(true);
    setError(null);
    try {
      await completeCheckout(row.id);
      setNotice(`Checked out ${row.guestName} (${row.bookingCode}).`);
      await loadDepartures();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to complete checkout.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1 data-design-text-token="page-title" className="font-title text-page-title text-on-surface">
            Checkouts
          </h1>
          <p data-design-text-token="body-md" className="font-body text-body-md text-on-surface-muted">
            Live checked-in stays ready for folio balance settlement and checkout.
          </p>
        </div>
        <Link
          href="/dashboard/invoices"
          className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted"
        >
          <span data-design-text-token="label-md" className="font-label text-label-md">
            View Invoices
          </span>
        </Link>
      </div>

      {notice ? (
        <p role="status" className="rounded-control bg-success-container px-gutter-lg py-gutter-md text-sm text-on-success-container">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-control bg-error-container px-gutter-lg py-gutter-md text-sm text-on-error-container">
          {error}
        </p>
      ) : null}

      <section
        aria-label="Active Stays for Checkout"
        className="bg-surface-card border border-border rounded-card overflow-hidden"
      >
        <div className="p-gutter-xl border-b border-border flex flex-wrap items-center justify-between gap-gutter-md">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search guest, booking code, or room..."
            className="h-10 w-full sm:w-72 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md"
          />
          <select
            aria-label="Filter by Folio Status"
            value={folioFilter}
            onChange={(e) => setFolioFilter(e.target.value as "all" | "pending" | "settled")}
            className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md"
          >
            <option value="all">All Folio Statuses</option>
            <option value="pending">Pending Balance</option>
            <option value="settled">Settled</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface border-b border-border">
              <tr>
                {["Room", "Guest / Booking", "Checkout Date", "Paid / Total", "Balance Due", "Action"].map(
                  (col) => (
                    <th
                      key={col}
                      scope="col"
                      className={`py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap ${
                        col === "Action" ? "text-right" : ""
                      }`}
                    >
                      {col}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-gutter-lg py-8 text-center text-sm text-on-surface-muted">
                    Loading active check-ins...
                  </td>
                </tr>
              ) : filteredRows.length > 0 ? (
                filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-surface">
                    <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary whitespace-nowrap">
                      {row.roomNumber} · {row.categoryName}
                    </td>
                    <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                      <p className="font-label text-label-md text-on-surface">{row.guestName}</p>
                      <p className="text-xs text-on-surface-muted">
                        {row.bookingCode} · {row.hotelName}
                      </p>
                    </td>
                    <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                      {row.checkOutDate}
                    </td>
                    <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                      {INR.format(row.advanceAmount)} / {INR.format(row.totalPayable)}
                    </td>
                    <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
                          row.dueAmount > 0.01
                            ? "bg-warning-container text-on-warning-container"
                            : "bg-success-container text-on-success-container"
                        }`}
                      >
                        {row.dueAmount > 0.01 ? `${INR.format(row.dueAmount)} Due` : "Settled"}
                      </span>
                    </td>
                    <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                      {row.dueAmount > 0.01 ? (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => openSettleDialog(row)}
                          className="h-8 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover text-xs font-medium disabled:opacity-50"
                        >
                          Settle & Checkout
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleDirectCheckout(row)}
                          className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted text-xs font-medium disabled:opacity-50"
                        >
                          Complete Checkout
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-gutter-lg py-8 text-center text-sm text-on-surface-muted">
                    No checked-in guests match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <dialog
        ref={dialogRef}
        className="m-auto w-full max-w-md rounded-card border border-border bg-surface-card p-gutter-xl shadow-lg backdrop:bg-black/40"
      >
        <form onSubmit={handleSettleAndCheckout} className="flex flex-col gap-gutter-lg">
          <h2 className="font-section text-section-heading text-on-surface">
            Settle Balance & Checkout
          </h2>
          {activeTarget ? (
            <p className="text-sm text-on-surface-muted">
              {activeTarget.guestName} ({activeTarget.bookingCode}) · Balance due:{" "}
              <strong>{INR.format(activeTarget.dueAmount)}</strong>
            </p>
          ) : null}
          <label className="flex flex-col gap-1 text-sm font-medium text-on-surface">
            Collection Amount (₹)
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={collectAmount}
              onChange={(e) => setCollectAmount(e.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-on-surface">
            Payment Method
            <select
              value={method}
              onChange={(e) =>
                setMethod(e.target.value as "upi" | "debit_card" | "credit_card" | "cash")
              }
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm"
            >
              <option value="upi">UPI</option>
              <option value="debit_card">Debit Card (EDC)</option>
              <option value="credit_card">Credit Card (EDC)</option>
              <option value="cash">Cash</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-on-surface">
            Reference / UTR / RRN (Optional)
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-on-surface">
            Received By Staff (Optional)
            <input
              type="text"
              value={receivedBy}
              onChange={(e) => setReceivedBy(e.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm"
            />
          </label>
          <div className="flex justify-end gap-gutter-md">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="h-10 px-4 rounded-control border border-border bg-surface-card text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-4 rounded-control bg-primary text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-50"
            >
              {submitting ? "Processing..." : "Confirm Payment & Checkout"}
            </button>
          </div>
        </form>
      </dialog>
    </main>
  );
}

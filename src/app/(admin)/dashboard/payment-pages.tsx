import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { listAuthorizedHotels } from "@/server/services/hotel-service";
import {
  listPersistedCashCollections,
  listPersistedPayments,
} from "@/server/services/payment-service";
import { listReservationsWorkspace } from "@/server/services/reservation-service";
import { CashCollectionsClient } from "./cash-collections-client";
import { InvoiceFolioButton, type InvoiceFolioData } from "./invoice-folio-button";
import { RecordPaymentForm } from "./record-payment/record-payment-form";
import { PaymentTransactionsTable } from "./payment-transactions-table";

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function formatInrDate(value: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

function paymentModeLabel(mode: string) {
  if (mode === "upi") return "UPI";
  if (mode === "debit_card") return "Debit Card (EDC)";
  if (mode === "credit_card") return "Credit Card (EDC)";
  if (mode === "edc" || mode === "card") return "Card / EDC";
  if (mode === "cash") return "Cash";
  return "Pay Later";
}

function paymentStatusLabel(status: string) {
  if (status === "succeeded") return "Captured";
  if (status === "pending") return "Pending";
  if (status === "failed") return "Failed";
  if (status === "cancelled") return "Cancelled";
  if (status === "refunded") return "Refunded";
  return status;
}

async function loadLivePaymentReservations() {
  const session = await requireSession(await headers());
  const data = await listReservationsWorkspace(session.user.id, {
    hotelId: "all",
    source: "all",
    status: "all",
  });
  return data.reservations;
}

export type PaymentPage =
  | "transactions"
  | "edc"
  | "cash"
  | "invoices"
  // | "outstanding"
  | "reports"
  | "payment-config"
  | "record-payment"
  | "edit-invoice"
  | "generate-invoice"
  | "invoice-settings"
  | "gst-config"
  | "gst-reports";

const controlClass =
  "h-10 rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
const buttonClass =
  "inline-flex h-10 items-center justify-center rounded-control bg-primary px-gutter-lg font-label text-label-md text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";
const secondaryButtonClass =
  "inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-gutter-lg font-label text-label-md text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

function PageFrame({
  title,
  description,
  action,
  showPreviewNotice = true,
  beforeHeader,
  children,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  showPreviewNotice?: boolean;
  beforeHeader?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="flex-1 p-gutter-xl">
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-gutter-xl">
        {beforeHeader}
        <header className="flex flex-col gap-gutter-lg sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-title text-page-title text-on-surface">{title}</h1>
            <p className="max-w-3xl font-body text-body-md text-on-surface-muted">{description}</p>
          </div>
          {action}
        </header>
        {showPreviewNotice ? (
          <p className="rounded-control border border-info/20 bg-info-container px-gutter-lg py-gutter-md font-supporting text-supporting-sm text-on-info-container">
            Preview only. Development/test submissions are simulated in memory; no provider is
            contacted and no real payment is recorded.
          </p>
        ) : null}
        {children}
      </div>
    </main>
  );
}

function StatCards({ items }: { items: { label: string; value: string; detail?: string }[] }) {
  return (
    <section aria-label="Summary" className="grid gap-gutter-lg sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <article
          key={item.label}
          className="rounded-card border border-border bg-surface-card p-gutter-xl"
        >
          <p className="font-supporting text-supporting-sm text-on-surface-muted">{item.label}</p>
          <p className="mt-gutter-sm font-kpi text-kpi-value text-on-surface">{item.value}</p>
          {item.detail ? (
            <p className="mt-gutter-xs font-supporting text-supporting-sm text-on-surface-muted">
              {item.detail}
            </p>
          ) : null}
        </article>
      ))}
    </section>
  );
}

function FilterBar({ filters }: { filters: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-gutter-md">
      <label className="sr-only" htmlFor="table-search">
        Search this list
      </label>
      <input
        id="table-search"
        className={`${controlClass} min-w-56 flex-1`}
        placeholder="Search..."
      />
      {filters.map((filter) => (
        <label key={filter}>
          <span className="sr-only">{filter}</span>
          <select className={controlClass} defaultValue="all" aria-label={filter}>
            <option value="all">All {filter}</option>
            <option value="today">Today</option>
            <option value="month">This month</option>
          </select>
        </label>
      ))}
    </div>
  );
}

function DataTable({
  title,
  columns,
  rows,
  emptyMessage,
}: {
  title?: string;
  columns: string[];
  rows: string[][];
  emptyMessage?: string;
}) {
  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface-card">
      {title ? (
        <div className="border-b border-border px-gutter-xl py-gutter-lg">
          <h2 className="font-section text-section-heading text-on-surface">{title}</h2>
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead className="border-b border-border bg-surface">
            <tr>
              {columns.map((column) => (
                <th
                  key={column}
                  scope="col"
                  className={`whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface-muted ${
                    column === "Amount" || column === "Action" ? "text-right" : ""
                  }`}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length ? (
              rows.map((row, rowIndex) => (
                <tr key={`${row[0]}-${rowIndex}`} className="hover:bg-surface">
                  {row.map((cell, cellIndex) => (
                    <td
                      key={`${cell}-${cellIndex}`}
                      className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface"
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-gutter-lg py-section text-center font-body text-body-md text-on-surface-muted"
                >
                  {emptyMessage ?? "No records to display."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ListScreen({
  title,
  description,
  action,
  stats,
  filters,
  columns,
  rows,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  stats?: { label: string; value: string; detail?: string }[];
  filters: string[];
  columns: string[];
  rows: string[][];
}) {
  return (
    <PageFrame title={title} description={description} action={action}>
      {stats ? <StatCards items={stats} /> : null}
      <section className="rounded-card border border-border bg-surface-card p-gutter-lg">
        <FilterBar filters={filters} />
      </section>
      <DataTable columns={columns} rows={rows} />
    </PageFrame>
  );
}

function FormField({
  label,
  value,
  type = "text",
  hint,
}: {
  label: string;
  value?: string;
  type?: React.HTMLInputTypeAttribute;
  hint?: string;
}) {
  return (
    <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
      {label}
      <input className={controlClass} type={type} defaultValue={value} />
      {hint ? (
        <span className="font-supporting text-supporting-sm text-on-surface-muted">{hint}</span>
      ) : null}
    </label>
  );
}

function FormSelect({
  label,
  options,
  placeholder,
}: {
  label: string;
  options: string[];
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
      {label}
      <select className={controlClass} defaultValue={placeholder ? "" : options[0]}>
        {placeholder ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-gutter-lg">
      <h2 className="border-b border-border pb-gutter-md font-section text-section-heading text-on-surface">
        {title}
      </h2>
      <div className="grid gap-gutter-lg md:grid-cols-2">{children}</div>
    </section>
  );
}

function FormCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <PageFrame title={title} description={description}>
      <div className="max-w-5xl rounded-card border border-border bg-surface-card p-gutter-xl">
        <div className="flex flex-col gap-gutter-xl">{children}</div>
      </div>
    </PageFrame>
  );
}

async function PaymentTransactionsPage() {
  const session = await requireSession(await headers());
  const [persisted, reservationData] = await Promise.all([
    listPersistedPayments(session.user.id).catch(() => []),
    listReservationsWorkspace(session.user.id, {
      hotelId: "all",
      source: "all",
      status: "all",
    }),
  ]);

  const persistedWalkInIds = new Set(
    persisted.map((p) => p.walkInId).filter((id): id is string => Boolean(id)),
  );

  const transactions = [
    ...persisted.map((p) => ({
      id: p.id.slice(0, 8).toUpperCase(),
      booking: p.bookingCode ?? "—",
      guest: p.guestName ?? "Walk-in / Direct",
      room: p.hotelName,
      date: formatInrDate(p.createdAt),
      method: paymentModeLabel(p.method),
      amount: INR.format(p.amount),
      status: paymentStatusLabel(p.status),
      reference: p.retrievalReferenceNumber ?? p.providerReference ?? p.id.slice(0, 8).toUpperCase(),
    })),
    ...reservationData.reservations
      .filter(
        (r) =>
          r.walkInId &&
          !persistedWalkInIds.has(r.walkInId) &&
          r.status !== "cancelled" &&
          r.paymentMode !== "later" &&
          r.advanceAmount > 0,
      )
      .map((r) => ({
        id: `TXN-${r.bookingCode}`,
        booking: r.bookingCode,
        guest: r.guestName,
        room: `${r.roomNumber} · ${r.categoryName}`,
        date: formatInrDate(r.createdAt),
        method: paymentModeLabel(r.paymentMode),
        amount: INR.format(r.advanceAmount),
        status: r.dueAmount > 0 ? "Partial" : "Captured",
        reference: r.bookingCode,
      })),
  ];

  return (
    <PageFrame
      title="Payment Transactions"
      description="Unified payment ledger across UPI, Card/EDC, Cash, and OTA Virtual Cards for V Convention."
      action={
        <Link href="/dashboard/record-payment" className={`${buttonClass} h-12 gap-gutter-sm`}>
          <span aria-hidden="true" className="text-xl leading-none">
            +
          </span>
          Record Payment
        </Link>
      }
      showPreviewNotice={false}
    >
      <section className="overflow-hidden rounded-card border border-border bg-surface-card">
        <div className="flex flex-col gap-gutter-md border-b border-border p-gutter-lg lg:flex-row lg:items-center lg:justify-between">
          <label className="relative block w-full lg:max-w-80">
            <span className="sr-only">Search transactions</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="pointer-events-none absolute left-gutter-md top-1/2 h-5 w-5 -translate-y-1/2 text-on-surface-muted"
            >
              <circle cx="10.8" cy="10.8" r="6.8" />
              <path d="m16 16 4.2 4.2" />
            </svg>
            <input
              className={`${controlClass} h-12 w-full pl-11`}
              placeholder="Search Txn ID, booking, or guest"
              type="search"
            />
          </label>
          <div className="flex flex-wrap gap-gutter-md">
            <label>
              <span className="sr-only">Date range</span>
              <select className={`${controlClass} h-12 min-w-44`} defaultValue="today">
                <option value="today">Today</option>
                <option value="week">This week</option>
                <option value="month">This month</option>
                <option value="all">All dates</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Payment mode</span>
              <select className={`${controlClass} h-12 min-w-52`} defaultValue="all">
                <option value="all">All Payment Modes</option>
                <option value="upi">UPI</option>
                <option value="edc">Card/EDC</option>
                <option value="cash">Cash</option>
                <option value="ota">OTA Virtual Card</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Transaction status</span>
              <select className={`${controlClass} h-12 min-w-40`} defaultValue="all">
                <option value="all">All Statuses</option>
                <option value="captured">Captured</option>
                <option value="settled">Settled</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
                <option value="refunded">Refunded</option>
              </select>
            </label>
          </div>
        </div>
        <PaymentTransactionsTable transactions={transactions} />
      </section>
    </PageFrame>
  );
}

async function EdcPaymentsPage() {
  const session = await requireSession(await headers());
  const [persisted, reservationData] = await Promise.all([
    listPersistedPayments(session.user.id).catch(() => []),
    listReservationsWorkspace(session.user.id, {
      hotelId: "all",
      source: "all",
      status: "all",
    }),
  ]);

  const edcRows = [
    ...persisted
      .filter((p) => p.paymentType === "edc" || p.method !== "cash")
      .map((p) => ({
        id: p.id,
        hotel: p.hotelName,
        reference: p.retrievalReferenceNumber ?? p.providerReference ?? "—",
        method: paymentModeLabel(p.method),
        amount: INR.format(p.amount),
        status: paymentStatusLabel(p.status),
      })),
    ...reservationData.reservations
      .filter((r) => r.walkInId && r.status !== "cancelled" && (r.paymentMode === "edc" || r.paymentMode === "upi") && r.advanceAmount > 0)
      .map((r) => ({
        id: r.id,
        hotel: r.hotelName,
        reference: r.bookingCode,
        method: paymentModeLabel(r.paymentMode),
        amount: INR.format(r.advanceAmount),
        status: r.dueAmount > 0 ? "Partial" : "Captured",
      })),
  ];

  return (
    <PageFrame
      title="EDC Payments"
      description="Electronic card and UPI terminal transactions, RRN references, and live statuses."
      action={
        <Link href="/dashboard/record-payment" className={`${buttonClass} h-12 gap-gutter-sm`}>
          + Record EDC Payment
        </Link>
      }
      showPreviewNotice={false}
    >
      <section className="overflow-hidden rounded-card border border-border bg-surface-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                {["Hotel", "RRN / Booking Reference", "Payment Method", "Amount", "Status"].map(
                  (column) => (
                    <th
                      key={column}
                      scope="col"
                      className={`whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface-muted ${
                        column === "Amount" ? "text-right" : ""
                      }`}
                    >
                      {column}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {edcRows.length > 0 ? (
                edcRows.map((transaction) => (
                  <tr key={transaction.id} className="hover:bg-surface">
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface">
                      {transaction.hotel}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface-muted">
                      {transaction.reference}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface">
                      {transaction.method}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md text-right font-label text-label-md text-on-surface">
                      {transaction.amount}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md">
                      <span
                        className={`inline-flex rounded-full px-gutter-md py-gutter-xs font-supporting text-supporting-sm ${
                          transaction.status === "Captured"
                            ? "bg-success-container text-on-success-container"
                            : transaction.status === "Failed" || transaction.status === "Cancelled"
                              ? "bg-error-container text-on-error-container"
                              : "bg-warning-container text-on-warning-container"
                        }`}
                      >
                        {transaction.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-gutter-lg py-8 text-center text-sm text-on-surface-muted">
                    No electronic or EDC transactions recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </PageFrame>
  );
}

async function CashCollectionsPage() {
  const session = await requireSession(await headers());
  const [collections, hotels] = await Promise.all([
    listPersistedCashCollections(session.user.id).catch(() => []),
    listAuthorizedHotels(session.user.id, "active").catch(() => []),
  ]);
  return (
    <CashCollectionsClient
      initialCollections={collections}
      hotels={hotels.map((h) => ({ id: h.id, name: h.name }))}
    />
  );
}

function InvoicesPage() {
  const invoices: InvoiceFolioData[] = [
    {
      number: "INV-VC-26-0891",
      invoiceDate: "02 Dec 2026",
      guestName: "Srinivas Rao",
      companyName: "—",
      guestAddress: "Not provided",
      guestGstin: "—",
      guestPhoneEmail: "Not provided",
      nationalityId: "Not provided",
      bookingReference: "VC-2026-4112",
      roomType: "Suite",
      guestCount: "Not provided",
      checkIn: "Not provided",
      checkOut: "Not provided",
      totalNights: "2 Nights",
      charges: [
        {
          date: "02 Dec 2026",
          description: "Suite room accommodation",
          sacCode: "996311",
          quantity: "2 Nights",
          rate: "₹8,500",
          amount: "₹17,000",
        },
      ],
      subtotal: "₹17,000",
      corporateDiscount: "₹0",
      netTaxableValue: "₹17,000",
      cgst: "₹1,530",
      sgst: "₹1,530",
      gstOnFood: "₹0",
      roundOff: "₹0",
      grandTotal: "₹20,060",
      advancePaid: "₹17,000",
      balanceDue: "₹3,060",
      amountInWords: "Rupees Twenty Thousand Sixty Only",
      paymentMode: "UPI (Razorpay)",
      paymentAmount: "₹17,000",
      transactionId: "TXN-884120",
      paymentReference: "UPI-RZP-884120",
      paymentStatus: "Captured",
    },
    {
      number: "INV-VC-26-0890",
      invoiceDate: "01 Dec 2026",
      guestName: "Arjun Mehta",
      companyName: "TechCorp",
      guestAddress: "Not provided",
      guestGstin: "29AABCT1332L1ZW",
      guestPhoneEmail: "Not provided",
      nationalityId: "Not provided",
      bookingReference: "VC-2026-4104",
      roomType: "Standard",
      guestCount: "Not provided",
      checkIn: "Not provided",
      checkOut: "Not provided",
      totalNights: "Not provided",
      charges: [
        {
          date: "01 Dec 2026",
          description: "Standard room accommodation",
          sacCode: "996311",
          quantity: "1 Service",
          rate: "₹9,600",
          amount: "₹9,600",
        },
      ],
      subtotal: "₹9,600",
      corporateDiscount: "₹0",
      netTaxableValue: "₹9,600",
      cgst: "₹576",
      sgst: "₹576",
      gstOnFood: "₹0",
      roundOff: "₹0",
      grandTotal: "₹10,752",
      advancePaid: "₹9,600",
      balanceDue: "₹1,152",
      amountInWords: "Rupees Ten Thousand Seven Hundred Fifty-Two Only",
      paymentMode: "EDC Card (HDFC)",
      paymentAmount: "₹9,600",
      transactionId: "TXN-884115",
      paymentReference: "EDC-HDFC-884115",
      paymentStatus: "Settled",
    },
  ];

  return (
    <PageFrame
      title="Invoices"
      description="Review V Convention invoice and guest folio details. Current entries are sample previews."
      action={
        <Link href="/dashboard/generate-invoice" className={`${buttonClass} h-12 gap-gutter-sm`}>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-5 w-5"
          >
            <path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10z" />
            <path d="M13 3v7h7M12 13v6m-3-3h6" />
          </svg>
          Generate Invoice
        </Link>
      }
    >
      <section className="overflow-hidden rounded-card border border-border bg-surface-card">
        <div className="flex flex-col gap-gutter-md border-b border-border p-gutter-lg lg:flex-row lg:items-center lg:justify-between">
          <label className="relative block w-full lg:max-w-80">
            <span className="sr-only">Search invoices</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="pointer-events-none absolute left-gutter-md top-1/2 h-5 w-5 -translate-y-1/2 text-on-surface-muted"
            >
              <circle cx="10.8" cy="10.8" r="6.8" />
              <path d="m16 16 4.2 4.2" />
            </svg>
            <input
              className={`${controlClass} h-12 w-full pl-11`}
              placeholder="Search invoice no., guest, or"
              type="search"
            />
          </label>
          <div className="flex flex-wrap gap-gutter-md">
            <label>
              <span className="sr-only">Invoice date range</span>
              <select className={`${controlClass} h-12 min-w-44`} defaultValue="30-days">
                <option value="30-days">Last 30 Days</option>
                <option value="today">Today</option>
                <option value="week">Last 7 Days</option>
                <option value="all">All Dates</option>
              </select>
            </label>
            <label>
              <span className="sr-only">GST slab</span>
              <select className={`${controlClass} h-12 min-w-44`} defaultValue="all">
                <option value="all">All GST Slabs</option>
                <option value="5">5%</option>
                <option value="12">12%</option>
                <option value="18">18%</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Billing type</span>
              <select className={`${controlClass} h-12 min-w-48`} defaultValue="all">
                <option value="all">All Billing Types</option>
                <option value="guest">Guest</option>
                <option value="corporate">Corporate</option>
              </select>
            </label>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                {[
                  "Invoice No.",
                  "Guest / Company",
                  "Taxable Value",
                  "GST (CGST + SGST)",
                  "Grand Total",
                  "Action",
                ].map((column) => (
                  <th
                    key={column}
                    scope="col"
                    className={`whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface-muted ${
                      column === "Action" ? "text-right" : ""
                    }`}
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {invoices.map((invoice) => (
                <tr key={invoice.number} className="hover:bg-surface">
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-primary">
                    {invoice.number}
                  </td>
                  <td className="px-gutter-lg py-gutter-md">
                    <p className="whitespace-nowrap font-label text-label-md text-on-surface">
                      {invoice.guestName}
                    </p>
                    <p className="whitespace-nowrap font-supporting text-supporting-sm text-on-surface-muted">
                      {invoice.roomType} · {invoice.totalNights}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface">
                    {invoice.netTaxableValue}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface-muted">
                    {invoice.gstOnFood === "₹0"
                      ? `${invoice.cgst} CGST + ${invoice.sgst} SGST`
                      : invoice.gstOnFood}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface">
                    {invoice.grandTotal}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md text-right">
                    <div className="flex items-center justify-end gap-gutter-sm">
                      <Link
                        href="/dashboard/edit-invoice"
                        className={`${secondaryButtonClass} h-9 px-gutter-md`}
                        aria-label={`Edit ${invoice.number}`}
                      >
                        Edit
                      </Link>
                      <InvoiceFolioButton invoice={invoice} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </PageFrame>
  );
}

/*
function OutstandingPaymentsPage() {
  const outstandingPayments = [
    {
      account: "Vikram Sharma (Room 208)",
      reference: "Mini Bar & Incidentals",
      dueDate: "Today (Checkout)",
      balance: "₹1,250",
      action: "Collect Now",
    },
    {
      account: "Apollo Events Pvt Ltd",
      reference: "Corporate Group (6 Deluxe)",
      dueDate: "05 Dec 2026",
      balance: "₹57,600",
      action: "Send Pay Link",
    },
  ];

  return (
    <PageFrame
      title="Outstanding Payments"
      description="Track unpaid guest folios, corporate credit receivables, and send payment links."
      showPreviewNotice={false}
    >
      <section className="overflow-hidden rounded-card border border-border bg-surface-card">
        <div className="flex flex-col gap-gutter-md border-b border-border p-gutter-lg lg:flex-row lg:items-center lg:justify-between">
          <label className="relative block w-full lg:max-w-80">
            <span className="sr-only">Search guest or corporate account</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="pointer-events-none absolute left-gutter-md top-1/2 h-5 w-5 -translate-y-1/2 text-on-surface-muted"
            >
              <circle cx="10.8" cy="10.8" r="6.8" />
              <path d="m16 16 4.2 4.2" />
            </svg>
            <input
              className={`${controlClass} h-12 w-full pl-11`}
              placeholder="Search guest or corporate account"
              type="search"
            />
          </label>
          <div className="flex flex-wrap gap-gutter-md">
            <label>
              <span className="sr-only">Account type</span>
              <select className={`${controlClass} h-12 min-w-52`} defaultValue="all">
                <option value="all">All Account Types</option>
                <option value="guest">Guest Folios</option>
                <option value="corporate">Corporate Accounts</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Due status</span>
              <select className={`${controlClass} h-12 min-w-48`} defaultValue="all">
                <option value="all">All Due Statuses</option>
                <option value="today">Due Today</option>
                <option value="upcoming">Upcoming</option>
                <option value="overdue">Overdue</option>
              </select>
            </label>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                {["Account / Guest", "Reference", "Due Date", "Balance Due", "Action"].map(
                  (column) => (
                    <th
                      key={column}
                      scope="col"
                      className={`whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface-muted ${
                        column === "Action" ? "text-right" : ""
                      }`}
                    >
                      {column}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {outstandingPayments.map((payment) => (
                <tr key={payment.account} className="hover:bg-surface">
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface">
                    {payment.account}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface-muted">
                    {payment.reference}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface-muted">
                    {payment.dueDate}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface">
                    {payment.balance}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md text-right">
                    <button
                      type="button"
                      className={`h-10 px-gutter-md ${
                        payment.action === "Collect Now" ? buttonClass : secondaryButtonClass
                      }`}
                    >
                      {payment.action}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </PageFrame>
  );
}
*/

async function PaymentReportsPage() {
  const session = await requireSession(await headers());
  const [persisted, reservationData] = await Promise.all([
    listPersistedPayments(session.user.id).catch(() => []),
    listReservationsWorkspace(session.user.id, {
      hotelId: "all",
      source: "all",
      status: "all",
    }),
  ]);

  const succeededPersisted = persisted.filter((p) => p.status === "succeeded");
  const persistedWalkInIds = new Set(
    succeededPersisted.map((p) => p.walkInId).filter((id): id is string => Boolean(id)),
  );
  const legacyPaidWalkIns = reservationData.reservations.filter(
    (r) =>
      r.walkInId &&
      !persistedWalkInIds.has(r.walkInId) &&
      r.status !== "cancelled" &&
      r.paymentMode !== "later" &&
      r.advanceAmount > 0,
  );

  const methodTotals: Record<string, { count: number; amount: number }> = {
    upi: { count: 0, amount: 0 },
    debit_card: { count: 0, amount: 0 },
    credit_card: { count: 0, amount: 0 },
    edc: { count: 0, amount: 0 },
    cash: { count: 0, amount: 0 },
  };

  for (const p of succeededPersisted) {
    const key = p.method === "card" ? "edc" : p.method in methodTotals ? p.method : "edc";
    methodTotals[key]!.count += 1;
    methodTotals[key]!.amount += p.amount;
  }
  for (const r of legacyPaidWalkIns) {
    const key = r.paymentMode in methodTotals ? r.paymentMode : "edc";
    methodTotals[key]!.count += 1;
    methodTotals[key]!.amount += r.advanceAmount;
  }

  const hotelCollectedTotal = Object.values(methodTotals).reduce((acc, m) => acc + m.amount, 0);
  const hotelCollectedCount = Object.values(methodTotals).reduce((acc, m) => acc + m.count, 0);

  const otaBookings = reservationData.reservations.filter(
    (r) => r.sourceKey === "ota" && r.status !== "cancelled",
  );
  const otaTotal = otaBookings.reduce((acc, r) => acc + r.totalPayable, 0);

  return (
    <PageFrame
      title="Payment Reports"
      description="Live hotel-collected vs OTA-collected summaries broken down by payment method."
      action={
        <Link href="/dashboard/payment-transactions" className={secondaryButtonClass}>
          View Transactions
        </Link>
      }
      showPreviewNotice={false}
    >
      <StatCards
        items={[
          {
            label: "Hotel-collected total",
            value: INR.format(hotelCollectedTotal),
            detail: `Across ${hotelCollectedCount} recorded payments`,
          },
          {
            label: "UPI",
            value: INR.format(methodTotals.upi.amount),
            detail: `${methodTotals.upi.count} transactions`,
          },
          {
            label: "Cards (Debit / Credit / EDC)",
            value: INR.format(
              methodTotals.debit_card.amount +
                methodTotals.credit_card.amount +
                methodTotals.edc.amount,
            ),
            detail: `${methodTotals.debit_card.count + methodTotals.credit_card.count + methodTotals.edc.count} transactions`,
          },
          {
            label: "OTA-sourced bookings",
            value: INR.format(otaTotal),
            detail: `${otaBookings.length} active OTA bookings`,
          },
        ]}
      />
      <DataTable
        title="Collections by payment method & source"
        columns={["Method / Channel", "Transactions", "Gross amount", "Collection Type"]}
        rows={[
          ["UPI", String(methodTotals.upi.count), INR.format(methodTotals.upi.amount), "Hotel-Collected"],
          ["Debit Card (EDC)", String(methodTotals.debit_card.count), INR.format(methodTotals.debit_card.amount), "Hotel-Collected"],
          ["Credit Card (EDC)", String(methodTotals.credit_card.count), INR.format(methodTotals.credit_card.amount), "Hotel-Collected"],
          ["Card / EDC (Walk-in)", String(methodTotals.edc.count), INR.format(methodTotals.edc.amount), "Hotel-Collected"],
          ["Cash", String(methodTotals.cash.count), INR.format(methodTotals.cash.amount), "Hotel-Collected"],
          ["OTA Channels", String(otaBookings.length), INR.format(otaTotal), "OTA-Sourced"],
        ]}
      />
    </PageFrame>
  );
}

function PaymentConfigPage() {
  return (
    <FormCard
      title="Payment Configuration"
      description="Prepare EDC routing for card, UPI QR, and remote online payments when the chosen provider supports them."
    >
      <FormSection title="Payment routing">
        <FormField label="EDC provider" value="Not selected" />
        <FormField label="Adapter status" value="Not configured" />
        <FormField label="UPI QR support" value="Unverified" />
        <FormField label="Remote online payment support" value="Unverified" />
      </FormSection>
      <FormSection title="EDC terminals">
        <FormField label="Terminal model" value="Not provided" />
        <FormField label="Terminal ID" value="Not configured" />
        <FormField label="Terminal location" value="Not configured" />
        <FormField label="Connection type" value="Awaiting provider documentation" />
      </FormSection>
      <div className="flex flex-wrap justify-end gap-gutter-md">
        <p className="w-full font-supporting text-supporting-sm text-on-surface-muted">
          Provider documentation and a sandbox are required before connection testing or credential
          setup. Never enter payment secrets in this preview.
        </p>
      </div>
    </FormCard>
  );
}

function RecordPaymentPage({ transactionMode }: { transactionMode: "record" | "edit" }) {
  if (transactionMode === "edit") {
    return <EditPaymentPage />;
  }

  return (
    <FormCard
      title="Record payment"
      description="Record a simulated front-desk payment or EDC transaction for testing."
    >
      <RecordPaymentForm />
    </FormCard>
  );
}

function EditPaymentPage() {
  return (
    <PageFrame
      title="Edit payment"
      description="Log a front-desk payment, UPI/EDC settlement, or adjust transaction reference for a booking."
      beforeHeader={
        <Link
          href="/dashboard/payment-transactions"
          className="inline-flex items-center gap-gutter-xs font-body text-body-md text-on-surface-muted hover:text-on-surface"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-5 w-5"
          >
            <path d="m14 18-6-6 6-6" />
            <path d="M8 12h13" />
          </svg>
          Back to Payment Transactions
        </Link>
      }
      showPreviewNotice={false}
    >
      <section className="w-full max-w-6xl rounded-card border border-border bg-surface-card p-gutter-xl">
        <div className="mb-gutter-lg flex items-start justify-between gap-gutter-md border-b border-border pb-gutter-lg">
          <div>
            <h2 className="font-section text-section-heading text-on-surface">
              Transaction Details
            </h2>
            <p className="mt-gutter-xs font-supporting text-supporting-sm text-on-surface-muted">
              Updates booking balance and daily cash/EDC reconciliation.
            </p>
          </div>
          <span className="inline-flex shrink-0 rounded-full bg-success-container px-gutter-md py-gutter-xs font-supporting text-supporting-sm text-on-success-container">
            Verified
          </span>
        </div>

        <form className="grid gap-gutter-lg border-b border-border pb-gutter-xl md:grid-cols-2">
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Booking ID
            <select className={`${controlClass} h-12`} defaultValue="VC-9484">
              <option value="VC-9484">#VC-9484 — Vikramaditya Rao (Due: ₹15,800)</option>
            </select>
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Payment Method
            <select className={`${controlClass} h-12`} defaultValue="upi">
              <option value="upi">UPI (QR / Intent)</option>
              <option value="card">Card / EDC</option>
              <option value="cash">Cash</option>
            </select>
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Amount Received (₹)
            <input
              className={`${controlClass} h-12`}
              type="number"
              min="0.01"
              step="0.01"
              defaultValue="15800"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            UTR / RRN / Receipt Reference
            <input className={`${controlClass} h-12`} defaultValue="UPI-433619820412" />
          </label>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-lg">
          <p className="font-supporting text-supporting-sm text-on-surface-muted">
            Edit mode is a preview; payment updates are not connected yet.
          </p>
          <div className="flex items-center gap-gutter-md">
            <Link href="/dashboard/payment-transactions" className={secondaryButtonClass}>
              Cancel
            </Link>
            <button type="button" className={buttonClass} disabled title="Preview only">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="mr-gutter-sm h-4 w-4"
              >
                <path d="m5 12 4 4L19 6" />
              </svg>
              Save Payment
            </button>
          </div>
        </div>
      </section>
    </PageFrame>
  );
}

function EditInvoicePage() {
  return (
    <PageFrame
      title="Edit invoice"
      description="Prepare GST-compliant tax invoices, add corporate GSTIN, and finalize room folios."
      beforeHeader={
        <Link
          href="/dashboard/invoices"
          className="inline-flex items-center gap-gutter-xs font-body text-body-md text-on-surface-muted hover:text-on-surface"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-5 w-5"
          >
            <path d="m14 18-6-6 6-6" />
            <path d="M8 12h13" />
          </svg>
          Back to Invoices &amp; Folios
        </Link>
      }
      showPreviewNotice={false}
    >
      <section className="w-full max-w-6xl rounded-card border border-border bg-surface-card p-gutter-xl">
        <div className="mb-gutter-lg flex items-start justify-between gap-gutter-md border-b border-border pb-gutter-lg">
          <div>
            <h2 className="font-section text-section-heading text-on-surface">
              Tax Invoice &amp; Billing Entity
            </h2>
            <p className="mt-gutter-xs font-supporting text-supporting-sm text-on-surface-muted">
              HSN/SAC 996311 • V Convention Hospitality
            </p>
          </div>
          <span className="inline-flex shrink-0 rounded-full bg-success-container px-gutter-md py-gutter-xs font-supporting text-supporting-sm text-on-success-container">
            Issued
          </span>
        </div>

        <div className="grid gap-gutter-lg border-b border-border pb-gutter-xl md:grid-cols-2">
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Linked Reservation
            <select className={`${controlClass} h-12 w-full`} defaultValue="VC-9486">
              <option value="VC-9486">#VC-9486 — Rohan Deshmukh (Room 402 • Suite)</option>
            </select>
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Invoice Number
            <input className={`${controlClass} h-12 w-full`} defaultValue="INV-2026-1142" />
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Guest / Corporate GSTIN (Optional)
            <input className={`${controlClass} h-12 w-full`} defaultValue="36AABCU9603R1ZM" />
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Grand Total Incl. GST (₹)
            <input className={`${controlClass} h-12 w-full`} type="number" defaultValue="33630" />
          </label>
        </div>

        <div className="flex justify-end gap-gutter-md pt-gutter-lg">
          <Link href="/dashboard/invoices" className={secondaryButtonClass}>
            Cancel
          </Link>
          <button type="button" className={`${buttonClass} gap-gutter-sm`}>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-4 w-4"
            >
              <path d="m5 12 4 4L19 6" />
            </svg>
            Save &amp; Issue Invoice
          </button>
        </div>
      </section>
    </PageFrame>
  );
}

function GenerateInvoicePage() {
  return (
    <FormCard
      title="Generate Invoice"
      description="Prepare a tax invoice for a guest or corporate booking."
    >
      <FormSection title="Tax invoice & billing entity">
        <FormSelect
          label="Booking"
          options={["VC-2026-4112 — Srinivas Rao · Suite", "VC-2026-4108 — Kavya Reddy"]}
        />
        <FormField label="Invoice number" value="INV-VC-2026-0892" />
        <FormSelect label="Billing type" options={["Guest", "Corporate"]} />
        <FormField label="Guest / corporate GSTIN" value="" hint="Optional for guest invoices." />
        <FormField label="Taxable amount (₹)" value="30000" type="number" />
        <FormSelect label="GST slab" options={["12%", "5%", "18%"]} />
        <FormField label="Grand total (₹)" value="33600" type="number" />
        <FormField label="Invoice notes" value="Thank you for staying with us." />
      </FormSection>
      <div className="flex justify-end gap-gutter-md">
        <Link href="/dashboard/invoices" className={secondaryButtonClass}>
          Cancel
        </Link>
        <button type="button" className={buttonClass}>
          Save and generate invoice
        </button>
      </div>
    </FormCard>
  );
}

function InvoiceSettingsPage() {
  return (
    <FormCard
      title="Invoice Settings"
      description="Set invoice numbering and the default invoice footer."
    >
      <FormSection title="Invoice numbering">
        <FormField label="Invoice prefix" value="INV-VC-" />
        <FormField label="Next sequence number" value="0892" />
        <FormSelect
          label="Reset sequence"
          options={["Never", "Every financial year", "Every calendar year"]}
        />
      </FormSection>
      <FormSection title="Invoice defaults">
        <FormField label="Default footer" value="Thank you for staying at V Convention." />
        <FormField label="Payment terms" value="Due on receipt" />
      </FormSection>
      <div className="flex justify-end">
        <button type="button" className={buttonClass}>
          Save settings
        </button>
      </div>
    </FormCard>
  );
}

function GstConfigPage() {
  return (
    <FormCard
      title="GST Configuration"
      description="Maintain property GST details and applicable tax slabs."
    >
      <FormSection title="Property tax details">
        <FormField label="Property GSTIN" value="29AABCT1332L1ZW" />
        <FormField label="Accommodation HSN code" value="996311" />
      </FormSection>
      <FormSection title="Tax slabs">
        <FormField label="5% slab" value="5% (2.5% CGST + 2.5% SGST)" />
        <FormField label="12% slab" value="12% (6% CGST + 6% SGST)" />
        <FormField label="18% slab" value="18% (9% CGST + 9% SGST)" />
        <FormField label="Inter-state supply" value="IGST applies where required" />
      </FormSection>
      <div className="flex justify-end">
        <button type="button" className={buttonClass}>
          Save GST configuration
        </button>
      </div>
    </FormCard>
  );
}

async function GstReportsPage() {
  const reservations = await loadLivePaymentReservations();
  const active = reservations.filter((r) => r.status !== "cancelled" && r.totalPayable > 0);
  const totalPayable = active.reduce((acc, r) => acc + r.totalPayable, 0);
  const estimatedTaxable = Math.round(totalPayable / 1.12);
  const estimatedTotalTax = totalPayable - estimatedTaxable;
  const halfTax = Math.round(estimatedTotalTax / 2);

  return (
    <PageFrame
      title="GST Reports"
      description="Live taxable booking totals and estimated GST breakdown across active reservations."
      showPreviewNotice={false}
    >
      <StatCards
        items={[
          { label: "Taxable value", value: INR.format(estimatedTaxable), detail: `${active.length} active bookings` },
          { label: "CGST", value: INR.format(halfTax), detail: "Estimated 6%" },
          { label: "SGST", value: INR.format(estimatedTotalTax - halfTax), detail: "Estimated 6%" },
          { label: "Total payable", value: INR.format(totalPayable), detail: "Inclusive of tax" },
        ]}
      />
      <DataTable
        title="Active booking tax summary"
        columns={["Booking Code", "Guest", "Hotel", "Total Payable", "Advance Paid", "Status"]}
        rows={active.slice(0, 25).map((r) => [
          r.bookingCode,
          r.guestName,
          r.hotelName,
          INR.format(r.totalPayable),
          INR.format(r.advanceAmount),
          r.statusLabel,
        ])}
      />
    </PageFrame>
  );
}

export function PaymentPageContent({
  page,
  transactionMode = "record",
}: {
  page: PaymentPage;
  transactionMode?: "record" | "edit";
}) {
  switch (page) {
    case "transactions":
      return (
        <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading payment transactions...</div>}>
          <PaymentTransactionsPage />
        </Suspense>
      );
    case "edc":
      return (
        <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading EDC payments...</div>}>
          <EdcPaymentsPage />
        </Suspense>
      );
    case "cash":
      return (
        <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading cash collections...</div>}>
          <CashCollectionsPage />
        </Suspense>
      );
    case "invoices":
      return (
        <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading invoices...</div>}>
          <InvoicesPage />
        </Suspense>
      );
    // case "outstanding":
    //   return <OutstandingPaymentsPage />;
    case "reports":
      return (
        <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading payment reports...</div>}>
          <PaymentReportsPage />
        </Suspense>
      );
    case "payment-config":
      return <PaymentConfigPage />;
    case "record-payment":
      return <RecordPaymentPage transactionMode={transactionMode} />;
    case "edit-invoice":
      return <EditInvoicePage />;
    case "generate-invoice":
      return <GenerateInvoicePage />;
    case "invoice-settings":
      return <InvoiceSettingsPage />;
    case "gst-config":
      return <GstConfigPage />;
    case "gst-reports":
      return (
        <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading GST reports...</div>}>
          <GstReportsPage />
        </Suspense>
      );
  }
}

import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import {
  hasGlobalPermission,
  hotelIdsForPermission,
  type AccessContext,
} from "@/lib/permissions/access";
import { loadAccessContext } from "@/server/services/access-service";
import { listAuthorizedHotels } from "@/server/services/hotel-service";

function isSuperAdminContext(access: AccessContext | null): boolean {
  return Boolean(
    access &&
      access.accountStatus === "active" &&
      access.assignments.some((a) => a.isGlobalRole && a.roleKey === "super_admin"),
  );
}

function hasAnyAccessPermission(access: AccessContext | null, permissions: readonly string[]): boolean {
  if (!access || access.accountStatus !== "active") return false;
  if (isSuperAdminContext(access)) return true;
  return permissions.some((p) => {
    if (hasGlobalPermission(access, p)) return true;
    const scope = hotelIdsForPermission(access, p);
    return scope === "all" || scope.length > 0;
  });
}
import {
  getInvoiceForUser,
  listBillableBookingsForUser,
  listInvoicesForUser,
  type InvoiceDto,
} from "@/server/services/invoice-service";
import {
  listPersistedCashCollections,
  listPersistedPayments,
} from "@/server/services/payment-service";
import { listReservationsWorkspace } from "@/server/services/reservation-service";
import { getGstInvoiceSettings } from "@/server/services/gst-settings-service";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { CashCollectionsClient } from "./cash-collections-client";
import { EdcPaymentsClient } from "./edc-payments-client";
import { EditInvoiceClient } from "./edit-invoice/edit-invoice-client";
import { GenerateInvoiceClient } from "./generate-edit-invoice/generate-invoice-client";
import { GstInvoiceSettingsClient } from "./gst-config/gst-invoice-settings-client";
import { type InvoiceFolioData } from "./invoice-folio-button";
import { InvoicesClient, type InvoiceListItem } from "./invoices-client";
import { RecordPaymentForm } from "./record-payment/record-payment-form";
import { PaymentTransactionsTable } from "./payment-transactions-table";

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const INR_EXACT = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

function invoiceDtoToFolioData(inv: InvoiceDto): InvoiceFolioData {
  const contactParts = [inv.hotelPhone, inv.hotelEmail].filter(Boolean);
  const guestContactParts = [inv.guestPhone, inv.guestEmail].filter(Boolean);
  const charges =
    inv.lineItems.length > 0
      ? inv.lineItems.map((item) => ({
          date: inv.invoiceDate,
          description: item.description,
          sacCode: inv.sacCode || "996311",
          quantity: String(item.quantity),
          rate: INR_EXACT.format(item.unitRate),
          amount: INR_EXACT.format(item.amount),
        }))
      : [
          {
            date: inv.invoiceDate,
            description: inv.roomSummary || "Room Accommodation",
            sacCode: inv.sacCode || "996311",
            quantity: `${inv.nights} Night(s)`,
            rate: INR_EXACT.format(inv.roomCharges / Math.max(1, inv.nights)),
            amount: INR_EXACT.format(inv.roomCharges),
          },
        ];

  return {
    number: inv.invoiceNumber,
    invoiceDate: inv.invoiceDate,
    guestName: inv.guestName,
    companyName: inv.guestGstin ? inv.guestName : "—",
    guestAddress: inv.guestAddress || "—",
    guestGstin: inv.guestGstin || "—",
    guestPhoneEmail: guestContactParts.join(" / ") || "—",
    nationalityId: inv.guestIdProof || "—",
    bookingReference: inv.bookingCode,
    roomType: inv.roomSummary || "Room Stay",
    guestCount: "—",
    checkIn: inv.checkInDate || "—",
    checkOut: inv.checkOutDate || "—",
    totalNights: `${inv.nights} Night${inv.nights === 1 ? "" : "s"}`,
    charges,
    subtotal: INR_EXACT.format(inv.roomCharges + inv.extensionCharges + inv.miscCharges),
    corporateDiscount: INR_EXACT.format(inv.discountAmount),
    netTaxableValue: INR_EXACT.format(inv.subtotal),
    cgst: INR_EXACT.format(inv.cgstAmount),
    sgst: INR_EXACT.format(inv.sgstAmount),
    gstOnFood: "₹0",
    roundOff: "₹0",
    grandTotal: INR_EXACT.format(inv.totalAmount),
    advancePaid: INR_EXACT.format(inv.paidAmount),
    balanceDue: INR_EXACT.format(inv.balanceDue),
    amountInWords: `INR ${inv.totalAmount.toFixed(2)} Only`,
    paymentMode: inv.paymentMethod || "—",
    paymentAmount: INR_EXACT.format(inv.paidAmount),
    transactionId: inv.bookingCode,
    paymentReference:
      inv.paymentCollectionType === "ota_prepaid"
        ? "OTA Prepaid (External)"
        : inv.paymentCollectionType === "pay_at_hotel"
          ? "Pay at Hotel"
          : "Hotel Collected",
    paymentStatus: inv.balanceDue <= 0.01 ? "Settled" : "Balance Due",
    termsAndConditions: inv.termsAndConditions,
    footerText: inv.footerText,
    hotelName: inv.hotelName,
    hotelAddress: inv.hotelAddress,
    hotelContact: contactParts.join(" | "),
    hotelGstin: inv.hotelGstin,
    sacCode: inv.sacCode,
  };
}

function ForbiddenBanner({ message }: { message: string }) {
  return (
    <section className="rounded-card border border-error/30 bg-error-container/40 p-gutter-xl text-center">
      <h2 className="font-section text-section-heading text-error">Access Restricted</h2>
      <p className="mt-gutter-xs font-body text-body-md text-on-surface-muted">{message}</p>
    </section>
  );
}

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
  const access = await loadAccessContext(session.user.id);
  const canView = hasAnyAccessPermission(access, [
    "payment_transactions.view",
    "payments_gst_invoices.view",
  ]);
  if (!canView) {
    return (
      <PageFrame
        title="Payment Transactions"
        description="Unified payment ledger across UPI, Card/EDC, Cash, and OTA Virtual Cards."
        showPreviewNotice={false}
      >
        <ForbiddenBanner message="You do not have permission to view payment transactions." />
      </PageFrame>
    );
  }

  const [persisted, reservationData, hotels] = await Promise.all([
    listPersistedPayments(session.user.id).catch(() => []),
    listReservationsWorkspace(session.user.id, {
      hotelId: "all",
      source: "all",
      status: "all",
    }).catch(() => ({ reservations: [] })),
    listAuthorizedHotels(session.user.id, "active").catch(() => []),
  ]);

  const persistedWalkInIds = new Set(
    persisted.map((p) => p.walkInId).filter((id): id is string => Boolean(id)),
  );
  const persistedBookingCodes = new Set(
    persisted
      .map((p) => p.bookingCode?.trim().toLowerCase())
      .filter((code): code is string => Boolean(code)),
  );

  const transactions = [
    ...persisted.map((p) => ({
      id: p.id.slice(0, 8).toUpperCase(),
      hotelId: p.hotelId,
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
      .filter((r) => {
        if (r.status === "cancelled" || r.advanceAmount <= 0) return false;
        const isWalkInAdvance =
          Boolean(r.walkInId) &&
          !persistedWalkInIds.has(r.walkInId!) &&
          r.paymentMode !== "later";
        const isOtaAdvance =
          !r.walkInId &&
          r.sourceKey !== "walk-in" &&
          r.sourceKey !== "walk_in" &&
          r.sourceKey !== "direct" &&
          !persistedBookingCodes.has(r.bookingCode.trim().toLowerCase());
        return isWalkInAdvance || isOtaAdvance;
      })
      .map((r) => {
        const isOta =
          !r.walkInId &&
          r.sourceKey !== "walk-in" &&
          r.sourceKey !== "walk_in" &&
          r.sourceKey !== "direct";
        return {
          id: `TXN-${r.bookingCode}`,
          hotelId: r.hotelId,
          booking: r.bookingCode,
          guest: r.guestName,
          room: `${r.roomNumber} · ${r.categoryName}`,
          date: formatInrDate(r.createdAt),
          method: isOta ? `OTA (${r.sourceLabel})` : paymentModeLabel(r.paymentMode),
          amount: INR.format(r.advanceAmount),
          status: r.dueAmount > 0 ? "Partial" : "Captured",
          reference: r.bookingCode,
        };
      }),
  ];

  return (
    <PageFrame
      title="Payment Transactions"
      description="Unified payment ledger across UPI, Card/EDC, Cash, and OTA Virtual Cards."
      action={
        <PermissionGate permission="payment_transactions.create">
          <Button href="/dashboard/record-payment" variant="primary" size="lg" className="h-12">
            <span aria-hidden="true" className="text-xl leading-none">
              +
            </span>
            Record Payment
          </Button>
        </PermissionGate>
      }
      showPreviewNotice={false}
    >
      <section className="overflow-hidden rounded-card border border-border bg-surface-card">
        <PaymentTransactionsTable
          transactions={transactions}
          hotels={hotels.map((h) => ({ id: h.id, name: h.name }))}
        />
      </section>
    </PageFrame>
  );
}

async function EdcPaymentsPage() {
  const session = await requireSession(await headers());
  const access = await loadAccessContext(session.user.id);
  const canView = hasAnyAccessPermission(access, [
    "edc_payments.view",
    "payment_transactions.view",
    "payments_gst_invoices.view",
  ]);
  if (!canView) {
    return (
      <PageFrame
        title="EDC Payments"
        description="Electronic card and UPI terminal transactions, RRN references, and live statuses."
        showPreviewNotice={false}
      >
        <ForbiddenBanner message="You do not have permission to view EDC payments." />
      </PageFrame>
    );
  }

  const [persisted, reservationData, hotels] = await Promise.all([
    listPersistedPayments(session.user.id).catch(() => []),
    listReservationsWorkspace(session.user.id, {
      hotelId: "all",
      source: "all",
      status: "all",
    }).catch(() => ({ reservations: [] })),
    listAuthorizedHotels(session.user.id, "active").catch(() => []),
  ]);

  const persistedWalkInIds = new Set(
    persisted.map((p) => p.walkInId).filter((id): id is string => Boolean(id)),
  );
  const persistedBookingCodes = new Set(
    persisted
      .map((p) => p.bookingCode?.trim().toLowerCase())
      .filter((code): code is string => Boolean(code)),
  );

  const edcRows = [
    ...persisted
      .filter(
        (p) =>
          p.paymentCategory !== "offline" && (p.paymentType === "edc" || p.method !== "cash"),
      )
      .map((p) => ({
        id: p.id,
        hotelId: p.hotelId,
        hotel: p.hotelName,
        reference: p.retrievalReferenceNumber ?? p.providerReference ?? p.bookingCode ?? "—",
        method: paymentModeLabel(p.method),
        category: (p.paymentCategory === "offline" ? "offline" : "online") as "online" | "offline",
        amount: INR.format(p.amount),
        status: paymentStatusLabel(p.status),
      })),
    ...reservationData.reservations
      .filter(
        (r) =>
          r.walkInId &&
          r.paymentCategory !== "offline" &&
          !persistedWalkInIds.has(r.walkInId) &&
          !persistedBookingCodes.has(r.bookingCode.trim().toLowerCase()) &&
          r.status !== "cancelled" &&
          (r.paymentMode === "edc" || r.paymentMode === "upi") &&
          r.advanceAmount > 0,
      )
      .map((r) => ({
        id: `EDC-${r.id}`,
        hotelId: r.hotelId,
        hotel: r.hotelName,
        reference: r.bookingCode,
        method: paymentModeLabel(r.paymentMode),
        category: (r.paymentCategory === "offline" ? "offline" : "online") as "online" | "offline",
        amount: INR.format(r.advanceAmount),
        status: r.dueAmount > 0 ? "Partial" : "Captured",
      })),
  ];

  return (
    <PageFrame
      title="EDC Payments"
      description="Electronic card and UPI terminal transactions, RRN references, and live statuses."
      action={
        <PermissionGate permission={["edc_payments.create", "payment_transactions.create"]}>
          <Button href="/dashboard/record-payment" variant="primary" size="lg" className="h-12">
            + Record EDC Payment
          </Button>
        </PermissionGate>
      }
      showPreviewNotice={false}
    >
      <EdcPaymentsClient
        rows={edcRows}
        hotels={hotels.map((h) => ({ id: h.id, name: h.name }))}
      />
    </PageFrame>
  );
}

async function CashCollectionsPage() {
  const session = await requireSession(await headers());
  const access = await loadAccessContext(session.user.id);
  const canView = hasAnyAccessPermission(access, [
    "cash_collections.view",
    "payments_gst_invoices.view",
  ]);
  if (!canView) {
    return (
      <PageFrame
        title="Cash Collections"
        description="Shift-wise front desk cash drawer balances and handover verification."
        showPreviewNotice={false}
      >
        <ForbiddenBanner message="You do not have permission to view cash collections." />
      </PageFrame>
    );
  }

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

async function InvoicesPage() {
  const session = await requireSession(await headers());
  const access = await loadAccessContext(session.user.id);
  const canView = hasAnyAccessPermission(access, ["invoices.view", "payments_gst_invoices.view"]);

  if (!canView) {
    return (
      <PageFrame title="Invoices" description="Manage generated tax invoices and guest folios." showPreviewNotice={false}>
        <ForbiddenBanner message="You do not have permission to view invoices." />
      </PageFrame>
    );
  }

  const { invoices: rows, hotels } = await listInvoicesForUser(session.user.id);
  const invoices: InvoiceListItem[] = rows.map((row) => ({
    ...invoiceDtoToFolioData(row),
    id: row.id,
    hotelId: row.hotelId,
    status: row.status,
    gstRate: row.gstRate,
  }));

  return (
    <PageFrame
      title="Invoices"
      description="View, search, print, and download persisted guest and corporate invoices."
      showPreviewNotice={false}
      action={
        <PermissionGate permission={["invoices.create", "payments_gst_invoices.create"]}>
          <Button href="/dashboard/generate-invoice" variant="primary" size="lg" className="h-12">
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
          </Button>
        </PermissionGate>
      }
    >
      <InvoicesClient invoices={invoices} hotels={hotels} />
    </PageFrame>
  );
}

/*
async function OutstandingPaymentsPage() {
  const session = await requireSession(await headers());
  const access = await loadAccessContext(session.user.id);
  const canView = hasAnyAccessPermission(access, [
    "payments_gst_invoices.view",
    "payment_transactions.view",
    "invoices.view",
    "outstanding_payments.view",
  ]);

  if (!canView) {
    return (
      <PageFrame
        title="Outstanding Payments"
        description="Track pending room, extension, and miscellaneous balances."
        showPreviewNotice={false}
      >
        <ForbiddenBanner message="You do not have permission to view outstanding balances." />
      </PageFrame>
    );
  }

  const bookings = await listBillableBookingsForUser(session.user.id);
  const outstanding = bookings.filter((b) => b.balanceDue > 0.01);
  const totalOutstanding = outstanding.reduce((sum, b) => sum + b.balanceDue, 0);
  const otaPayAtHotelDue = outstanding
    .filter((b) => b.paymentCollectionType === "pay_at_hotel")
    .reduce((sum, b) => sum + b.balanceDue, 0);
  const walkInDue = Math.max(0, totalOutstanding - otaPayAtHotelDue);

  return (
    <PageFrame
      title="Outstanding Payments"
      description="Live pending balances across walk-in and pay-at-hotel OTA reservations."
      showPreviewNotice={false}
      action={
        <Button href="/dashboard/record-payment" variant="primary" size="md">
          Record Payment
        </Button>
      }
    >
      <StatCards
        items={[
          {
            label: "Total Outstanding",
            value: INR_EXACT.format(totalOutstanding),
            detail: `${outstanding.length} booking${outstanding.length === 1 ? "" : "s"} with balance due`,
          },
          {
            label: "Walk-In Pending",
            value: INR_EXACT.format(walkInDue),
            detail: "Hotel front-desk collections due",
          },
          {
            label: "OTA Pay-at-Hotel Pending",
            value: INR_EXACT.format(otaPayAtHotelDue),
            detail: "Hotel-collected OTA balances",
          },
        ]}
      />
      <section className="overflow-hidden rounded-card border border-border bg-surface-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                {[
                  "Booking & Guest",
                  "Hotel / Room",
                  "Collection Type",
                  "Total Bill",
                  "Received",
                  "Balance Due",
                  "Action",
                ].map((col) => (
                  <th
                    key={col}
                    scope="col"
                    className={`whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface-muted ${
                      col === "Action" ? "text-right" : ""
                    }`}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {outstanding.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-gutter-lg py-8 text-center text-sm text-on-surface-muted">
                    No outstanding balances. All active bookings are settled.
                  </td>
                </tr>
              ) : (
                outstanding.map((b) => (
                  <tr key={b.id} className="hover:bg-surface">
                    <td className="px-gutter-lg py-gutter-md">
                      <p className="font-label text-label-md text-on-surface">
                        {b.bookingCode} · {b.guestName}
                      </p>
                      <p className="font-supporting text-supporting-sm text-on-surface-muted">
                        {b.checkInDate} → {b.checkOutDate} ({b.nights}N)
                      </p>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <p className="font-body text-body-md text-on-surface">{b.hotelName}</p>
                      <p className="font-supporting text-supporting-sm text-on-surface-muted">
                        {b.roomSummary}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-supporting text-supporting-sm text-on-surface-muted">
                      {b.paymentCollectionType === "pay_at_hotel"
                        ? "OTA Pay at Hotel"
                        : "Hotel Collected"}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface">
                      {INR_EXACT.format(b.totalAmount)}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface-muted">
                      {INR_EXACT.format(b.paidAmount)}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-error">
                      {INR_EXACT.format(b.balanceDue)}
                    </td>
                    <td className="whitespace-nowrap px-gutter-lg py-gutter-md text-right">
                      <div className="flex items-center justify-end gap-gutter-xs">
                        <Button
                          href="/dashboard/record-payment"
                          variant="primary"
                          size="sm"
                          className="h-9"
                        >
                          Collect
                        </Button>
                        <Button
                          href="/dashboard/generate-invoice"
                          variant="secondary"
                          size="sm"
                          className="h-9"
                        >
                          Invoice
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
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
  const otaPrepaidBookings = otaBookings.filter((r) => r.paymentMode === "ota_prepaid");
  const otaTotal = otaPrepaidBookings.reduce((acc, r) => acc + r.totalPayable, 0);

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

async function EditInvoicePage({ invoiceId }: { invoiceId?: string }) {
  const session = await requireSession(await headers());
  const access = await loadAccessContext(session.user.id);
  const canView = hasAnyAccessPermission(access, [
    "invoices.view",
    "invoices.update",
    "payments_gst_invoices.view",
    "payments_gst_invoices.update",
  ]);

  if (!canView) {
    return (
      <PageFrame title="Edit Invoice" description="Inspect or edit draft invoices." showPreviewNotice={false}>
        <ForbiddenBanner message="You do not have permission to access this invoice." />
      </PageFrame>
    );
  }

  let invoice: InvoiceDto | null = null;
  if (invoiceId) {
    invoice = await getInvoiceForUser(session.user.id, invoiceId).catch(() => null);
  }

  return (
    <PageFrame
      title={invoice ? `Invoice ${invoice.invoiceNumber}` : "Edit Invoice"}
      description="Draft invoices can be edited and issued. Issued invoices are locked against unauthorized edits."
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
      {invoice ? (
        <EditInvoiceClient
          invoice={invoice}
          folioData={invoiceDtoToFolioData(invoice)}
          isSuperAdmin={isSuperAdminContext(access)}
        />
      ) : (
        <section className="rounded-card border border-border bg-surface-card p-gutter-xl text-center">
          <p className="font-body text-body-md text-on-surface-muted">
            Invoice not found or no invoice ID was provided. Select an invoice from the Invoices list.
          </p>
          <div className="mt-gutter-md">
            <Button href="/dashboard/invoices" variant="secondary" size="md">
              Go to Invoices
            </Button>
          </div>
        </section>
      )}
    </PageFrame>
  );
}

async function GenerateInvoicePage() {
  const session = await requireSession(await headers());
  const access = await loadAccessContext(session.user.id);
  const canCreate = hasAnyAccessPermission(access, [
    "invoices.create",
    "payments_gst_invoices.create",
  ]);

  if (!canCreate) {
    return (
      <PageFrame title="Generate Invoice" description="Prepare an invoice for a guest or corporate booking." showPreviewNotice={false}>
        <ForbiddenBanner message="You do not have permission to generate invoices." />
      </PageFrame>
    );
  }

  const [bookings, gstSettings] = await Promise.all([
    listBillableBookingsForUser(session.user.id),
    getGstInvoiceSettings(),
  ]);

  return (
    <PageFrame
      title="Generate Invoice"
      description="Create a persisted invoice with itemized room, stay extension, and miscellaneous charges."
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
          Back to Invoices
        </Link>
      }
      showPreviewNotice={false}
    >
      <GenerateInvoiceClient
        bookings={bookings}
        defaultFooter={gstSettings.defaultFooter}
        termsAndConditions={gstSettings.termsAndConditions}
      />
    </PageFrame>
  );
}

async function GstInvoiceSettingsPage() {
  const session = await requireSession(await headers());
  const access = await loadAccessContext(session.user.id);
  const canView = hasAnyAccessPermission(access, [
    "gst_config.view",
    "invoice_settings.view",
    "payments_gst_invoices.view",
  ]);

  if (!canView) {
    return (
      <PageFrame
        title="GST & Invoice Settings"
        description="Configure the applicable GST tax percentage and default invoice settings."
        showPreviewNotice={false}
      >
        <ForbiddenBanner message="You do not have permission to view GST & Invoice settings." />
      </PageFrame>
    );
  }

  const settings = await getGstInvoiceSettings();
  return (
    <PageFrame
      title="GST & Invoice Settings"
      description="Configure GSTIN, HSN/SAC, invoice numbering, applicable GST tax percentage, and default invoice settings."
      showPreviewNotice={false}
    >
      <GstInvoiceSettingsClient initialSettings={settings} />
    </PageFrame>
  );
}

async function GstReportsPage() {
  const [reservations, gstSettings] = await Promise.all([
    loadLivePaymentReservations(),
    getGstInvoiceSettings(),
  ]);
  const gstPct = gstSettings.gstTaxPercentage;
  const halfPct = Math.round((gstPct / 2) * 100) / 100;
  const active = reservations.filter((r) => r.status !== "cancelled" && r.totalPayable > 0);
  const totalPayable = active.reduce((acc, r) => acc + r.totalPayable, 0);

  // Use actual persisted booking GST (0 when GST was excluded on the booking);
  // misc charges carry their own item-level gstRate (no double GST).
  const roomTaxable = active.reduce(
    (acc, r) => acc + Math.round(r.roomTariff || Math.max(0, r.roomChargesTotal - r.gstAmount)),
    0,
  );
  const roomTax = active.reduce((acc, r) => acc + Math.round(r.gstAmount || 0), 0);
  const miscChargesSum = active.reduce((acc, r) => acc + r.miscChargesTotal, 0);
  const miscTax = active.reduce((acc, r) => acc + r.miscGstTotal, 0);
  const miscTaxable = Math.max(0, miscChargesSum - miscTax);

  const estimatedTaxable = Math.round(roomTaxable + miscTaxable);
  const estimatedTotalTax = Math.round(roomTax + miscTax);
  const halfTax = Math.round(estimatedTotalTax / 2);

  return (
    <PageFrame
      title="GST Reports"
      description={`Live taxable booking totals and GST breakdown (Room ${gstPct}% + item-level Misc GST) across active reservations.`}
      showPreviewNotice={false}
    >
      <StatCards
        items={[
          { label: "Taxable value", value: INR.format(estimatedTaxable), detail: `${active.length} active bookings` },
          { label: "CGST", value: INR.format(halfTax), detail: `Room ${halfPct}% + Misc CGST` },
          { label: "SGST", value: INR.format(estimatedTotalTax - halfTax), detail: `Room ${halfPct}% + Misc SGST` },
          { label: "Total payable", value: INR.format(totalPayable), detail: "Inclusive of tax (no double GST)" },
        ]}
      />
      <DataTable
        title="Active booking tax summary"
        columns={[
          "Booking Code",
          "Guest",
          "Hotel",
          "Room (incl. GST)",
          "Misc (incl. GST)",
          "Total Payable",
          "Advance Paid",
          "Status",
        ]}
        rows={active.slice(0, 25).map((r) => [
          r.bookingCode,
          r.guestName,
          r.hotelName,
          INR.format(r.roomChargesTotal),
          INR.format(r.miscChargesTotal),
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
  invoiceId,
}: {
  page: PaymentPage;
  transactionMode?: "record" | "edit";
  invoiceId?: string;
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
    //   return (
    //     <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading outstanding payments...</div>}>
    //       <OutstandingPaymentsPage />
    //     </Suspense>
    //   );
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
      return (
        <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading invoice...</div>}>
          <EditInvoicePage invoiceId={invoiceId} />
        </Suspense>
      );
    case "generate-invoice":
      return (
        <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading bookings for invoice...</div>}>
          <GenerateInvoicePage />
        </Suspense>
      );
    case "invoice-settings":
    case "gst-config":
      return (
        <Suspense
          fallback={
            <div className="p-gutter-xl text-sm text-on-surface-muted">
              Loading GST &amp; invoice settings...
            </div>
          }
        >
          <GstInvoiceSettingsPage />
        </Suspense>
      );
    case "gst-reports":
      return (
        <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading GST reports...</div>}>
          <GstReportsPage />
        </Suspense>
      );
  }
}

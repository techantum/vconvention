import Link from "next/link";

export type PaymentPage =
  | "transactions"
  | "edc"
  | "cash"
  | "invoices"
  | "outstanding"
  | "reports"
  | "payment-config"
  | "record-payment"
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
  children,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="flex-1 p-gutter-xl">
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-gutter-xl">
        <header className="flex flex-col gap-gutter-lg sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-title text-page-title text-on-surface">{title}</h1>
            <p className="max-w-3xl font-body text-body-md text-on-surface-muted">{description}</p>
          </div>
          {action}
        </header>
        <p className="rounded-control border border-info/20 bg-info-container px-gutter-lg py-gutter-md font-supporting text-supporting-sm text-on-info-container">
          Preview only. No EDC provider is configured; payments, refunds, and settings are not sent
          or saved.
        </p>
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
                  className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface-muted"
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

function PaymentTransactionsPage() {
  return (
    <ListScreen
      title="Payment Transactions"
      description="Unified ledger for card and UPI payments routed through EDC, plus manually recorded cash."
      action={
        <Link href="/dashboard/record-edit-payment" className={buttonClass}>
          Record Payment
        </Link>
      }
      filters={["Date range", "Payment mode", "Status"]}
      columns={["Transaction ID", "Booking & Guest", "Method", "Amount", "Status", "Date"]}
      rows={[
        [
          "TXN-884120",
          "VC-2026-4112 · Srinivas Rao",
          "EDC · UPI QR",
          "₹17,000",
          "Captured",
          "02 Dec 2026",
        ],
        [
          "TXN-884119",
          "VC-2026-4108 · Kavya Reddy",
          "EDC · Card",
          "₹4,800",
          "Settled",
          "02 Dec 2026",
        ],
        ["TXN-884118", "VC-2026-4097 · Meera Nair", "Cash", "₹2,500", "Received", "01 Dec 2026"],
      ]}
    />
  );
}

function EdcPaymentsPage() {
  return (
    <PageFrame
      title="EDC Payments"
      description="Card and UPI transactions will appear here after a provider adapter and terminal are configured."
    >
      <StatCards
        items={[
          { label: "EDC provider", value: "Not configured" },
          { label: "Connected terminals", value: "0" },
          { label: "Card / UPI capability", value: "Unverified" },
          { label: "Remote checkout", value: "Unverified" },
        ]}
      />
      <section className="rounded-card border border-border bg-surface-card p-gutter-lg">
        <FilterBar filters={["Date range", "Terminal", "Payment method", "Status"]} />
      </section>
      <DataTable
        columns={["Date & Time", "Booking", "Method", "Amount", "Terminal", "Status"]}
        rows={[]}
        emptyMessage="No EDC transactions yet. Select a provider and configure its supported integration before accepting terminal payments."
      />
    </PageFrame>
  );
}

function CashCollectionsPage() {
  return (
    <ListScreen
      title="Cash Collections"
      description="Track front-desk collections, cashier shifts, and cash handovers."
      stats={[
        { label: "Cash collected today", value: "₹38,450", detail: "14 receipts" },
        { label: "Opening balance", value: "₹5,000", detail: "Morning shift" },
        { label: "Expected closing", value: "₹43,450", detail: "Before reconciliation" },
        { label: "Pending handovers", value: "1", detail: "Night shift" },
      ]}
      filters={["Date range", "Cashier", "Shift", "Handover status"]}
      columns={[
        "Receipt",
        "Booking / Guest",
        "Cashier / Shift",
        "Collected",
        "Closing balance",
        "Handover",
      ]}
      rows={[
        [
          "CSH-2026-0891",
          "VC-2026-4108 · Kavya Reddy",
          "Arun P. · Morning",
          "₹4,800",
          "₹18,450",
          "Verified",
        ],
        [
          "CSH-2026-0890",
          "VC-2026-4097 · Meera Nair",
          "Arun P. · Morning",
          "₹2,500",
          "₹13,650",
          "Verified",
        ],
        [
          "CSH-2026-0889",
          "VC-2026-4088 · Ajay Shah",
          "Sana M. · Night",
          "₹6,000",
          "₹11,150",
          "Pending handover",
        ],
      ]}
    />
  );
}

function InvoicesPage() {
  return (
    <ListScreen
      title="Invoices"
      description="Browse tax invoices and folios issued for guest and corporate bookings."
      action={
        <Link href="/dashboard/generate-edit-invoice" className={buttonClass}>
          Generate Invoice
        </Link>
      }
      filters={["Date range", "GST slab", "Billing type", "Status"]}
      columns={["Invoice No.", "Guest / Company", "Booking", "Issued", "Grand total", "Status"]}
      rows={[
        ["INV-VC-2026-0891", "Srinivas Rao", "VC-2026-4112", "02 Dec 2026", "₹17,000", "Paid"],
        [
          "INV-VC-2026-0890",
          "Kavya Reddy",
          "VC-2026-4108",
          "02 Dec 2026",
          "₹4,800",
          "Partially paid",
        ],
        [
          "INV-VC-2026-0889",
          "Vistara Technologies",
          "VC-2026-4097",
          "01 Dec 2026",
          "₹33,630",
          "Due",
        ],
      ]}
    />
  );
}

function OutstandingPaymentsPage() {
  return (
    <ListScreen
      title="Outstanding Payments"
      description="Follow up on unpaid and partially paid booking balances."
      stats={[
        { label: "Total outstanding", value: "₹2,84,600", detail: "18 bookings" },
        { label: "Due today", value: "₹42,300", detail: "5 bookings" },
        { label: "Overdue", value: "₹68,500", detail: "4 bookings" },
        { label: "Payment links sent", value: "7", detail: "This month" },
      ]}
      filters={["Account type", "Due status", "Date range"]}
      columns={["Booking / Guest", "Due date", "Account", "Balance due", "Reference", "Status"]}
      rows={[
        [
          "VC-2026-4112 · Srinivas Rao",
          "Today (Checkout)",
          "Direct booking",
          "₹4,800",
          "INV-VC-2026-0891",
          "Due today",
        ],
        [
          "VC-2026-4097 · Meera Nair",
          "04 Dec 2026",
          "Corporate group",
          "₹33,630",
          "INV-VC-2026-0889",
          "Upcoming",
        ],
        [
          "VC-2026-4064 · Ajay Shah",
          "28 Nov 2026",
          "Direct booking",
          "₹18,200",
          "INV-VC-2026-0862",
          "Overdue",
        ],
      ]}
    />
  );
}

function PaymentReportsPage() {
  return (
    <PageFrame
      title="Payment Reports"
      description="Review collections, payment methods, settlements, and refunds for a selected period."
    >
      <section className="flex flex-wrap gap-gutter-md rounded-card border border-border bg-surface-card p-gutter-lg">
        <FormSelect
          label="Period"
          options={["Last 7 days", "Today", "This month", "Custom range"]}
        />
        <FormSelect
          label="Payment method"
          options={["All methods", "EDC · UPI QR", "EDC · Card", "EDC · Remote online", "Cash"]}
        />
        <FormSelect
          label="Settlement status"
          options={["All statuses", "Settled", "Pending", "Refunded"]}
        />
        <button type="button" className={`${secondaryButtonClass} self-end`}>
          Export report
        </button>
      </section>
      <StatCards
        items={[
          { label: "Total collected", value: "₹4,76,250", detail: "Across 312 transactions" },
          { label: "EDC · UPI / online", value: "₹2,18,400", detail: "46% of collections" },
          { label: "EDC · Card", value: "₹1,84,600", detail: "39% of collections" },
          { label: "Cash", value: "₹73,250", detail: "15% of collections" },
        ]}
      />
      <DataTable
        title="Collections by payment method"
        columns={["Method", "Transactions", "Gross amount", "Refunds", "Net amount"]}
        rows={[
          ["EDC · UPI / online", "148", "₹2,18,400", "₹4,800", "₹2,13,600"],
          ["EDC · Card", "96", "₹1,84,600", "₹8,000", "₹1,76,600"],
          ["Cash", "68", "₹73,250", "₹0", "₹73,250"],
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

function RecordPaymentPage() {
  return (
    <FormCard
      title="Record / Edit Payment"
      description="Record a front-desk payment or enter a provider reference for a booking."
    >
      <FormSection title="Transaction details">
        <FormSelect
          label="Booking"
          options={["VC-2026-4112 — Srinivas Rao · Due ₹4,800", "VC-2026-4108 — Kavya Reddy"]}
        />
        <FormSelect
          label="Payment method"
          placeholder="Select payment method"
          options={[
            "EDC · Card at terminal",
            "EDC · UPI QR",
            "EDC · Remote online (provider capability required)",
            "Cash · Manual receipt",
          ]}
        />
        <FormField label="Amount received (₹)" value="4800" type="number" />
        <FormField label="UTR / RRN / receipt reference" value="Enter reference" />
        <FormField label="Received by" value="Front desk staff" />
        <FormField label="Notes" value="Optional payment notes" />
      </FormSection>
      <div className="flex justify-end gap-gutter-md">
        <Link href="/dashboard/payment-transactions" className={secondaryButtonClass}>
          Cancel
        </Link>
        <button type="button" className={buttonClass}>
          Save payment
        </button>
      </div>
    </FormCard>
  );
}

function GenerateInvoicePage() {
  return (
    <FormCard
      title="Generate / Edit Invoice"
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

function GstReportsPage() {
  return (
    <ListScreen
      title="GST Reports"
      description="Review taxable sales and tax collected by slab for the selected period."
      action={
        <button type="button" className={secondaryButtonClass}>
          Export report
        </button>
      }
      stats={[
        { label: "Taxable sales", value: "₹32,48,600", detail: "This month" },
        { label: "CGST collected", value: "₹2,68,515", detail: "This month" },
        { label: "SGST collected", value: "₹2,68,515", detail: "This month" },
        { label: "Invoices", value: "186", detail: "This month" },
      ]}
      filters={["Tax slab", "Invoice type", "Period"]}
      columns={["Tax slab & HSN", "Invoices", "Taxable amount", "CGST", "SGST", "Total tax"]}
      rows={[
        ["5% · HSN 996311", "42", "₹4,82,000", "₹12,050", "₹12,050", "₹24,100"],
        ["12% · HSN 996311", "108", "₹18,36,600", "₹1,10,196", "₹1,10,196", "₹2,20,392"],
        ["18% · HSN 996311", "36", "₹9,30,000", "₹83,700", "₹83,700", "₹1,67,400"],
      ]}
    />
  );
}

export function PaymentPageContent({ page }: { page: PaymentPage }) {
  switch (page) {
    case "transactions":
      return <PaymentTransactionsPage />;
    case "edc":
      return <EdcPaymentsPage />;
    case "cash":
      return <CashCollectionsPage />;
    case "invoices":
      return <InvoicesPage />;
    case "outstanding":
      return <OutstandingPaymentsPage />;
    case "reports":
      return <PaymentReportsPage />;
    case "payment-config":
      return <PaymentConfigPage />;
    case "record-payment":
      return <RecordPaymentPage />;
    case "generate-invoice":
      return <GenerateInvoicePage />;
    case "invoice-settings":
      return <InvoiceSettingsPage />;
    case "gst-config":
      return <GstConfigPage />;
    case "gst-reports":
      return <GstReportsPage />;
  }
}

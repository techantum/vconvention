import Link from "next/link";

export function CheckoutsContent() {
  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1
            data-design-text-token="page-title"
            className="font-title text-page-title text-on-surface"
          >
            {"Checkouts"}
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-muted"
          >
            {
              "Today's scheduled departures at V Convention with room inspection and folio settlement."
            }
          </p>
        </div>
        <Link
          href="/dashboard/invoices"
          className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          {" "}
          <i
            data-lucide="file-text"
            className="w-4 h-4 text-on-surface-muted"
            aria-hidden="true"
          ></i>{" "}
          <span data-design-text-token="label-md" className="font-label text-label-md">
            {"View Invoices"}
          </span>{" "}
        </Link>
      </div>
      <section
        aria-label="Today's Departures"
        className="bg-surface-card border border-border rounded-card overflow-hidden"
      >
        <div className="p-gutter-xl border-b border-border flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="relative">
            <i
              data-lucide="search"
              className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            ></i>
            <input
              type="search"
              placeholder="Search room or guest..."
              aria-label="Search departures"
              className="h-10 pl-9 pr-gutter-md w-64 rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex flex-wrap items-center gap-gutter-md">
            <select
              aria-label="Filter by Room Category"
              className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="all">{"All Categories"}</option>
              <option value="suite">{"Suite"}</option>
              <option value="deluxe">{"Deluxe"}</option>
              <option value="standard">{"Standard"}</option>
              <option value="vididhillu">{"Vididhillu"}</option>
            </select>
            <select
              aria-label="Filter by Room Inspection"
              className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="all">{"All Inspections"}</option>
              <option value="cleared">{"Cleared"}</option>
              <option value="inspecting">{"Inspecting"}</option>
            </select>
            <select
              aria-label="Filter by Folio Status"
              className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="all">{"All Folio Statuses"}</option>
              <option value="pending">{"Pending Balance"}</option>
              <option value="settled">{"Settled"}</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface border-b border-border">
              <tr>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Room"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Guest"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Checkout Time"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Room Inspection"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Pending Folio"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-right"
                >
                  {"Action"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="hover:bg-surface">
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary whitespace-nowrap">
                  {"208 • Deluxe"}
                </td>
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface whitespace-nowrap">
                  {"Vikram Sharma"}
                </td>
                <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                  {"11:00 AM"}
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                    {"Cleared"}
                  </span>
                </td>
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                  {"₹1,250 (Mini Bar)"}
                </td>
                <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                  <button
                    type="button"
                    className="h-8 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    {"Settle & Checkout"}
                  </button>
                </td>
              </tr>
              <tr className="hover:bg-surface">
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary whitespace-nowrap">
                  {"104 • Standard"}
                </td>
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface whitespace-nowrap">
                  {"Ananya Patel"}
                </td>
                <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                  {"11:00 AM"}
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm">
                    {"Inspecting"}
                  </span>
                </td>
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                  {"₹0 (Settled)"}
                </td>
                <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                  <button
                    type="button"
                    className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    {"Complete Checkout"}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

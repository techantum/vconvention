import Link from "next/link";

export function CheckInsContent() {
  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1
            data-design-text-token="page-title"
            className="font-title text-page-title text-on-surface"
          >
            {"Check-Ins"}
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-muted"
          >
            {"Today's scheduled arrivals at V Convention with room assignment and ID verification."}
          </p>
        </div>
        <Link
          href="/dashboard/walk-in-booking"
          className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          {" "}
          <i data-lucide="plus" className="w-4 h-4" aria-hidden="true"></i>{" "}
          <span data-design-text-token="label-md" className="font-label text-label-md">
            {"Walk-In Check-In"}
          </span>{" "}
        </Link>
      </div>
      <section
        aria-label="Today's Arrivals"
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
              placeholder="Search booking ID or guest..."
              aria-label="Search arrivals"
              className="h-10 pl-9 pr-gutter-md w-64 rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex flex-wrap items-center gap-gutter-md">
            <select
              aria-label="Filter by Category"
              className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="all">{"All Categories"}</option>
              <option value="suite">{"Suite"}</option>
              <option value="deluxe">{"Deluxe"}</option>
              <option value="standard">{"Standard"}</option>
              <option value="vididhillu">{"Vididhillu"}</option>
            </select>
            <select
              aria-label="Filter by Source"
              className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="all">{"All Sources"}</option>
              <option value="direct">{"Direct Web"}</option>
              <option value="walk-in">{"Walk-In"}</option>
              <option value="booking">{"Booking.com"}</option>
              <option value="mmt">{"MakeMyTrip"}</option>
            </select>
            <select
              aria-label="Filter by Arrival Status"
              className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="all">{"All Statuses"}</option>
              <option value="ready">{"Ready"}</option>
              <option value="assign">{"Assign Room"}</option>
              <option value="checked-in">{"Checked-In"}</option>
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
                  {"Booking ID"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Guest & Source"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Category & Room"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Room Readiness"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Balance Due"}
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
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                  {"VC-2026-4108"}
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <p className="font-label text-label-md text-on-surface">{"Kavya Reddy"}</p>
                  <p className="font-supporting text-supporting-sm text-on-surface-muted">
                    {"Booking.com • ETA 14:00"}
                  </p>
                </td>
                <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                  {"Deluxe • Room 201"}
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                    {"Ready"}
                  </span>
                </td>
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                  {"₹4,800"}
                </td>
                <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                  <button
                    type="button"
                    className="h-8 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    {"Complete Check-In"}
                  </button>
                </td>
              </tr>
              <tr className="hover:bg-surface">
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                  {"VC-2026-4112"}
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <p className="font-label text-label-md text-on-surface">{"Srinivas Rao"}</p>
                  <p className="font-supporting text-supporting-sm text-on-surface-muted">
                    {"Direct Web • ETA 15:30"}
                  </p>
                </td>
                <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                  {"Suite • Room 402"}
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                    {"Ready"}
                  </span>
                </td>
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                  {"Paid"}
                </td>
                <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                  <button
                    type="button"
                    className="h-8 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    {"Complete Check-In"}
                  </button>
                </td>
              </tr>
              <tr className="hover:bg-surface">
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                  {"VC-2026-4119"}
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <p className="font-label text-label-md text-on-surface">{"Meera Nair"}</p>
                  <p className="font-supporting text-supporting-sm text-on-surface-muted">
                    {"MakeMyTrip • ETA 16:00"}
                  </p>
                </td>
                <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                  {"Vididhillu • Unassigned"}
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm">
                    {"Assign Room"}
                  </span>
                </td>
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                  {"₹6,200"}
                </td>
                <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                  <button
                    type="button"
                    className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    {"Assign & Check-In"}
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

export function StayExtensionsContent() {
  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1
            data-design-text-token="page-title"
            className="font-title text-page-title text-on-surface"
          >
            {"Stay Extensions"}
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-muted"
          >
            {
              "Review active guest stay extension requests, verify category availability, and recalculate tariffs."
            }
          </p>
        </div>
        <button
          type="button"
          className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          {" "}
          <i data-lucide="calendar-plus" className="w-4 h-4" aria-hidden="true"></i>{" "}
          <span data-design-text-token="label-md" className="font-label text-label-md">
            {"New Extension"}
          </span>{" "}
        </button>
      </div>
      <section
        aria-label="Extension Requests"
        className="bg-surface-card border border-border rounded-card overflow-hidden"
      >
        <div className="p-gutter-lg border-b border-border flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="relative">
            <i
              data-lucide="search"
              className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            ></i>
            <input
              type="search"
              placeholder="Search room or guest..."
              aria-label="Search stay extensions"
              className="h-10 pl-9 pr-gutter-md w-64 rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-colors duration-state-change"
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
              aria-label="Filter by Availability Status"
              className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="all">{"All Statuses"}</option>
              <option value="same-room">{"Same Room Free"}</option>
              <option value="transfer">{"Transfer Required"}</option>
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
                  {"Room & Guest"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Current Checkout"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Requested Date"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Availability"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Additional Tariff"}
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
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <p className="font-label text-label-md text-on-surface">
                    {"Room 101 • Standard"}
                  </p>
                  <p className="font-supporting text-supporting-sm text-on-surface-muted">
                    {"Arjun Mehta"}
                  </p>
                </td>
                <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                  {"04 Dec 2026"}
                </td>
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                  {"06 Dec 2026 (+2 nights)"}
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                    {"Same Room Free"}
                  </span>
                </td>
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                  {"₹6,400"}
                </td>
                <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                  <button
                    type="button"
                    className="h-8 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    {"Approve Extension"}
                  </button>
                </td>
              </tr>
              <tr className="hover:bg-surface">
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <p className="font-label text-label-md text-on-surface">
                    {"Room 306 • Vididhillu"}
                  </p>
                  <p className="font-supporting text-supporting-sm text-on-surface-muted">
                    {"Neha Verma"}
                  </p>
                </td>
                <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                  {"05 Dec 2026"}
                </td>
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                  {"07 Dec 2026 (+2 nights)"}
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm">
                    {"Move to 302"}
                  </span>
                </td>
                <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                  {"₹12,400"}
                </td>
                <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                  <button
                    type="button"
                    className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    {"Approve & Transfer"}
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

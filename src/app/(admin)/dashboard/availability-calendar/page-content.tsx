import Link from "next/link";

export function AvailabilityCalendarContent() {
  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1
            data-design-text-token="page-title"
            className="font-title text-page-title text-on-surface"
          >
            {"Availability Calendar"}
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-muted"
          >
            {"Track room occupancy, upcoming check-ins, and live availability across dates."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-md">
          <div
            data-component-id="select-native"
            data-component-type="select"
            data-component-variant="native"
            className="relative inline-flex items-center"
          >
            <select
              aria-label="Select Hotel"
              className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="v-convention">{"V Convention"}</option>
            </select>
          </div>
          <div
            data-component-id="select-native"
            data-component-type="select"
            data-component-variant="native"
            className="relative inline-flex items-center"
          >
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
          </div>
          <div className="inline-flex items-center rounded-control border border-border bg-surface-card h-10 overflow-hidden">
            <button
              type="button"
              aria-label="Previous week"
              className="h-10 w-10 inline-flex items-center justify-center text-on-surface-muted hover:bg-surface-muted hover:text-on-surface border-r border-border"
            >
              {" "}
              <i data-lucide="chevron-left" className="w-4 h-4" aria-hidden="true"></i>{" "}
            </button>
            <span
              data-design-text-token="label-md"
              className="px-gutter-md font-label text-label-md text-on-surface tabular-nums whitespace-nowrap"
            >
              {"01 Dec – 07 Dec 2026"}
            </span>
            <button
              type="button"
              aria-label="Next week"
              className="h-10 w-10 inline-flex items-center justify-center text-on-surface-muted hover:bg-surface-muted hover:text-on-surface border-l border-border"
            >
              {" "}
              <i data-lucide="chevron-right" className="w-4 h-4" aria-hidden="true"></i>{" "}
            </button>
          </div>
        </div>
      </div>
      <div className="bg-surface-card border border-border rounded-card px-gutter-xl py-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-lg">
          <span className="inline-flex items-center gap-gutter-sm">
            {" "}
            <span className="w-2.5 h-2.5 rounded-full bg-success" aria-hidden="true"></span>{" "}
            <span
              data-design-text-token="label-md"
              className="font-label text-label-md text-on-surface"
            >
              {"Available"}
            </span>{" "}
          </span>
          <span className="inline-flex items-center gap-gutter-sm">
            {" "}
            <span className="w-2.5 h-2.5 rounded-full bg-info" aria-hidden="true"></span>{" "}
            <span
              data-design-text-token="label-md"
              className="font-label text-label-md text-on-surface"
            >
              {"Checked In"}
            </span>{" "}
          </span>
          <span className="inline-flex items-center gap-gutter-sm">
            {" "}
            <span className="w-2.5 h-2.5 rounded-full bg-primary" aria-hidden="true"></span>{" "}
            <span
              data-design-text-token="label-md"
              className="font-label text-label-md text-on-surface"
            >
              {"Reserved / Confirmed"}
            </span>{" "}
          </span>
          <span className="inline-flex items-center gap-gutter-sm">
            {" "}
            <span className="w-2.5 h-2.5 rounded-full bg-warning" aria-hidden="true"></span>{" "}
            <span
              data-design-text-token="label-md"
              className="font-label text-label-md text-on-surface"
            >
              {"Cleaning / Inspection"}
            </span>{" "}
          </span>
          <span className="inline-flex items-center gap-gutter-sm">
            {" "}
            <span className="w-2.5 h-2.5 rounded-full bg-error" aria-hidden="true"></span>{" "}
            <span
              data-design-text-token="label-md"
              className="font-label text-label-md text-on-surface"
            >
              {"Maintenance"}
            </span>{" "}
          </span>
        </div>
        <Link
          href="/dashboard/walk-in-booking"
          data-component-id="button-with-icon"
          data-component-type="button"
          data-component-variant="with-icon"
          className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change"
        >
          {" "}
          <i data-lucide="plus" className="w-4 h-4" aria-hidden="true"></i>{" "}
          <span data-design-text-token="label-md" className="font-label text-label-md">
            {"Book Available Room"}
          </span>{" "}
        </Link>
      </div>
      <section aria-label="Room Availability Matrix">
        <div className="bg-surface-card border border-border rounded-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface border-b border-border">
                <tr>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap w-48"
                  >
                    <span data-design-text-token="label-md">{"Room / Category"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-md font-label text-label-md text-on-surface-muted text-center whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Tue 01 Dec"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-md font-label text-label-md text-primary text-center whitespace-nowrap bg-primary-container/50"
                  >
                    <span data-design-text-token="label-md">{"Wed 02 Dec"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-md font-label text-label-md text-on-surface-muted text-center whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Thu 03 Dec"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-md font-label text-label-md text-on-surface-muted text-center whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Fri 04 Dec"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-md font-label text-label-md text-on-surface-muted text-center whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Sat 05 Dec"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-md font-label text-label-md text-on-surface-muted text-center whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Sun 06 Dec"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-md font-label text-label-md text-on-surface-muted text-center whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Mon 07 Dec"}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                <tr>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap border-r border-border">
                    {" "}
                    <p
                      data-design-text-token="label-md"
                      className="font-label text-label-md text-on-surface"
                    >
                      {"Room 101"}
                    </p>{" "}
                    <p
                      data-design-text-token="supporting-sm"
                      className="font-supporting text-supporting-sm text-on-surface-muted"
                    >
                      {"Standard"}
                    </p>{" "}
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-info-container text-on-info-container font-supporting text-supporting-sm">
                      {"R. Kapoor"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center bg-primary-container/20">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-info-container text-on-info-container font-supporting text-supporting-sm">
                      {"R. Kapoor"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-warning-container text-on-warning-container font-supporting text-supporting-sm">
                      {"Cleaning"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹3,800"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"A. Verma"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"A. Verma"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹3,800"}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap border-r border-border">
                    {" "}
                    <p
                      data-design-text-token="label-md"
                      className="font-label text-label-md text-on-surface"
                    >
                      {"Room 102"}
                    </p>{" "}
                    <p
                      data-design-text-token="supporting-sm"
                      className="font-supporting text-supporting-sm text-on-surface-muted"
                    >
                      {"Standard"}
                    </p>{" "}
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹3,800"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center bg-primary-container/20">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹3,800"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"K. Joshi"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"K. Joshi"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"K. Joshi"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹3,800"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹3,800"}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap border-r border-border">
                    {" "}
                    <p
                      data-design-text-token="label-md"
                      className="font-label text-label-md text-on-surface"
                    >
                      {"Room 205"}
                    </p>{" "}
                    <p
                      data-design-text-token="supporting-sm"
                      className="font-supporting text-supporting-sm text-on-surface-muted"
                    >
                      {"Deluxe"}
                    </p>{" "}
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹6,000"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center bg-primary-container/20">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"P. Sharma"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"P. Sharma"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"P. Sharma"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"P. Sharma"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-warning-container text-on-warning-container font-supporting text-supporting-sm">
                      {"Cleaning"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹6,000"}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap border-r border-border">
                    {" "}
                    <p
                      data-design-text-token="label-md"
                      className="font-label text-label-md text-on-surface"
                    >
                      {"Room 304"}
                    </p>{" "}
                    <p
                      data-design-text-token="supporting-sm"
                      className="font-supporting text-supporting-sm text-on-surface-muted"
                    >
                      {"Vididhillu"}
                    </p>{" "}
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-error-container text-on-error-container font-supporting text-supporting-sm">
                      {"Maintenance"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center bg-primary-container/20">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-error-container text-on-error-container font-supporting text-supporting-sm">
                      {"Maintenance"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹7,900"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"V. Rao"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"V. Rao"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹7,900"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹7,900"}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap border-r border-border">
                    {" "}
                    <p
                      data-design-text-token="label-md"
                      className="font-label text-label-md text-on-surface"
                    >
                      {"Room 402"}
                    </p>{" "}
                    <p
                      data-design-text-token="supporting-sm"
                      className="font-supporting text-supporting-sm text-on-surface-muted"
                    >
                      {"Suite"}
                    </p>{" "}
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹9,500"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center bg-primary-container/20">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"R. Deshmukh"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"R. Deshmukh"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                      {"R. Deshmukh"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-warning-container text-on-warning-container font-supporting text-supporting-sm">
                      {"Cleaning"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹9,500"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹9,500"}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap border-r border-border">
                    {" "}
                    <p
                      data-design-text-token="label-md"
                      className="font-label text-label-md text-on-surface"
                    >
                      {"Room 403"}
                    </p>{" "}
                    <p
                      data-design-text-token="supporting-sm"
                      className="font-supporting text-supporting-sm text-on-surface-muted"
                    >
                      {"Suite"}
                    </p>{" "}
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-info-container text-on-info-container font-supporting text-supporting-sm">
                      {"S. Kulkarni"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center bg-primary-container/20">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-info-container text-on-info-container font-supporting text-supporting-sm">
                      {"S. Kulkarni"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-info-container text-on-info-container font-supporting text-supporting-sm">
                      {"S. Kulkarni"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹9,500"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹9,500"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹9,500"}
                    </span>
                  </td>
                  <td className="p-gutter-sm text-center">
                    <span className="inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                      {"₹9,500"}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </main>
  );
}

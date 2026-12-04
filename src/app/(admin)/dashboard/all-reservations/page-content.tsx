import Link from "next/link";

export function AllReservationsContent() {
  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1
            data-design-text-token="page-title"
            className="font-title text-page-title text-on-surface"
          >
            {"All Reservations"}
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-muted"
          >
            {"View, filter, and manage hotel bookings across all properties and OTA channels."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-md">
          <button
            data-component-id="button-secondary"
            data-component-type="button"
            data-component-variant="secondary"
            type="button"
            className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-surface-card text-on-surface border border-border hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors duration-state-change ease-state-change"
          >
            {" "}
            <i
              data-lucide="download"
              className="w-4 h-4 text-on-surface-muted"
              aria-hidden="true"
            ></i>{" "}
            <span data-design-text-token="label-md" className="font-label text-label-md">
              {"Export CSV"}
            </span>{" "}
          </button>
          <Link
            href="/dashboard/walk-in-booking"
            data-component-id="button-with-icon"
            data-component-type="button"
            data-component-variant="with-icon"
            className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors duration-state-change ease-state-change"
          >
            {" "}
            <i data-lucide="plus" className="w-4 h-4" aria-hidden="true"></i>{" "}
            <span data-design-text-token="label-md" className="font-label text-label-md">
              {"New Walk-In"}
            </span>{" "}
          </Link>
        </div>
      </div>
      <section
        aria-label="Reservation Summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch"
      >
        <article
          data-component-id="card-outlined"
          data-component-type="card"
          data-component-variant="outlined"
          className="h-full bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col justify-between gap-gutter-md"
        >
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2
              data-design-text-token="label-md"
              className="font-label text-label-md text-on-surface-muted"
            >
              {"Total Reservations"}
            </h2>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-control bg-primary-container text-primary">
              {" "}
              <i data-lucide="calendar-days" className="w-4 h-4" aria-hidden="true"></i>{" "}
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <p
              data-design-text-token="kpi-value"
              className="font-kpi text-kpi-value text-on-surface tabular-nums"
            >
              {"428"}
            </p>
            <p
              data-design-text-token="supporting-sm"
              className="font-supporting text-supporting-sm text-on-success-container"
            >
              {"+11.2% vs last 7 days"}
            </p>
          </div>
        </article>
        <article
          data-component-id="card-outlined"
          data-component-type="card"
          data-component-variant="outlined"
          className="h-full bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col justify-between gap-gutter-md"
        >
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2
              data-design-text-token="label-md"
              className="font-label text-label-md text-on-surface-muted"
            >
              {"Confirmed"}
            </h2>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-control bg-success-container text-on-success-container">
              {" "}
              <i data-lucide="check-circle-2" className="w-4 h-4" aria-hidden="true"></i>{" "}
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <p
              data-design-text-token="kpi-value"
              className="font-kpi text-kpi-value text-on-surface tabular-nums"
            >
              {"164"}
            </p>
            <p
              data-design-text-token="supporting-sm"
              className="font-supporting text-supporting-sm text-on-surface-muted"
            >
              {"Upcoming arrivals"}
            </p>
          </div>
        </article>
        <article
          data-component-id="card-outlined"
          data-component-type="card"
          data-component-variant="outlined"
          className="h-full bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col justify-between gap-gutter-md"
        >
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2
              data-design-text-token="label-md"
              className="font-label text-label-md text-on-surface-muted"
            >
              {"Checked In"}
            </h2>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-control bg-info-container text-on-info-container">
              {" "}
              <i data-lucide="key-round" className="w-4 h-4" aria-hidden="true"></i>{" "}
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <p
              data-design-text-token="kpi-value"
              className="font-kpi text-kpi-value text-on-surface tabular-nums"
            >
              {"142"}
            </p>
            <p
              data-design-text-token="supporting-sm"
              className="font-supporting text-supporting-sm text-on-surface-muted"
            >
              {"Currently in-house"}
            </p>
          </div>
        </article>
        <article
          data-component-id="card-outlined"
          data-component-type="card"
          data-component-variant="outlined"
          className="h-full bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col justify-between gap-gutter-md"
        >
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2
              data-design-text-token="label-md"
              className="font-label text-label-md text-on-surface-muted"
            >
              {"Pending Payment"}
            </h2>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-control bg-warning-container text-on-warning-container">
              {" "}
              <i data-lucide="clock" className="w-4 h-4" aria-hidden="true"></i>{" "}
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <p
              data-design-text-token="kpi-value"
              className="font-kpi text-kpi-value text-on-surface tabular-nums"
            >
              {"18"}
            </p>
            <p
              data-design-text-token="supporting-sm"
              className="font-supporting text-supporting-sm text-on-warning-container"
            >
              {"₹1,48,500 due at desk"}
            </p>
          </div>
        </article>
      </section>
      <section aria-label="Reservations List">
        <div
          data-component-id="table-standard"
          data-component-type="table"
          data-component-variant="standard"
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
                placeholder="Search booking ID, guest, or phone..."
                aria-label="Search reservations"
                className="h-10 pl-9 pr-gutter-md w-64 rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-colors duration-state-change"
              />
            </div>
            <div className="flex flex-wrap items-center gap-gutter-md">
              <div
                data-component-id="select-native"
                data-component-type="select"
                data-component-variant="native"
                className="relative inline-flex items-center"
              >
                <select
                  aria-label="Filter by Hotel"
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
                  aria-label="Filter by Booking Source"
                  className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
                >
                  <option value="all">{"All Sources"}</option>
                  <option value="walk-in">{"Walk-In"}</option>
                  <option value="booking-com">{"Booking.com"}</option>
                  <option value="makemytrip">{"MakeMyTrip"}</option>
                  <option value="agoda">{"Agoda"}</option>
                </select>
              </div>
              <div
                data-component-id="select-native"
                data-component-type="select"
                data-component-variant="native"
                className="relative inline-flex items-center"
              >
                <select
                  aria-label="Filter by Booking Status"
                  className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
                >
                  <option value="all">{"All Statuses"}</option>
                  <option value="confirmed">{"Confirmed"}</option>
                  <option value="checked-in">{"Checked In"}</option>
                  <option value="pending-payment">{"Pending Payment"}</option>
                  <option value="checked-out">{"Checked Out"}</option>
                </select>
              </div>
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
                    <span data-design-text-token="label-md">{"Booking ID"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Guest Name"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Hotel"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Room / Category"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Source"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Check-In"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Check-Out"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Amount"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Payment"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Status"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-right"
                  >
                    <span data-design-text-token="label-md">{"Action"}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                <tr className="hover:bg-surface transition-colors duration-state-change">
                  <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                    <span data-design-text-token="label-md">{"#VC-9486"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                    <span data-design-text-token="body-md">{"Rohan Deshmukh"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                    <span data-design-text-token="body-md">{"V Convention"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                    <span data-design-text-token="body-md">{"402 • Suite"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                    <span data-design-text-token="body-md">{"Booking.com"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                    <span data-design-text-token="body-md">{"02 Dec 2026"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                    <span data-design-text-token="body-md">{"05 Dec 2026"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                    <span data-design-text-token="label-md">{"₹28,500"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                      <span data-design-text-token="supporting-sm">{"Paid (UPI)"}</span>
                    </span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                      <span data-design-text-token="supporting-sm">{"Confirmed"}</span>
                    </span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-gutter-xs">
                      <Link
                        href="/dashboard/add-edit-reservation"
                        className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                      >
                        {"Edit"}
                      </Link>
                      <button
                        type="button"
                        className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-error-container hover:bg-error-container font-supporting text-supporting-sm"
                      >
                        {"Cancel"}
                      </button>
                    </div>
                  </td>
                </tr>
                <tr className="hover:bg-surface transition-colors duration-state-change">
                  <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                    <span data-design-text-token="label-md">{"#VC-9485"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                    <span data-design-text-token="body-md">{"Ananya Iyer"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                    <span data-design-text-token="body-md">{"V Convention"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                    <span data-design-text-token="body-md">{"214 • Deluxe"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                    <span data-design-text-token="body-md">{"Walk-In"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                    <span data-design-text-token="body-md">{"01 Dec 2026"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                    <span data-design-text-token="body-md">{"03 Dec 2026"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                    <span data-design-text-token="label-md">{"₹12,400"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                      <span data-design-text-token="supporting-sm">{"Paid (Card)"}</span>
                    </span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-info-container text-on-info-container font-supporting text-supporting-sm">
                      <span data-design-text-token="supporting-sm">{"Checked In"}</span>
                    </span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-gutter-xs">
                      <Link
                        href="/dashboard/add-edit-reservation"
                        className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                      >
                        {"Edit"}
                      </Link>
                      <button
                        type="button"
                        className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                      >
                        {"View"}
                      </button>
                    </div>
                  </td>
                </tr>
                <tr className="hover:bg-surface transition-colors duration-state-change">
                  <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                    <span data-design-text-token="label-md">{"#VC-9484"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                    <span data-design-text-token="body-md">{"Vikramaditya Rao"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                    <span data-design-text-token="body-md">{"V Convention"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                    <span data-design-text-token="body-md">{"108 • Vididhillu"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                    <span data-design-text-token="body-md">{"MakeMyTrip"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                    <span data-design-text-token="body-md">{"02 Dec 2026"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                    <span data-design-text-token="body-md">{"04 Dec 2026"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                    <span data-design-text-token="label-md">{"₹15,800"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm">
                      <span data-design-text-token="supporting-sm">{"Pending"}</span>
                    </span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm">
                      <span data-design-text-token="supporting-sm">{"Pending Payment"}</span>
                    </span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-gutter-xs">
                      <Link
                        href="/dashboard/add-edit-reservation"
                        className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                      >
                        {"Edit"}
                      </Link>
                      <button
                        type="button"
                        className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-error-container hover:bg-error-container font-supporting text-supporting-sm"
                      >
                        {"Cancel"}
                      </button>
                    </div>
                  </td>
                </tr>
                <tr className="hover:bg-surface transition-colors duration-state-change">
                  <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                    <span data-design-text-token="label-md">{"#VC-9483"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                    <span data-design-text-token="body-md">{"Priya Sharma"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                    <span data-design-text-token="body-md">{"V Convention"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                    <span data-design-text-token="body-md">{"205 • Deluxe"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                    <span data-design-text-token="body-md">{"Booking.com"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                    <span data-design-text-token="body-md">{"02 Dec 2026"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                    <span data-design-text-token="body-md">{"06 Dec 2026"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                    <span data-design-text-token="label-md">{"₹24,000"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                      <span data-design-text-token="supporting-sm">{"Paid (UPI)"}</span>
                    </span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                      <span data-design-text-token="supporting-sm">{"Confirmed"}</span>
                    </span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-gutter-xs">
                      <Link
                        href="/dashboard/add-edit-reservation"
                        className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                      >
                        {"Edit"}
                      </Link>
                      <button
                        type="button"
                        className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-error-container hover:bg-error-container font-supporting text-supporting-sm"
                      >
                        {"Cancel"}
                      </button>
                    </div>
                  </td>
                </tr>
                <tr className="hover:bg-surface transition-colors duration-state-change">
                  <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                    <span data-design-text-token="label-md">{"#VC-9481"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                    <span data-design-text-token="body-md">{"Meera Nair"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                    <span data-design-text-token="body-md">{"V Convention"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                    <span data-design-text-token="body-md">{"311 • Standard"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                    <span data-design-text-token="body-md">{"Walk-In"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                    <span data-design-text-token="body-md">{"29 Nov 2026"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                    <span data-design-text-token="body-md">{"02 Dec 2026"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                    <span data-design-text-token="label-md">{"₹11,700"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                      <span data-design-text-token="supporting-sm">{"Paid (Cash)"}</span>
                    </span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-surface-muted text-on-surface-muted font-supporting text-supporting-sm">
                      <span data-design-text-token="supporting-sm">{"Checked Out"}</span>
                    </span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-gutter-xs">
                      <Link
                        href="/dashboard/add-edit-reservation"
                        className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                      >
                        {"Edit"}
                      </Link>
                      <button
                        type="button"
                        className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                      >
                        {"View"}
                      </button>
                    </div>
                  </td>
                </tr>
                <tr className="hover:bg-surface transition-colors duration-state-change">
                  <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                    <span data-design-text-token="label-md">{"#VC-9479"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                    <span data-design-text-token="body-md">{"Siddharth Kulkarni"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                    <span data-design-text-token="body-md">{"V Convention"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                    <span data-design-text-token="body-md">{"501 • Suite"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                    <span data-design-text-token="body-md">{"Agoda"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                    <span data-design-text-token="body-md">{"01 Dec 2026"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                    <span data-design-text-token="body-md">{"04 Dec 2026"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                    <span data-design-text-token="label-md">{"₹31,200"}</span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                      <span data-design-text-token="supporting-sm">{"Paid (UPI)"}</span>
                    </span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-info-container text-on-info-container font-supporting text-supporting-sm">
                      <span data-design-text-token="supporting-sm">{"Checked In"}</span>
                    </span>
                  </td>
                  <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-gutter-xs">
                      <Link
                        href="/dashboard/add-edit-reservation"
                        className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                      >
                        {"Edit"}
                      </Link>
                      <button
                        type="button"
                        className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                      >
                        {"View"}
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="px-gutter-xl py-gutter-lg border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
            <p
              data-design-text-token="supporting-sm"
              className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums"
            >
              {"Showing 1–6 of 428 reservations"}
            </p>
            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                disabled={true}
                className="h-9 px-gutter-md rounded-control border border-border bg-surface-muted text-on-surface-muted font-label text-label-md cursor-not-allowed"
              >
                {"Previous"}
              </button>
              <button
                type="button"
                className="h-9 w-9 rounded-control bg-primary text-on-primary font-label text-label-md"
              >
                {"1"}
              </button>
              <button
                type="button"
                className="h-9 w-9 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
              >
                {"2"}
              </button>
              <button
                type="button"
                className="h-9 w-9 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
              >
                {"3"}
              </button>
              <button
                type="button"
                className="h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
              >
                {"Next"}
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

import Link from "next/link";

export function AddEditReservationContent() {
  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl max-w-5xl">
      <div className="sticky top-16 z-10 -mx-gutter-xl -mt-gutter-xl flex flex-col gap-gutter-sm border-b border-border bg-surface/95 px-gutter-xl py-gutter-md backdrop-blur-sm">
        <Link
          href="/dashboard/all-reservations"
          className="inline-flex items-center gap-gutter-xs text-on-surface-muted hover:text-primary w-fit"
        >
          {" "}
          <i data-lucide="arrow-left" className="w-4 h-4" aria-hidden="true"></i>{" "}
          <span data-design-text-token="label-md" className="font-label text-label-md">
            {"Back to All Reservations"}
          </span>{" "}
        </Link>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1
              data-design-text-token="page-title"
              className="font-title text-page-title text-on-surface"
            >
              {"Add / Edit Reservation"}
            </h1>
            <p
              data-design-text-token="body-md"
              className="font-body text-body-md text-on-surface-muted"
            >
              {
                "Create or modify booking dates, room allocation, guest details, and payment status at V Convention."
              }
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm lg:shrink-0">
            <div className="inline-flex items-center p-1 rounded-control bg-surface-muted border border-border">
              <button
                type="button"
                className="px-gutter-md py-1.5 rounded-control bg-surface-card text-on-surface border border-border shadow-sm font-label text-label-md"
              >
                <span data-design-text-token="label-md">{"Edit: #VC-9486"}</span>
              </button>
              <button
                type="button"
                className="px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface font-label text-label-md"
              >
                <span data-design-text-token="label-md">{"New Booking"}</span>
              </button>
            </div>
            <Link
              href="/dashboard/all-reservations"
              className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
            >
              <span data-design-text-token="label-md">{"Cancel"}</span>
            </Link>
            <button
              type="submit"
              form="reservation-form"
              className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
            >
              {" "}
              <i data-lucide="check" className="w-4 h-4" aria-hidden="true"></i>{" "}
              <span data-design-text-token="label-md">{"Save Reservation"}</span>{" "}
            </button>
          </div>
        </div>
      </div>
      <form
        id="reservation-form"
        className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-xl"
      >
        <section className="flex flex-col gap-gutter-lg">
          <div className="pb-gutter-md border-b border-border flex items-center justify-between">
            <div>
              <h2
                data-design-text-token="section-heading"
                className="font-section text-section-heading text-on-surface"
              >
                {"Stay & Room Allocation"}
              </h2>
              <p
                data-design-text-token="supporting-sm"
                className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5"
              >
                {"Booking #VC-9486 • Source: Booking.com"}
              </p>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
              <span data-design-text-token="supporting-sm">{"Confirmed"}</span>
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-guest"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Primary Guest"}
              </label>
              <input
                id="res-guest"
                type="text"
                defaultValue="Rohan Deshmukh"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-phone"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Guest Phone"}
              </label>
              <input
                id="res-phone"
                type="tel"
                defaultValue="+91 98201 44512"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-cat"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Room Category"}
              </label>
              <select
                id="res-cat"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                defaultValue="suite"
              >
                <option value="suite">{"Suite"}</option>
                <option value="deluxe">{"Deluxe"}</option>
                <option value="standard">{"Standard"}</option>
                <option value="vididhillu">{"Vididhillu"}</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-room"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Assigned Room"}
              </label>
              <select
                id="res-room"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                defaultValue="402"
              >
                <option value="402">{"Room 402 — Suite (Clean)"}</option>
                <option value="403">{"Room 403 — Suite (Clean)"}</option>
                <option value="501">{"Room 501 — Suite (Occupied)"}</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-checkin"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Check-In Date"}
              </label>
              <input
                id="res-checkin"
                type="date"
                defaultValue="2026-12-02"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-checkout"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Check-Out Date"}
              </label>
              <input
                id="res-checkout"
                type="date"
                defaultValue="2026-12-05"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>
        </section>
        <section className="flex flex-col gap-gutter-lg pt-gutter-md border-t border-border">
          <div>
            <h2
              data-design-text-token="section-heading"
              className="font-section text-section-heading text-on-surface"
            >
              {"Booking Status & Billing"}
            </h2>
            <p
              data-design-text-token="supporting-sm"
              className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5"
            >
              {"Total tariff, source channel, and reservation state."}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-source"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Booking Source"}
              </label>
              <select
                id="res-source"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                defaultValue="booking"
              >
                <option value="booking">{"Booking.com"}</option>
                <option value="walkin">{"Walk-In"}</option>
                <option value="mmt">{"MakeMyTrip"}</option>
                <option value="agoda">{"Agoda"}</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-amount"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Total Tariff (₹)"}
              </label>
              <input
                id="res-amount"
                type="number"
                defaultValue="28500"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-status"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Reservation Status"}
              </label>
              <select
                id="res-status"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                defaultValue="confirmed"
              >
                <option value="confirmed">{"Confirmed"}</option>
                <option value="checked-in">{"Checked In"}</option>
                <option value="pending">{"Pending Payment"}</option>
                <option value="cancelled">{"Cancelled"}</option>
              </select>
            </div>
          </div>
        </section>
        <footer className="pt-gutter-lg border-t border-border flex items-center justify-end gap-gutter-md">
          <Link
            href="/dashboard/all-reservations"
            className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
          >
            <span data-design-text-token="label-md">{"Cancel"}</span>
          </Link>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
          >
            {" "}
            <i data-lucide="check" className="w-4 h-4" aria-hidden="true"></i>{" "}
            <span data-design-text-token="label-md">{"Save Reservation"}</span>{" "}
          </button>
        </footer>
      </form>
    </main>
  );
}

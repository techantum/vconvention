export function WalkInBookingContent() {
  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="sticky top-16 z-10 -mx-gutter-xl -mt-gutter-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md border-b border-border bg-surface/95 px-gutter-xl py-gutter-md backdrop-blur-sm">
        <div className="flex flex-col gap-gutter-xs">
          <h1
            data-design-text-token="page-title"
            className="font-title text-page-title text-on-surface"
          >
            {"Walk-In Booking"}
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-muted"
          >
            {"Create an instant front-desk reservation and assign an available room."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm sm:shrink-0">
          <button
            data-component-id="button-secondary"
            data-component-type="button"
            data-component-variant="secondary"
            type="reset"
            form="walkin-form"
            className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-surface-card text-on-surface border border-border hover:bg-surface-muted transition-colors duration-state-change"
          >
            {" "}
            <i
              data-lucide="rotate-ccw"
              className="w-4 h-4 text-on-surface-muted"
              aria-hidden="true"
            ></i>{" "}
            <span data-design-text-token="label-md" className="font-label text-label-md">
              {"Reset Form"}
            </span>{" "}
          </button>
          <button
            data-component-id="button-primary"
            data-component-type="button"
            data-component-variant="primary"
            type="submit"
            form="walkin-form"
            className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors duration-state-change"
          >
            {" "}
            <span data-design-text-token="label-md" className="font-label text-label-md">
              {"Confirm Walk-In & Check In"}
            </span>{" "}
          </button>
        </div>
      </div>
      <form id="walkin-form" className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
          <section className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg">
            <header className="border-b border-border pb-gutter-md">
              <h2
                data-design-text-token="section-heading"
                className="font-section text-section-heading text-on-surface"
              >
                {"Stay & Room Selection"}
              </h2>
            </header>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs sm:col-span-2">
                <label
                  htmlFor="hotel-select"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"Hotel / Organisation"}
                </label>
                <select
                  id="hotel-select"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="v-convention">{"V Convention"}</option>
                </select>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="checkin-date"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"Check-In Date"}
                </label>
                <input
                  id="checkin-date"
                  type="date"
                  defaultValue="2026-12-02"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="checkout-date"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"Check-Out Date"}
                </label>
                <input
                  id="checkout-date"
                  type="date"
                  defaultValue="2026-12-04"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="room-category"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"Room Category"}
                </label>
                <select
                  id="room-category"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="suite">{"Suite (₹9,500 / night)"}</option>
                  <option value="deluxe">{"Deluxe (₹6,000 / night)"}</option>
                  <option value="standard">{"Standard (₹3,800 / night)"}</option>
                  <option value="vididhillu">{"Vididhillu (₹7,900 / night)"}</option>
                </select>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="room-number"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"Assign Available Room"}
                </label>
                <select
                  id="room-number"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="404">{"Room 404 — Suite (Ready)"}</option>
                  <option value="405">{"Room 405 — Suite (Ready)"}</option>
                  <option value="408">{"Room 408 — Suite (Ready)"}</option>
                </select>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="adults-count"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"Adults"}
                </label>
                <select
                  id="adults-count"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  defaultValue="2"
                >
                  <option value="1">{"1 Adult"}</option>
                  <option value="2">{"2 Adults"}</option>
                  <option value="3">{"3 Adults"}</option>
                </select>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="children-count"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"Children"}
                </label>
                <select
                  id="children-count"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  defaultValue="0"
                >
                  <option value="0">{"0 Children"}</option>
                  <option value="1">{"1 Child"}</option>
                  <option value="2">{"2 Children"}</option>
                </select>
              </div>
            </div>
            <p className="font-supporting text-supporting-sm text-on-surface-muted">
              EDC card, UPI QR, and remote online options are unavailable until a provider is
              configured and confirms support. Selecting an option does not initiate or confirm a
              payment.
            </p>
          </section>
          <section className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg">
            <header className="border-b border-border pb-gutter-md">
              <h2
                data-design-text-token="section-heading"
                className="font-section text-section-heading text-on-surface"
              >
                {"Guest Information"}
              </h2>
            </header>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="guest-name"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"Full Name"}
                </label>
                <input
                  id="guest-name"
                  type="text"
                  placeholder="Enter guest full name"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="guest-phone"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"Mobile Number"}
                </label>
                <input
                  id="guest-phone"
                  type="tel"
                  placeholder="+91 98765 43210"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="guest-email"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"Email Address"}
                </label>
                <input
                  id="guest-email"
                  type="email"
                  placeholder="guest@domain.com"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="id-type"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"ID Proof Type"}
                </label>
                <select
                  id="id-type"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="aadhaar">{"Aadhaar Card"}</option>
                  <option value="passport">{"Passport"}</option>
                  <option value="dl">{"Driving License"}</option>
                </select>
              </div>
              <div className="flex flex-col gap-gutter-xs sm:col-span-2">
                <label
                  htmlFor="special-requests"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"Special Requests / Notes"}
                </label>
                <textarea
                  id="special-requests"
                  rows={2}
                  placeholder="Early check-in, extra pillow, airport pickup..."
                  className="p-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                ></textarea>
              </div>
            </div>
          </section>
          <section className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg">
            <header className="border-b border-border pb-gutter-md">
              <h2
                data-design-text-token="section-heading"
                className="font-section text-section-heading text-on-surface"
              >
                {"Payment & Billing"}
              </h2>
            </header>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="payment-mode"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"Payment Mode"}
                </label>
                <select
                  id="payment-mode"
                  defaultValue="unconfigured"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="unconfigured" disabled>
                    {"Select payment mode"}
                  </option>
                  <option value="edc_upi">{"UPI QR via EDC (when configured)"}</option>
                  <option value="edc_card">{"Card via EDC terminal (when configured)"}</option>
                  <option value="edc_remote">
                    {"Remote online via EDC (provider support required)"}
                  </option>
                  <option value="cash">{"Cash (manual receipt)"}</option>
                  <option value="later">{"Pay at Checkout"}</option>
                </select>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="advance-amount"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  {"Advance Collected (₹)"}
                </label>
                <input
                  id="advance-amount"
                  type="text"
                  defaultValue="21,280"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>
          </section>
        </div>
        <aside className="lg:col-span-4 bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg sticky top-36">
          <header className="border-b border-border pb-gutter-md">
            <h2
              data-design-text-token="section-heading"
              className="font-section text-section-heading text-on-surface"
            >
              {"Booking Summary"}
            </h2>
            <p
              data-design-text-token="supporting-sm"
              className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5"
            >
              {"V Convention"}
            </p>
          </header>
          <div className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <span
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface-muted"
              >
                {"Room"}
              </span>
              <span
                data-design-text-token="body-md"
                className="font-body text-body-md text-on-surface"
              >
                {"404 • Suite"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface-muted"
              >
                {"Stay Duration"}
              </span>
              <span
                data-design-text-token="body-md"
                className="font-body text-body-md text-on-surface tabular-nums"
              >
                {"2 Nights (02–04 Dec)"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface-muted"
              >
                {"Guests"}
              </span>
              <span
                data-design-text-token="body-md"
                className="font-body text-body-md text-on-surface"
              >
                {"2 Adults, 0 Children"}
              </span>
            </div>
          </div>
          <div className="border-t border-border pt-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span
                data-design-text-token="body-md"
                className="font-body text-body-md text-on-surface-muted"
              >
                {"Room Tariff (2 × ₹9,500)"}
              </span>
              <span
                data-design-text-token="body-md"
                className="font-body text-body-md text-on-surface tabular-nums"
              >
                {"₹19,000"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span
                data-design-text-token="body-md"
                className="font-body text-body-md text-on-surface-muted"
              >
                {"GST (12%)"}
              </span>
              <span
                data-design-text-token="body-md"
                className="font-body text-body-md text-on-surface tabular-nums"
              >
                {"₹2,280"}
              </span>
            </div>
            <div className="border-t border-border pt-gutter-sm mt-gutter-xs flex items-center justify-between">
              <span
                data-design-text-token="card-title"
                className="font-body text-card-title text-on-surface"
              >
                {"Total Payable"}
              </span>
              <span
                data-design-text-token="section-heading"
                className="font-section text-section-heading text-primary tabular-nums"
              >
                {"₹21,280"}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
            <button
              data-component-id="button-primary"
              data-component-type="button"
              data-component-variant="primary"
              type="submit"
              className="w-full inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors duration-state-change"
            >
              {" "}
              <span data-design-text-token="label-md" className="font-label text-label-md">
                {"Confirm Walk-In & Check In"}
              </span>{" "}
            </button>
            <button
              data-component-id="button-secondary"
              data-component-type="button"
              data-component-variant="secondary"
              type="button"
              className="w-full inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-surface-card text-on-surface border border-border hover:bg-surface-muted transition-colors duration-state-change"
            >
              {" "}
              <span data-design-text-token="label-md" className="font-label text-label-md">
                {"Reserve Without Check-In"}
              </span>{" "}
            </button>
          </div>
        </aside>
      </form>
    </main>
  );
}

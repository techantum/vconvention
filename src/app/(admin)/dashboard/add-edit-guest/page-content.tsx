import Link from "next/link";
import { PermissionGate } from "@/components/permissions/permission-gate";

export function AddEditGuestContent() {
  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl max-w-5xl">
      <div className="sticky top-16 z-10 -mx-gutter-xl -mt-gutter-xl flex flex-col gap-gutter-sm border-b border-border bg-surface/95 px-gutter-xl py-gutter-md backdrop-blur-sm">
        <Link
          href="/dashboard/guest-management"
          className="inline-flex items-center gap-gutter-xs text-on-surface-muted hover:text-primary w-fit"
        >
          {" "}
          <i data-lucide="arrow-left" className="w-4 h-4" aria-hidden="true"></i>{" "}
          <span data-design-text-token="label-md" className="font-label text-label-md">
            {"Back to Guest Management"}
          </span>{" "}
        </Link>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1
              data-design-text-token="page-title"
              className="font-title text-page-title text-on-surface"
            >
              {"Add / Edit Guest"}
            </h1>
            <p
              data-design-text-token="body-md"
              className="font-body text-body-md text-on-surface-muted"
            >
              {"Maintain guest KYC details, VIP tier, corporate GSTIN, and booking eligibility."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm lg:shrink-0">
            <div className="inline-flex items-center p-1 rounded-control bg-surface-muted border border-border">
              <PermissionGate permission="guest_management.update">
                <button
                  type="button"
                  className="px-gutter-md py-1.5 rounded-control bg-surface-card text-on-surface border border-border shadow-sm font-label text-label-md"
                >
                  <span data-design-text-token="label-md">{"Edit: Rohan Deshmukh"}</span>
                </button>
              </PermissionGate>
              <PermissionGate permission="guest_management.create">
                <button
                  type="button"
                  className="px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface font-label text-label-md"
                >
                  <span data-design-text-token="label-md">{"Add Guest"}</span>
                </button>
              </PermissionGate>
            </div>
            <Link
              href="/dashboard/guest-management"
              className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
            >
              <span data-design-text-token="label-md">{"Cancel"}</span>
            </Link>
            <PermissionGate permission="guest_management.update">
              <button
                type="submit"
                form="guest-form"
                className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
              >
                {" "}
                <i data-lucide="check" className="w-4 h-4" aria-hidden="true"></i>{" "}
                <span data-design-text-token="label-md">{"Save Guest"}</span>{" "}
              </button>
            </PermissionGate>
          </div>
        </div>
      </div>
      <form
        id="guest-form"
        className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-xl"
      >
        <section className="flex flex-col gap-gutter-lg">
          <div className="pb-gutter-md border-b border-border flex items-center justify-between">
            <div>
              <h2
                data-design-text-token="section-heading"
                className="font-section text-section-heading text-on-surface"
              >
                {"Guest Profile & KYC"}
              </h2>
              <p
                data-design-text-token="supporting-sm"
                className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5"
              >
                {"Verified identity used for fast check-in and GST invoicing."}
              </p>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
              <span data-design-text-token="supporting-sm">{"Active"}</span>
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gst-name"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Full Name"}
              </label>
              <input
                id="gst-name"
                type="text"
                defaultValue="Rohan Deshmukh"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gst-phone"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Mobile Number"}
              </label>
              <input
                id="gst-phone"
                type="tel"
                defaultValue="+91 98201 44512"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gst-email"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Email Address"}
              </label>
              <input
                id="gst-email"
                type="email"
                defaultValue="rohan.deshmukh@enterprise.in"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gst-tier"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Guest Tier"}
              </label>
              <select
                id="gst-tier"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                defaultValue="vip"
              >
                <option value="vip">{"VIP Repeat Guest"}</option>
                <option value="corporate">{"Corporate Account"}</option>
                <option value="regular">{"Regular"}</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gst-idtype"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"ID Proof Type"}
              </label>
              <select
                id="gst-idtype"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                defaultValue="aadhaar"
              >
                <option value="aadhaar">{"Aadhaar Card"}</option>
                <option value="passport">{"Passport"}</option>
                <option value="dl">{"Driving License"}</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gst-idnum"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"ID Number (Masked)"}
              </label>
              <input
                id="gst-idnum"
                type="text"
                defaultValue="XXXX-XXXX-4821"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>
        </section>
        <section className="flex flex-col gap-gutter-lg pt-gutter-md border-t border-border">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md p-gutter-lg rounded-control bg-surface border border-border">
            <div>
              <p
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Guest Account Status"}
              </p>
              <p
                data-design-text-token="supporting-sm"
                className="font-supporting text-supporting-sm text-on-surface-muted"
              >
                {"Disable (Restrict) to flag guest for front-desk approval before future bookings."}
              </p>
            </div>
            <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
              {" "}
              <input
                type="checkbox"
                defaultChecked={true}
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary/30"
              />{" "}
              <span
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Active (Allowed)"}
              </span>{" "}
            </label>
          </div>
        </section>
        <footer className="pt-gutter-lg border-t border-border flex items-center justify-end gap-gutter-md">
          <Link
            href="/dashboard/guest-management"
            className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
          >
            <span data-design-text-token="label-md">{"Cancel"}</span>
          </Link>
          <PermissionGate permission="guest_management.update">
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
            >
              {" "}
              <i data-lucide="check" className="w-4 h-4" aria-hidden="true"></i>{" "}
              <span data-design-text-token="label-md">{"Save Guest"}</span>{" "}
            </button>
          </PermissionGate>
        </footer>
      </form>
    </main>
  );
}

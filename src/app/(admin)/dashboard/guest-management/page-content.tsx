import Link from "next/link";
import { PermissionGate } from "@/components/permissions/permission-gate";

export function GuestManagementContent() {
  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1
            data-design-text-token="page-title"
            className="font-title text-page-title text-on-surface"
          >
            {"Guest Management"}
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-muted"
          >
            {"Verified guest profiles, KYC ID records, and stay history at V Convention."}
          </p>
        </div>
        <button
          data-component-id="button-with-icon"
          type="button"
          className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          {" "}
          <i data-lucide="user-plus" className="w-4 h-4" aria-hidden="true"></i>{" "}
          <span data-design-text-token="label-md" className="font-label text-label-md">
            {"Add Guest"}
          </span>{" "}
        </button>
      </div>
      <section
        aria-label="Guest Directory"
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
              placeholder="Search name, phone, ID..."
              aria-label="Search guests"
              className="h-10 pl-9 pr-gutter-md w-64 rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex flex-wrap items-center gap-gutter-md">
            <select
              aria-label="Filter by Segment"
              className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="all">{"All Segments"}</option>
              <option value="vip">{"VIP"}</option>
              <option value="corporate">{"Corporate"}</option>
              <option value="repeat">{"Repeat Guest"}</option>
            </select>
            <select
              aria-label="Filter by Stay Status"
              className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="all">{"All Stay Statuses"}</option>
              <option value="checked-in">{"Checked-In"}</option>
              <option value="upcoming">{"Upcoming"}</option>
              <option value="past">{"Past Guest"}</option>
            </select>
            <select
              aria-label="Filter by KYC Status"
              className="h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="all">{"All KYC Statuses"}</option>
              <option value="verified">{"Verified"}</option>
              <option value="pending">{"ID Pending"}</option>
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
                  {"Guest"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Contact"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"KYC / ID Proof"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Segment"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Stays & Preference"}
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
                  <p className="font-label text-label-md text-on-surface">{"Arjun Mehta"}</p>
                  <p className="font-supporting text-supporting-sm text-on-surface-muted">
                    {"GST-90421 • Bengaluru"}
                  </p>
                </td>
                <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface tabular-nums whitespace-nowrap">
                  {"+91 98450 22190"}
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                    {"Aadhaar Verified"}
                  </span>
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container font-supporting text-supporting-sm">
                    {"Corporate"}
                  </span>
                </td>
                <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                  {"6 stays • Standard"}
                </td>
                <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end gap-gutter-xs">
                    <PermissionGate permission="guest_management.update">
                      <Link
                        href="/dashboard/add-edit-guest"
                        className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                      >
                        {"Edit"}
                      </Link>
                    </PermissionGate>
                    <button
                      type="button"
                      className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-error-container hover:bg-error-container font-supporting text-supporting-sm"
                    >
                      {"Disable"}
                    </button>
                  </div>
                </td>
              </tr>
              <tr className="hover:bg-surface">
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <p className="font-label text-label-md text-on-surface">{"Neha Verma"}</p>
                  <p className="font-supporting text-supporting-sm text-on-surface-muted">
                    {"GST-88310 • Hyderabad"}
                  </p>
                </td>
                <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface tabular-nums whitespace-nowrap">
                  {"+91 99120 44812"}
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                    {"Passport Verified"}
                  </span>
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm">
                    {"VIP"}
                  </span>
                </td>
                <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                  {"11 stays • Vididhillu"}
                </td>
                <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end gap-gutter-xs">
                    <PermissionGate permission="guest_management.update">
                      <Link
                        href="/dashboard/add-edit-guest"
                        className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                      >
                        {"Edit"}
                      </Link>
                    </PermissionGate>
                    <button
                      type="button"
                      className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-error-container hover:bg-error-container font-supporting text-supporting-sm"
                    >
                      {"Disable"}
                    </button>
                  </div>
                </td>
              </tr>
              <tr className="hover:bg-surface">
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <p className="font-label text-label-md text-on-surface">{"Srinivas Rao"}</p>
                  <p className="font-supporting text-supporting-sm text-on-surface-muted">
                    {"GST-91004 • Chennai"}
                  </p>
                </td>
                <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface tabular-nums whitespace-nowrap">
                  {"+91 94401 77320"}
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm">
                    {"ID Pending"}
                  </span>
                </td>
                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-info-container text-on-info-container font-supporting text-supporting-sm">
                    {"Repeat Guest"}
                  </span>
                </td>
                <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                  {"3 stays • Suite"}
                </td>
                <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end gap-gutter-xs">
                    <PermissionGate permission="guest_management.update">
                      <Link
                        href="/dashboard/add-edit-guest"
                        className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                      >
                        {"Edit"}
                      </Link>
                    </PermissionGate>
                    <button
                      type="button"
                      className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-error-container hover:bg-error-container font-supporting text-supporting-sm"
                    >
                      {"Disable"}
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pagination } from "@/components/ui/pagination";
import { SmartSelect, type SmartSelectOption } from "../all-reservations/page-content";

type GuestSegment = "vip" | "corporate" | "repeat" | "regular";
type GuestIdProofType = "aadhaar" | "passport" | "dl";
type GuestStayStatus = "checked-in" | "upcoming" | "past" | "none";
type GuestStatus = "active" | "disabled";

type GuestDto = {
  id: string;
  guestCode: string;
  fullName: string;
  phone: string;
  email: string;
  segment: GuestSegment;
  segmentLabel: string;
  idProofType: GuestIdProofType;
  idNumber: string;
  kycVerified: boolean;
  kycLabel: string;
  city: string | null;
  preferredCategory: string | null;
  staysCount: number;
  stayStatus: GuestStayStatus;
  status: GuestStatus;
  createdAt: string;
  updatedAt: string;
};

const FLASH_TOAST_KEY = "vconvention.guests.flashToast";

const SEGMENT_OPTIONS: readonly SmartSelectOption[] = [
  { value: "all", label: "All Segments" },
  { value: "vip", label: "VIP" },
  { value: "corporate", label: "Corporate" },
  { value: "repeat", label: "Repeat Guest" },
  { value: "regular", label: "Regular" },
];

const STAY_STATUS_OPTIONS: readonly SmartSelectOption[] = [
  { value: "all", label: "All Stay Statuses" },
  { value: "checked-in", label: "Checked-In" },
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past Guest" },
];

const KYC_STATUS_OPTIONS: readonly SmartSelectOption[] = [
  { value: "all", label: "All KYC Statuses" },
  { value: "verified", label: "Verified" },
  { value: "pending", label: "ID Pending" },
];

class ApiRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    data?: T;
    error?: { message?: string; details?: Array<{ message?: string }> };
  };
  if (!res.ok || !body?.ok || body.data === undefined) {
    let errMsg = body?.error?.message || "Request failed";
    if (Array.isArray(body?.error?.details) && body.error.details.length > 0) {
      errMsg = body.error.details[0]?.message || errMsg;
    }
    throw new ApiRequestError(errMsg, res.status);
  }
  return body.data;
}

function formatIndianPhone(raw: string): string {
  const cleaned = raw.trim().replace(/^\+91/, "").replace(/[\s-]/g, "");
  if (/^\d{10}$/.test(cleaned)) {
    return `+91 ${cleaned.slice(0, 5)} ${cleaned.slice(5)}`;
  }
  return raw || "—";
}

function segmentBadgeClass(segment: GuestSegment): string {
  switch (segment) {
    case "vip":
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm";
    case "corporate":
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container font-supporting text-supporting-sm";
    case "repeat":
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-info-container text-on-info-container font-supporting text-supporting-sm";
    case "regular":
    default:
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-surface-muted text-on-surface-muted font-supporting text-supporting-sm";
  }
}

function kycBadgeClass(kycVerified: boolean): string {
  return kycVerified
    ? "inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm"
    : "inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm";
}

export function GuestManagementContent() {
  const router = useRouter();

  const [guests, setGuests] = useState<GuestDto[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [segmentFilter, setSegmentFilter] = useState("all");
  const [stayStatusFilter, setStayStatusFilter] = useState("all");
  const [kycFilter, setKycFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [toggleTarget, setToggleTarget] = useState<GuestDto | null>(null);
  const [isToggling, setIsToggling] = useState(false);

  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadGuests = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const data = await apiJson<{ guests: GuestDto[] }>("/api/guests");
      setGuests(data.guests ?? []);
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setErrorBanner(err instanceof Error ? err.message : "Failed to load guests.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const flash = window.sessionStorage.getItem(FLASH_TOAST_KEY);
        if (flash) {
          window.sessionStorage.removeItem(FLASH_TOAST_KEY);
          showToast(flash, false);
        }
      } catch {
        // Ignore storage errors
      }
      return loadGuests();
    });

    return () => {
      active = false;
    };
  }, [loadGuests, showToast]);

  const filteredGuests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return guests.filter((guest) => {
      if (segmentFilter !== "all" && guest.segment !== segmentFilter) {
        return false;
      }
      if (stayStatusFilter !== "all" && guest.stayStatus !== stayStatusFilter) {
        return false;
      }
      if (kycFilter !== "all") {
        if (kycFilter === "verified" && !guest.kycVerified) return false;
        if (kycFilter === "pending" && guest.kycVerified) return false;
      }
      if (q) {
        const haystack =
          `${guest.fullName} ${guest.guestCode} ${guest.phone} ${guest.email} ${guest.idNumber} ${guest.city ?? ""} ${guest.preferredCategory ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [guests, kycFilter, searchQuery, segmentFilter, stayStatusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredGuests.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedGuests = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredGuests.slice(start, start + pageSize);
  }, [filteredGuests, pageSize, safePage]);

  async function handleConfirmToggle() {
    if (!toggleTarget || isToggling) return;
    const nextStatus: GuestStatus = toggleTarget.status === "disabled" ? "active" : "disabled";
    setIsToggling(true);
    try {
      await apiJson<{ guest: GuestDto }>(`/api/guests/${encodeURIComponent(toggleTarget.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const label = nextStatus === "disabled" ? "disabled" : "enabled";
      showToast(`Guest ${toggleTarget.fullName} ${label}.`, false);
      setToggleTarget(null);
      await loadGuests();
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      showToast(err instanceof Error ? err.message : "Failed to update guest status.", true);
    } finally {
      setIsToggling(false);
    }
  }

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
          onClick={() => router.push("/dashboard/add-edit-guest?mode=add")}
          className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer"
        >
          <svg
            className="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <line x1="19" x2="19" y1="8" y2="14" />
            <line x1="22" x2="16" y1="11" y2="11" />
          </svg>
          <span data-design-text-token="label-md" className="font-label text-label-md">
            {"Add Guest"}
          </span>
        </button>
      </div>

      {errorBanner ? (
        <div
          role="alert"
          className="px-gutter-lg py-gutter-md rounded-control border border-error/30 bg-error-container text-on-error-container font-body text-body-md flex items-center justify-between gap-gutter-md"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => void loadGuests()}
            className="px-3 py-1 rounded-control border border-error/30 bg-surface-card text-on-surface font-label text-label-md hover:bg-surface-muted"
          >
            Retry
          </button>
        </div>
      ) : null}

      <section
        aria-label="Guest Directory"
        className="bg-surface-card border border-border rounded-card overflow-visible"
      >
        <div className="p-gutter-xl border-b border-border flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="relative flex-1 min-w-[240px]">
            <svg
              className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, phone, ID..."
              aria-label="Search guests"
              className="h-10 pl-9 pr-gutter-md w-full rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex flex-wrap items-center gap-gutter-md">
            <SmartSelect
              id="filter-guest-segment"
              ariaLabel="Filter by Segment"
              value={segmentFilter}
              options={SEGMENT_OPTIONS}
              onChange={(next) => {
                setSegmentFilter(next);
                setPage(1);
              }}
              wrapperClassName="relative min-w-[155px]"
            />
            <SmartSelect
              id="filter-guest-stay-status"
              ariaLabel="Filter by Stay Status"
              value={stayStatusFilter}
              options={STAY_STATUS_OPTIONS}
              onChange={(next) => {
                setStayStatusFilter(next);
                setPage(1);
              }}
              wrapperClassName="relative min-w-[170px]"
            />
            <SmartSelect
              id="filter-guest-kyc"
              ariaLabel="Filter by KYC Status"
              value={kycFilter}
              options={KYC_STATUS_OPTIONS}
              onChange={(next) => {
                setKycFilter(next);
                setPage(1);
              }}
              wrapperClassName="relative min-w-[165px]"
            />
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
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-center"
                >
                  {"Action"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                  >
                    Loading guest directory...
                  </td>
                </tr>
              ) : paginatedGuests.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                  >
                    No guests found matching your filters.
                  </td>
                </tr>
              ) : (
                paginatedGuests.map((guest) => {
                  const isDisabled = guest.status === "disabled";
                  const subtitle = guest.city ? `${guest.guestCode} • ${guest.city}` : guest.guestCode;
                  const staysLabel = `${guest.staysCount} ${guest.staysCount === 1 ? "stay" : "stays"}${
                    guest.preferredCategory ? ` • ${guest.preferredCategory}` : ""
                  }`;

                  return (
                    <tr
                      key={guest.id}
                      className={`hover:bg-surface transition-colors duration-state-change ${
                        isDisabled ? "opacity-75" : ""
                      }`}
                    >
                      <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                        <p className="font-label text-label-md text-on-surface">{guest.fullName}</p>
                        <p className="font-supporting text-supporting-sm text-on-surface-muted">
                          {subtitle}
                          {isDisabled ? " • Disabled" : ""}
                        </p>
                      </td>
                      <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                        <p className="font-body text-body-md text-on-surface tabular-nums">
                          {formatIndianPhone(guest.phone)}
                        </p>
                        <p className="font-supporting text-supporting-sm text-on-surface-muted">
                          {guest.email}
                        </p>
                      </td>
                      <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                        <span className={kycBadgeClass(guest.kycVerified)}>{guest.kycLabel}</span>
                        {guest.idNumber ? (
                          <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5 tabular-nums">
                            {guest.idNumber}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                        <span className={segmentBadgeClass(guest.segment)}>
                          {guest.segmentLabel}
                        </span>
                      </td>
                      <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                        {staysLabel}
                      </td>
                      <td className="py-gutter-md px-gutter-lg text-center whitespace-nowrap">
                        <div className="inline-flex items-center justify-center gap-gutter-xs">
                          <button
                            type="button"
                            onClick={() =>
                              router.push(
                                `/dashboard/add-edit-guest?id=${encodeURIComponent(guest.id)}`,
                              )
                            }
                            className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm cursor-pointer"
                          >
                            {"Edit"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setToggleTarget(guest)}
                            className={`h-8 px-gutter-md rounded-control border border-border bg-surface-card font-supporting text-supporting-sm cursor-pointer ${
                              isDisabled
                                ? "text-on-success-container hover:bg-success-container"
                                : "text-on-error-container hover:bg-error-container"
                            }`}
                          >
                            {isDisabled ? "Enable" : "Disable"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={safePage}
          pageSize={pageSize}
          totalItems={filteredGuests.length}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
          itemLabel="guests"
        />
      </section>

      {toggleTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="toggle-guest-status-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4"
        >
          <div className="w-full max-w-md rounded-card border border-border bg-surface-card p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-1.5">
              <h2
                id="toggle-guest-status-title"
                className="font-section text-section-heading text-on-surface"
              >
                {toggleTarget.status === "disabled" ? "Enable Guest Profile" : "Disable Guest Profile"}
              </h2>
              <p className="font-body text-body-md text-on-surface-muted">
                {toggleTarget.status === "disabled"
                  ? `Are you sure you want to enable ${toggleTarget.fullName} (${toggleTarget.guestCode}) for standard front-desk bookings?`
                  : `Are you sure you want to disable ${toggleTarget.fullName} (${toggleTarget.guestCode})? This flags the profile for front-desk review.`}
              </p>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                disabled={isToggling}
                onClick={() => setToggleTarget(null)}
                className="h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isToggling}
                onClick={() => void handleConfirmToggle()}
                className={`h-9 px-gutter-md rounded-control font-label text-label-md disabled:opacity-60 ${
                  toggleTarget.status === "disabled"
                    ? "bg-primary text-on-primary hover:bg-primary-hover"
                    : "bg-error text-on-primary hover:opacity-90"
                }`}
              >
                {isToggling
                  ? "Updating..."
                  : toggleTarget.status === "disabled"
                    ? "Confirm Enable"
                    : "Confirm Disable"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div
          id="guests-toast"
          role="status"
          aria-live="polite"
          style={
            toast.isError
              ? undefined
              : {
                  backgroundColor: "#DCFCE7",
                  color: "#166534",
                  borderColor: "#86EFAC",
                }
          }
          className={`fixed top-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 px-gutter-lg py-gutter-md rounded-control border shadow-lg font-label text-label-md flex items-center gap-2 ${
            toast.isError
              ? "bg-error-container text-on-error-container border-error/30"
              : ""
          }`}
        >
          {!toast.isError ? (
            <svg
              style={{ color: "#16A34A" }}
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          ) : null}
          <span>{toast.message}</span>
        </div>
      ) : null}
    </main>
  );
}

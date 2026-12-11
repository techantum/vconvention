"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";

type FilterOption = {
  value: string;
  label: string;
};

type GuestSegment = "vip" | "corporate" | "repeat" | "regular";
type GuestIdProofType = "aadhaar" | "passport" | "dl";
type GuestStayStatus = "checked-in" | "upcoming" | "past" | "none";
type GuestStatus = "active" | "disabled";

type GuestDto = {
  id: string;
  hotelId: string | null;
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
const EDIT_GUEST_ID_KEY = "vconvention.guests.editGuestId";

type OrganisationOption = {
  id: string;
  name: string;
};

const STAY_STATUS_OPTIONS: readonly FilterOption[] = [
  { value: "all", label: "All Stay Statuses" },
  { value: "checked-in", label: "Checked-In" },
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past Guest" },
];

const KYC_STATUS_OPTIONS: readonly FilterOption[] = [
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

function formatIdProofTypeLabel(idProofType: string): string {
  const normalized = idProofType.trim().toLowerCase();
  if (normalized === "aadhaar") return "Aadhaar Card";
  if (normalized === "passport") return "Passport";
  if (normalized === "dl") return "Driving License";
  if (!normalized) return "—";
  return normalized
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
import { PermissionGate } from "@/components/permissions/permission-gate";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";

export function GuestManagementContent() {
  const router = useRouter();

  const [guests, setGuests] = useState<GuestDto[]>([]);
  const [organisations, setOrganisations] = useState<OrganisationOption[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [organisationFilter, setOrganisationFilter] = useState("all");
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
      const data = await apiJson<{ guests: GuestDto[]; hotels?: OrganisationOption[] }>("/api/guests");
      const fetchedHotels = data.hotels ?? [];
      setGuests(data.guests ?? []);
      setOrganisations(fetchedHotels);
      if (fetchedHotels.length > 0) {
        setOrganisationFilter((prev) =>
          prev === "all" ? pickDefaultVConventionHotelId(fetchedHotels) : prev,
        );
      }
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
      if (organisationFilter !== "all" && guest.hotelId !== organisationFilter) {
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
  }, [guests, kycFilter, organisationFilter, searchQuery, stayStatusFilter]);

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
            {"Verified guest profiles, KYC ID records, and stay history at our hotels."}
          </p>
        </div>
        <PermissionGate permission="guest_management.create">
          <Button
            data-component-id="button-with-icon"
            type="button"
            variant="primary"
            size="md"
            onClick={() =>
              router.push(
                organisationFilter !== "all"
                  ? `/dashboard/add-guest?hotelId=${encodeURIComponent(organisationFilter)}`
                  : "/dashboard/add-guest",
              )
            }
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
          </Button>
        </PermissionGate>
      </div>

      {errorBanner ? (
        <div
          role="alert"
          className="px-gutter-lg py-gutter-md rounded-control border border-error/30 bg-error-container text-on-error-container font-body text-body-md flex items-center justify-between gap-gutter-md"
        >
          <span>{errorBanner}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadGuests()}
            className="border-error/30"
          >
            Retry
          </Button>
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
            <Select
              id="filter-guest-organisation"
              aria-label="Filter by Organisation"
              value={organisationFilter}
              onChange={(e) => {
                setOrganisationFilter(e.target.value);
                setPage(1);
              }}
              wrapperClassName="relative min-w-[180px]"
              className="h-10 w-full pl-gutter-md pr-9"
              iconClassName="w-4 h-4 right-3"
            >
              <option value="all">All Organisations</option>
              {organisations.map((org) => (
                <option key={org.id} value={org.id}>
                  {displayHotelName(org.name)}
                </option>
              ))}
            </Select>
            <Select
              id="filter-guest-stay-status"
              aria-label="Filter by Stay Status"
              value={stayStatusFilter}
              onChange={(e) => {
                setStayStatusFilter(e.target.value);
                setPage(1);
              }}
              wrapperClassName="relative min-w-[170px]"
              className="h-10 w-full pl-gutter-md pr-9"
              iconClassName="w-4 h-4 right-3"
            >
              {STAY_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
            <Select
              id="filter-guest-kyc"
              aria-label="Filter by KYC Status"
              value={kycFilter}
              onChange={(e) => {
                setKycFilter(e.target.value);
                setPage(1);
              }}
              wrapperClassName="relative min-w-[165px]"
              className="h-10 w-full pl-gutter-md pr-9"
              iconClassName="w-4 h-4 right-3"
            >
              {KYC_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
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
                  {"ID Proof"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Stays & Preference"}
                </th>
                <PermissionGate permission="guest_management.update" hotelId={organisationFilter === "all" ? undefined : organisationFilter}>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-center"
                  >
                    {"Action"}
                  </th>
                </PermissionGate>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                  >
                    Loading guest directory...
                  </td>
                </tr>
              ) : paginatedGuests.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                  >
                    No guests found matching your filters.
                  </td>
                </tr>
              ) : (
                paginatedGuests.map((guest) => {
                  const isDisabled = guest.status === "disabled";
                  const subtitle = [guest.city ?? "", isDisabled ? "Disabled" : ""]
                    .filter(Boolean)
                    .join(" • ");
                  const staysLabel = `${guest.staysCount} ${guest.staysCount === 1 ? "stay" : "stays"}${guest.preferredCategory ? ` • ${guest.preferredCategory}` : ""
                    }`;

                  return (
                    <tr
                      key={guest.id}
                      className={`hover:bg-surface transition-colors duration-state-change ${isDisabled ? "opacity-75" : ""
                        }`}
                    >
                      <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                        <p className="font-label text-label-md text-on-surface">{guest.fullName}</p>
                        {subtitle ? (
                          <p className="font-supporting text-supporting-sm text-on-surface-muted">
                            {subtitle}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                        <p className="font-body text-body-md text-on-surface tabular-nums">
                          {formatIndianPhone(guest.phone)}
                        </p>
                        <p className="font-supporting text-supporting-sm text-on-surface-muted">
                          {guest.email}
                        </p>
                      </td>
                      <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                        {formatIdProofTypeLabel(guest.idProofType)}
                      </td>
                      <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                        {staysLabel}
                      </td>
                      <PermissionGate permission="guest_management.update" hotelId={guest.hotelId}>
                        <td className="py-gutter-md px-gutter-lg text-center whitespace-nowrap">
                          <div className="inline-flex items-center justify-center gap-gutter-xs">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                try {
                                  window.sessionStorage.setItem(EDIT_GUEST_ID_KEY, guest.id);
                                } catch {
                                  // Ignore storage errors
                                }
                                router.push("/dashboard/edit-guest");
                              }}
                            >
                              {"Edit"}
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => setToggleTarget(guest)}
                              className={
                                isDisabled
                                  ? "text-on-success-container hover:bg-success-container"
                                  : "text-on-error-container hover:bg-error-container"
                              }
                            >
                              {isDisabled ? "Enable" : "Disable"}
                            </Button>
                          </div>
                        </td>
                      </PermissionGate>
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
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isToggling}
                onClick={() => setToggleTarget(null)}
                className="h-9 px-gutter-md font-label text-label-md"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={toggleTarget.status === "disabled" ? "primary" : "danger"}
                size="sm"
                disabled={isToggling}
                onClick={() => void handleConfirmToggle()}
                className="h-9 px-gutter-md font-label text-label-md"
              >
                {isToggling
                  ? "Updating..."
                  : toggleTarget.status === "disabled"
                    ? "Confirm Enable"
                    : "Confirm Disable"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <Toast
          message={toast.message}
          variant={toast.isError ? "error" : "success"}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </main>
  );
}

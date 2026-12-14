"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { setRouteState } from "@/lib/navigation/clean-route-state";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";

type HotelOption = {
  id: string;
  name: string;
  code: string;
  checkOutTime: string;
};

type CategoryOption = {
  id: string;
  hotelId: string;
  name: string;
  baseRate: number;
};

type StayExtensionDto = {
  id: string;
  hotelId: string;
  hotelName: string;
  categoryId: string;
  categoryName: string;
  bookingCode: string;
  guestName: string;
  originalRoomId: string;
  originalRoomNumber: string;
  assignedRoomId: string;
  assignedRoomNumber: string;
  previousCheckoutDate: string;
  previousCheckoutTime: string;
  requestedCheckoutDate: string;
  requestedCheckoutTime: string;
  extraNights: number;
  nightlyRate: number;
  additionalTariff: number;
  additionalGst: number;
  additionalCharges: number;
  availabilityKey: "same-room" | "transfer" | "unavailable";
  availabilityLabel: string;
  availabilityTone: "success" | "warning" | "error";
  status: "pending" | "confirmed" | "rejected";
  statusLabel: string;
  statusTone: "warning" | "success" | "error";
  remarks: string | null;
  rejectionReason: string | null;
  createdAt: string;
};

type StayExtensionsWorkspaceResponse = {
  hotels: HotelOption[];
  categories: CategoryOption[];
  extensions: StayExtensionDto[];
};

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

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function formatDateShort(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatTime12(time24: string): string {
  const [hRaw, mRaw] = time24.split(":");
  const h24 = Number(hRaw);
  const mins = (mRaw ?? "00").slice(0, 2).padStart(2, "0");
  if (!Number.isFinite(h24)) return time24;
  const meridiem = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins} ${meridiem}`;
}

function availabilityBadgeClass(tone: "success" | "warning" | "error"): string {
  if (tone === "error") {
    return "inline-flex items-center px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-supporting text-supporting-sm";
  }
  if (tone === "warning") {
    return "inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm";
  }
  return "inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm";
}

export function StayExtensionsContent() {
  const router = useRouter();

  const [hotels, setHotels] = useState<HotelOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [extensions, setExtensions] = useState<StayExtensionDto[]>([]);

  const [hotelFilter, setHotelFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    async function consumeFlashToast() {
      await Promise.resolve();
      if (!active) return;
      try {
        const flash = window.sessionStorage.getItem("vconvention.stayExtensions.flashToast");
        if (flash) {
          window.sessionStorage.removeItem("vconvention.stayExtensions.flashToast");
          setToast({ message: flash, isError: false });
        }
      } catch {
        // Ignore storage restrictions
      }
    }
    void consumeFlashToast();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchExtensions = useCallback(async () => {
    const params = new URLSearchParams();
    if (hotelFilter !== "all") params.set("hotelId", hotelFilter);
    if (categoryFilter !== "all") params.set("categoryId", categoryFilter);
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    params.set("activeOnly", "true");

    const qs = params.toString();
    return apiJson<StayExtensionsWorkspaceResponse>(`/api/stay-extensions${qs ? `?${qs}` : ""}`);
  }, [hotelFilter, categoryFilter, searchQuery]);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const data = await fetchExtensions();
      setHotels(data.hotels);
      setCategories(data.categories);
      setExtensions(data.extensions);
      if (hotelFilter === "all" && data.hotels.length > 0) {
        setHotelFilter(pickDefaultVConventionHotelId(data.hotels));
      }
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setErrorBanner(err instanceof Error ? err.message : "Failed to load stay extensions.");
    } finally {
      setLoading(false);
    }
  }, [fetchExtensions, router]);

  useEffect(() => {
    let cancelled = false;
    void fetchExtensions()
      .then((data) => {
        if (cancelled) return;
        setErrorBanner(null);
        setHotels(data.hotels);
        setCategories(data.categories);
        setExtensions(data.extensions);
        if (hotelFilter === "all" && data.hotels.length > 0) {
          setHotelFilter(pickDefaultVConventionHotelId(data.hotels));
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setErrorBanner(err instanceof Error ? err.message : "Failed to load stay extensions.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchExtensions, router]);

  const hotelNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of hotels) map.set(h.id, h.name);
    return map;
  }, [hotels]);

  const defaultHotelId = useMemo(
    () => pickDefaultVConventionHotelId(hotels),
    [hotels],
  );

  const hotelScopedCategories = useMemo(() => {
    const activeHotelId = hotelFilter === "all" ? defaultHotelId : hotelFilter;
    if (!activeHotelId) return categories;
    return categories.filter((c) => c.hotelId === activeHotelId);
  }, [categories, hotelFilter, defaultHotelId]);

  const subtitleHotelName = useMemo(() => {
    const activeHotelId = hotelFilter === "all" ? defaultHotelId : hotelFilter;
    if (activeHotelId) {
      const matched = hotels.find((h) => h.id === activeHotelId);
      if (matched) return displayHotelName(matched.name);
    }
    return "VConvention";
  }, [hotels, hotelFilter, defaultHotelId]);

  const hasActiveFilters = Boolean(
    (defaultHotelId && hotelFilter !== "all" && hotelFilter !== defaultHotelId) ||
      categoryFilter !== "all" ||
      searchQuery.trim() !== "",
  );

  function handleResetFilters() {
    setHotelFilter(defaultHotelId || "all");
    setCategoryFilter("all");
    setSearchQuery("");
    setPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(extensions.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedExtensions = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return extensions.slice(start, start + pageSize);
  }, [extensions, safePage, pageSize]);

  const newExtensionHref = "/dashboard/stay-extensions/create";

  return (
    <main className="flex-1 p-gutter-xl pb-24 flex flex-col gap-gutter-xl">
      <div className="sticky top-16 z-10 -mx-gutter-xl -mt-gutter-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg border-b border-border bg-surface/95 px-gutter-xl py-gutter-md backdrop-blur-sm">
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
            {`Review checked-in stay extension requests, verify availability, and recalculate charges for ${subtitleHotelName}.`}
          </p>
        </div>
        <PermissionGate permission="stay_extensions.create">
          <button
            type="button"
            onClick={() => {
              setRouteState("stay-extension-prefill", {});
              setRouteState("stay-extensions", {
                hotelId: hotelFilter !== "all" ? hotelFilter : undefined,
              });
              router.push(newExtensionHref);
            }}
            className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer shrink-0"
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
              <path d="M8 2v4" />
              <path d="M16 2v4" />
              <rect width="18" height="18" x="3" y="4" rx="2" />
              <path d="M3 10h18" />
              <path d="M12 14v4" />
              <path d="M10 16h4" />
            </svg>
            <span data-design-text-token="label-md" className="font-label text-label-md">
              {"New Extension"}
            </span>
          </button>
        </PermissionGate>
      </div>

      {errorBanner ? (
        <div
          role="alert"
          className="px-gutter-lg py-gutter-md rounded-control border border-error/30 bg-error-container text-on-error-container font-body text-body-md flex items-center justify-between gap-gutter-md"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            className="px-3 py-1 rounded-control border border-error/30 bg-surface-card text-on-surface font-label text-label-md hover:bg-surface-muted cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : null}

      <section
        aria-label="Extension Requests"
        className="bg-surface-card border border-border rounded-card overflow-visible"
      >
        <div className="p-gutter-lg border-b border-border flex flex-wrap items-center gap-gutter-md">
          <div className="relative flex-1 min-w-[220px]">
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
              placeholder="Search booking ID, room, or guest..."
              aria-label="Search stay extensions"
              className="h-10 pl-9 pr-gutter-md w-full rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-colors duration-state-change"
            />
          </div>
          <div className="flex flex-wrap items-center gap-gutter-md">
            <Select
              aria-label="Filter by Hotel or Organization"
              value={hotelFilter}
              onChange={(e) => {
                const nextHotel = e.target.value;
                setHotelFilter(nextHotel);
                if (
                  nextHotel !== "all" &&
                  categoryFilter !== "all" &&
                  !categories.some((c) => c.id === categoryFilter && c.hotelId === nextHotel)
                ) {
                  setCategoryFilter("all");
                }
                setPage(1);
              }}
              wrapperClassName="relative inline-flex items-center shrink-0"
              className="pl-3 pr-9 w-auto whitespace-nowrap"
              iconClassName="w-4 h-4 right-3"
            >
              {hotels.length === 0 ? (
                <option value="all">{"VConvention"}</option>
              ) : (
                hotels.map((hotel) => (
                  <option key={hotel.id} value={hotel.id}>
                    {displayHotelName(hotel.name)}
                  </option>
                ))
              )}
            </Select>
            <Select
              aria-label="Filter by Room Category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              wrapperClassName="relative inline-flex items-center shrink-0 w-full sm:w-[280px] max-w-full"
              className="pl-3 pr-9 w-full"
              iconClassName="w-4 h-4 right-3"
            >
              <option value="all">{"All Categories"}</option>
              {hotelScopedCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {hotelFilter === "all" && hotels.length > 1
                    ? `${cat.name} (${hotelNameById.get(cat.hotelId) ?? "Hotel"})`
                    : cat.name}
                </option>
              ))}
            </Select>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center justify-center h-10 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md whitespace-nowrap cursor-pointer"
              >
                {"Reset Filters"}
              </button>
            ) : null}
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
                  {"S.No"}
                </th>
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
                  {"Requested Checkout"}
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
                  {"Additional Charges"}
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
                    colSpan={8}
                    className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                  >
                    Loading stay extensions...
                  </td>
                </tr>
              ) : paginatedExtensions.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                  >
                    No stay extension requests found. Click New Extension to create one.
                  </td>
                </tr>
              ) : (
                paginatedExtensions.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-surface">
                    <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                      {(safePage - 1) * pageSize + idx + 1}
                    </td>
                    <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                      {item.bookingCode}
                    </td>
                    <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                      <p className="font-label text-label-md text-on-surface">
                        {`Room ${item.assignedRoomNumber} • ${item.categoryName}`}
                      </p>
                      <p className="font-supporting text-supporting-sm text-on-surface-muted">
                        {`${item.guestName} • ${item.hotelName}`}
                      </p>
                    </td>
                    <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                      {`${formatDateShort(item.previousCheckoutDate)} • ${formatTime12(item.previousCheckoutTime)}`}
                    </td>
                    <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                      {`${formatDateShort(item.requestedCheckoutDate)} • ${formatTime12(item.requestedCheckoutTime)}`}
                    </td>
                    <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                      <span className={availabilityBadgeClass(item.availabilityTone)}>
                        {item.availabilityLabel}
                      </span>
                    </td>
                    <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                      {formatInr(item.additionalCharges)}
                    </td>
                    <td className="py-gutter-md px-gutter-lg text-center whitespace-nowrap">
                      <div className="inline-flex items-center justify-center gap-gutter-sm">
                        <button
                          type="button"
                          onClick={() => {
                            setRouteState("stay-extensions", { id: item.id });
                            router.push("/dashboard/stay-extensions/edit");
                          }}
                          className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer"
                        >
                          {"Edit"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRouteState("stay-extensions", { id: item.id });
                            router.push("/dashboard/stay-extensions/history");
                          }}
                          className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer"
                        >
                          {"History"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={safePage}
          pageSize={pageSize}
          pageSizeOptions={[5, 10, 15, 20]}
          totalItems={extensions.length}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
          itemLabel="extensions"
        />
      </section>

      {toast ? (
        <div
          id="stay-extensions-toast"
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

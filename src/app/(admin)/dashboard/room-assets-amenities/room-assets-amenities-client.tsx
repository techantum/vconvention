"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Pagination } from "@/components/ui/pagination";
import { PermissionGate } from "@/components/permissions/permission-gate";

export type RoomAssetAmenityRecord = {
  id: string;
  hotelId: string | null;
  itemTypeId: string | null;
  itemTypeLabel: string;
  kind: string;
  name: string;
  description?: string | null;
  skuPrefix: string | null;
  expectedQuantity?: number;
  replacementCost: number | null;
  roomCategories: string[];
  isMandatory?: boolean;
  isActive: boolean;
};

export type HotelFilterOption = {
  id: string;
  code: string;
  name: string;
};

export type DropdownItemTypeOption = {
  id: string;
  label: string;
  value: string;
  itemType: string;
  status: "Active" | "Inactive";
  sortOrder: number;
};

export function RoomAssetsAmenitiesClient({
  initialItems,
  initialHotels = [],
}: {
  initialItems: RoomAssetAmenityRecord[];
  initialHotels?: HotelFilterOption[];
}) {
  const [items, setItems] = useState<RoomAssetAmenityRecord[]>(initialItems);
  const [hotels, setHotels] = useState<HotelFilterOption[]>(initialHotels);
  const [selectedHotelId, setSelectedHotelId] = useState<string>("all");
  const [hotelDropdownOpen, setHotelDropdownOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"amenities" | "assets">("amenities");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 2400);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/room-assets-amenities", { credentials: "same-origin", cache: "no-store" })
      .then((res) => res.json())
      .then((body: { ok?: boolean; data?: { items?: RoomAssetAmenityRecord[] } }) => {
        if (active && body.ok && Array.isArray(body.data?.items)) {
          setItems(body.data.items);
        }
      })
      .catch(() => undefined);
    fetch("/api/hotels?status=active", { credentials: "same-origin", cache: "no-store" })
      .then((res) => res.json())
      .then((body: { ok?: boolean; data?: { hotels?: HotelFilterOption[] } }) => {
        if (active && body.ok && Array.isArray(body.data?.hotels)) {
          setHotels(body.data.hotels);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const hotelNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const hotel of hotels) {
      map.set(hotel.id, hotel.name);
    }
    return map;
  }, [hotels]);

  const { amenities, assets } = useMemo(() => {
    const hotelFiltered =
      selectedHotelId === "all"
        ? items
        : items.filter((item) => item.hotelId === selectedHotelId);
    return {
      amenities: hotelFiltered.filter((item) => item.kind !== "Asset"),
      assets: hotelFiltered.filter((item) => item.kind === "Asset"),
    };
  }, [items, selectedHotelId]);

  const displayedItems = useMemo(() => {
    const base = activeTab === "amenities" ? amenities : assets;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.description ?? "").toLowerCase().includes(q) ||
        item.itemTypeLabel.toLowerCase().includes(q) ||
        (item.skuPrefix ?? "").toLowerCase().includes(q),
    );
  }, [activeTab, amenities, assets, search]);

  const totalPages = Math.max(1, Math.ceil(displayedItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return displayedItems.slice(start, start + pageSize);
  }, [displayedItems, pageSize, safePage]);

  async function toggleStatus(item: RoomAssetAmenityRecord) {
    setBusyId(item.id);
    try {
      const response = await fetch(`/api/room-assets-amenities/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        data?: { item?: RoomAssetAmenityRecord };
        error?: { message?: string };
      };
      if (!response.ok || !body.ok || !body.data?.item) {
        throw new Error(body.error?.message ?? "Failed to update status.");
      }

      const updated = body.data.item;
      setItems((current) => current.map((row) => (row.id === updated.id ? updated : row)));
      showToast(updated.isActive ? "Item enabled" : "Item disabled");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Failed to update status.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
      <div className="sticky top-16 z-10 -mx-4 -mt-4 flex flex-col gap-4 border-b border-border bg-surface px-4 py-4 sm:-mx-6 sm:-mt-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
            Room Assets &amp; Amenities
          </h1>
          <p className="text-sm leading-5 text-on-surface-muted">
            Configure guest amenities and track physical room assets.
          </p>
        </div>
        <PermissionGate permission={["room_assets_amenities.create", "room_operations_audits.create"]}>
          <Link
            href={
              (() => {
                const base =
                  activeTab === "amenities"
                    ? "/dashboard/room-assets-amenities/create-amenity"
                    : "/dashboard/room-assets-amenities/create-asset";
                return selectedHotelId !== "all"
                  ? `${base}?hotelId=${encodeURIComponent(selectedHotelId)}`
                  : base;
              })()
            }
            className="inline-flex h-10 items-center justify-center gap-2 rounded-control bg-primary px-4 text-[13px] font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="M12 5v14" />
            </svg>
            <span>{activeTab === "amenities" ? "Add Amenity" : "Add Asset"}</span>
          </Link>
        </PermissionGate>
      </div>

      <section
        aria-label="Room Assets and Amenities Registry"
        className="overflow-hidden rounded-card border border-border bg-surface-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 sm:px-6">
          <div
            role="tablist"
            aria-label="Registry View"
            className="inline-flex w-full rounded-control border border-border bg-surface-muted p-1 sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "amenities"}
              onClick={() => {
                setActiveTab("amenities");
                setPage(1);
              }}
              className={`h-8 flex-1 rounded-control px-4 text-[13px] font-medium whitespace-nowrap transition-colors sm:flex-initial ${
                activeTab === "amenities"
                  ? "bg-surface-card text-on-surface shadow-sm"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              Amenities ({activeTab === "amenities" ? displayedItems.length : amenities.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "assets"}
              onClick={() => {
                setActiveTab("assets");
                setPage(1);
              }}
              className={`h-8 flex-1 rounded-control px-4 text-[13px] font-medium whitespace-nowrap transition-colors sm:flex-initial ${
                activeTab === "assets"
                  ? "bg-surface-card text-on-surface shadow-sm"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              Room Assets ({activeTab === "assets" ? displayedItems.length : assets.length})
            </button>
          </div>

          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <div className="relative flex w-full items-center sm:w-auto">
              <select
                aria-label="Filter by Hotel"
                aria-expanded={hotelDropdownOpen}
                value={selectedHotelId}
                onMouseDown={() => setHotelDropdownOpen((prev) => !prev)}
                onKeyDown={(e) => {
                  if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key)) {
                    setHotelDropdownOpen(true);
                  } else if (e.key === "Escape" || e.key === "Tab") {
                    setHotelDropdownOpen(false);
                  }
                }}
                onChange={(e) => {
                  setHotelDropdownOpen(false);
                  setSelectedHotelId(e.target.value);
                  setPage(1);
                }}
                onBlur={() => setHotelDropdownOpen(false)}
                style={{ backgroundImage: "none" }}
                className="h-10 w-full cursor-pointer appearance-none rounded-control border border-border bg-surface-card pr-8 pl-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:w-56"
              >
                <option value="all">All Hotels</option>
                {hotels.map((hotel) => (
                  <option key={hotel.id} value={hotel.id}>
                    {hotel.name} ({hotel.code})
                  </option>
                ))}
              </select>
              <svg
                className={`pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-on-surface-muted transition-transform duration-state-change ${
                  hotelDropdownOpen ? "rotate-180" : ""
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>

            <div className="relative w-full sm:w-auto">
              <svg
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-on-surface-muted"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={
                  activeTab === "amenities" ? "Search amenities..." : "Search room assets..."
                }
                aria-label={
                  activeTab === "amenities" ? "Search amenities" : "Search room assets"
                }
                className="h-10 w-full rounded-control border border-border bg-surface-card pr-3 pl-9 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:w-56"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                <th
                  scope="col"
                  className="w-[26%] px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                >
                  {activeTab === "amenities" ? "Amenity Name" : "Asset Name"}
                </th>
                <th
                  scope="col"
                  className="w-[14%] px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                >
                  Item Type
                </th>
                <th
                  scope="col"
                  className="w-[22%] px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                >
                  Mapped Categories
                </th>
                <th
                  scope="col"
                  className="w-[9%] px-4 py-3 text-center text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                >
                  Expected Qty
                </th>
                <th
                  scope="col"
                  className="w-[11%] px-4 py-3 text-right text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                >
                  Replacement Cost
                </th>
                <th
                  scope="col"
                  className="w-[8%] px-4 py-3 text-center text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                >
                  Status
                </th>
                <th
                  scope="col"
                  className="w-[10%] px-4 py-3 text-right text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                >
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-on-surface-muted">
                    {activeTab === "amenities"
                      ? "No amenities created yet. Click Add Asset / Amenity to create one."
                      : "No room assets created yet. Click Add Asset / Amenity to create one."}
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item) => (
                  <tr key={item.id} className="transition-colors duration-150 hover:bg-surface">
                    <td className="px-4 py-3.5 align-middle text-[13px] font-medium text-on-surface">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate">{item.name}</span>
                          <span
                            className={
                              item.isMandatory === false
                                ? "shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-normal text-on-surface-muted"
                                : "shrink-0 rounded-full bg-primary-container px-2 py-0.5 text-[11px] font-normal text-primary"
                            }
                          >
                            {item.isMandatory === false ? "Optional" : "Mandatory"}
                          </span>
                        </div>
                        {item.description ? (
                          <span
                            className="line-clamp-1 max-w-xs text-xs font-normal text-on-surface-muted"
                            title={item.description}
                          >
                            {item.description}
                          </span>
                        ) : null}
                        {item.hotelId && hotelNameById.get(item.hotelId) ? (
                          <span className="text-xs font-normal text-on-surface-muted">
                            {hotelNameById.get(item.hotelId)}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle text-sm whitespace-nowrap text-on-surface-muted">
                      {item.itemTypeLabel}
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.roomCategories.length === 0 ? (
                          <span className="text-xs text-on-surface-muted">—</span>
                        ) : (
                          item.roomCategories.map((cat) => (
                            <span
                              key={cat}
                              className="inline-flex items-center rounded-full bg-surface-muted px-2.5 py-0.5 text-xs whitespace-nowrap text-on-surface"
                            >
                              {cat}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle text-center text-sm whitespace-nowrap text-on-surface tabular-nums">
                      {item.expectedQuantity ?? 1}
                    </td>
                    <td className="px-4 py-3.5 align-middle text-right text-sm whitespace-nowrap text-on-surface tabular-nums">
                      {item.replacementCost != null
                        ? `₹${item.replacementCost.toLocaleString("en-IN")}`
                        : "—"}
                    </td>
                    <td className="px-4 py-3.5 align-middle text-center whitespace-nowrap">
                      <span
                        className={
                          item.isActive
                            ? "inline-flex min-w-[72px] items-center justify-center rounded-full bg-success-container px-2.5 py-1 text-xs font-medium text-on-success-container"
                            : "inline-flex min-w-[72px] items-center justify-center rounded-full bg-surface-muted px-2.5 py-1 text-xs font-medium text-on-surface-muted"
                        }
                      >
                        {item.isActive ? "Active" : "Disabled"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                      <PermissionGate
                        permission={["room_assets_amenities.update", "room_operations_audits.update"]}
                        hotelId={item.hotelId}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            href={
                              activeTab === "amenities"
                                ? `/dashboard/room-assets-amenities/edit-amenity/${encodeURIComponent(item.id)}`
                                : `/dashboard/room-assets-amenities/edit-asset/${encodeURIComponent(item.id)}`
                            }
                            className="inline-flex h-8 min-w-[52px] items-center justify-center rounded-control border border-border bg-surface-card px-3 text-xs font-medium text-on-surface hover:bg-surface-muted"
                          >
                            Edit
                          </Link>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void toggleStatus(item)}
                            className="inline-flex h-8 min-w-[68px] cursor-pointer items-center justify-center rounded-control border border-border bg-surface-card px-3 text-xs font-medium text-on-surface hover:bg-surface-muted disabled:opacity-60"
                          >
                            {item.isActive ? "Disable" : "Enable"}
                          </button>
                        </div>
                      </PermissionGate>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {displayedItems.length > 10 ? (
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={displayedItems.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
            itemLabel={activeTab === "amenities" ? "amenities" : "assets"}
          />
        ) : null}
      </section>

      {toast ? (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-control border border-border bg-on-surface px-4 py-3 text-[13px] font-medium text-surface-card shadow-lg"
        >
          {toast}
        </div>
      ) : null}
    </main>
  );
}

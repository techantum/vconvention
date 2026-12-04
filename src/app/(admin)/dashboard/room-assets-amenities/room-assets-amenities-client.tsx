"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

export type AssetAmenityOption = {
  id: string;
  label: string;
  value: string;
  itemType: string;
  status: "Active" | "Inactive";
  sortOrder: number;
};

export function RoomAssetsAmenitiesClient({
  initialOptions,
}: {
  initialOptions: AssetAmenityOption[];
}) {
  const [options, setOptions] = useState<AssetAmenityOption[]>(initialOptions);
  const [activeTab, setActiveTab] = useState<"amenities" | "assets">("amenities");
  const [search, setSearch] = useState("");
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
    fetch("/api/dropdown-settings", { credentials: "same-origin", cache: "no-store" })
      .then((res) => res.json())
      .then((body: { ok?: boolean; data?: { options?: AssetAmenityOption[] } }) => {
        if (active && body.ok && Array.isArray(body.data?.options)) {
          setOptions(body.data.options);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const { amenities, assets } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matchesSearch = (opt: AssetAmenityOption) =>
      !q || opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q);

    return {
      amenities: options.filter(
        (opt) =>
          (opt.itemType === "Amenity" || (!opt.itemType && opt.value === "amenity")) &&
          matchesSearch(opt),
      ),
      assets: options.filter(
        (opt) =>
          (opt.itemType === "Asset" || (!opt.itemType && opt.value === "asset")) &&
          matchesSearch(opt),
      ),
    };
  }, [options, search]);

  async function toggleStatus(option: AssetAmenityOption) {
    const nextStatus = option.status === "Active" ? "Inactive" : "Active";
    setBusyId(option.id);
    try {
      const response = await fetch(`/api/dropdown-settings/options/${encodeURIComponent(option.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        data?: { option?: AssetAmenityOption };
        error?: { message?: string };
      };
      if (!response.ok || !body.ok || !body.data?.option) {
        throw new Error(body.error?.message ?? "Failed to update status.");
      }

      const updated = body.data.option;
      setOptions((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      showToast(updated.status === "Active" ? "Item enabled" : "Item disabled");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Failed to update status.");
    } finally {
      setBusyId(null);
    }
  }

  const displayedItems = activeTab === "amenities" ? amenities : assets;

  return (
    <main className="flex flex-1 flex-col gap-6 p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
            Room Assets &amp; Amenities
          </h1>
          <p className="text-sm leading-5 text-on-surface-muted">
            View and manage created assets and amenities from Dropdown Settings.
          </p>
        </div>
        <Link
          href="/dashboard/room-assets-amenities/create"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-control bg-primary px-4 text-[13px] font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M5 12h14" />
            <path d="M12 5v14" />
          </svg>
          <span>Add Asset / Amenity</span>
        </Link>
      </div>

      <section
        aria-label="Room Assets and Amenities Registry"
        className="overflow-hidden rounded-card border border-border bg-surface-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 sm:px-6">
          <div
            role="tablist"
            aria-label="Registry View"
            className="inline-flex rounded-control border border-border bg-surface-muted p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "amenities"}
              onClick={() => setActiveTab("amenities")}
              className={`h-8 rounded-control px-4 text-[13px] font-medium transition-colors ${
                activeTab === "amenities"
                  ? "bg-surface-card text-on-surface shadow-sm"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              Amenities ({amenities.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "assets"}
              onClick={() => setActiveTab("assets")}
              className={`h-8 rounded-control px-4 text-[13px] font-medium transition-colors ${
                activeTab === "assets"
                  ? "bg-surface-card text-on-surface shadow-sm"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              Room Assets ({assets.length})
            </button>
          </div>

          <div className="relative">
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
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items..."
              aria-label="Search assets or amenities"
              className="h-10 w-56 rounded-control border border-border bg-surface-card pr-3 pl-9 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  {activeTab === "amenities" ? "Amenity Name" : "Asset Name"}
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Type
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Key
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Status
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-right text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                >
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {displayedItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-sm text-on-surface-muted">
                    {activeTab === "amenities"
                      ? "No amenities created yet in Dropdown Settings."
                      : "No room assets created yet in Dropdown Settings."}
                  </td>
                </tr>
              ) : (
                displayedItems.map((item) => {
                  const isActive = item.status === "Active";
                  return (
                    <tr key={item.id} className="transition-colors duration-150 hover:bg-surface">
                      <td className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface">
                        {item.label}
                      </td>
                      <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface-muted">
                        {item.itemType || (activeTab === "amenities" ? "Amenity" : "Asset")}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs text-on-surface">
                          {item.value}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={
                            isActive
                              ? "inline-flex items-center rounded-full bg-success-container px-2.5 py-1 text-xs text-on-success-container"
                              : "inline-flex items-center rounded-full bg-surface-muted px-2.5 py-1 text-xs text-on-surface-muted"
                          }
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            href={`/dashboard/room-assets-amenities/edit/${encodeURIComponent(item.id)}`}
                            className="inline-flex h-8 items-center rounded-control border border-border bg-surface-card px-3 text-xs text-on-surface hover:bg-surface-muted"
                          >
                            Edit
                          </Link>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void toggleStatus(item)}
                            className="h-8 rounded-control border border-border bg-surface-card px-3 text-xs text-on-surface hover:bg-surface-muted disabled:opacity-60"
                          >
                            {isActive ? "Disable" : "Enable"}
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

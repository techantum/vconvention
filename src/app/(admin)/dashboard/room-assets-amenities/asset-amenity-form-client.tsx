"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type {
  DropdownItemTypeOption,
  HotelFilterOption,
  RoomAssetAmenityRecord,
} from "./room-assets-amenities-client";

export type AssetAmenityFormMode = "amenity" | "asset";

function resolveOptionKind(opt: DropdownItemTypeOption): "Asset" | "Amenity" {
  return opt.itemType === "Asset" || (!opt.itemType && opt.value === "asset")
    ? "Asset"
    : "Amenity";
}

function filterOptionsByMode(
  options: DropdownItemTypeOption[],
  mode?: AssetAmenityFormMode,
) {
  if (!mode) return options;
  const targetKind = mode === "asset" ? "Asset" : "Amenity";
  const filtered = options.filter((opt) => resolveOptionKind(opt) === targetKind);
  return filtered.length > 0 ? filtered : options;
}

export function AssetAmenityFormClient({
  initialItem,
  initialDropdownOptions,
  initialHotels = [],
  initialRoomCategories,
  loadError,
  mode,
}: {
  initialItem: RoomAssetAmenityRecord | null;
  initialDropdownOptions: DropdownItemTypeOption[];
  initialHotels?: HotelFilterOption[];
  initialRoomCategories: string[];
  loadError?: string | null;
  mode?: AssetAmenityFormMode;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryHotelId = searchParams.get("hotelId");
  const isEditing = Boolean(initialItem);

  const [hotels, setHotels] = useState<HotelFilterOption[]>(initialHotels);
  const [hotelId, setHotelId] = useState(
    initialItem?.hotelId ??
      (queryHotelId && initialHotels.some((h) => h.id === queryHotelId)
        ? queryHotelId
        : initialHotels[0]?.id ?? ""),
  );
  const [hotelDropdownOpen, setHotelDropdownOpen] = useState(false);
  const [dropdownOptions, setDropdownOptions] =
    useState<DropdownItemTypeOption[]>(initialDropdownOptions);
  const filteredDropdownOptions = useMemo(
    () => filterOptionsByMode(dropdownOptions, mode),
    [dropdownOptions, mode],
  );
  const [availableCategories, setAvailableCategories] =
    useState<string[]>(initialRoomCategories);
  const [itemTypeId, setItemTypeId] = useState(initialItem?.itemTypeId ?? "");
  const [name, setName] = useState(initialItem?.name ?? "");
  const [description, setDescription] = useState(initialItem?.description ?? "");
  const [expectedQuantity, setExpectedQuantity] = useState(
    String(initialItem?.expectedQuantity ?? 1),
  );
  const [replacementCost, setReplacementCost] = useState(
    initialItem?.replacementCost != null ? String(initialItem.replacementCost) : "",
  );
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    initialItem?.roomCategories ?? [],
  );
  const [isMandatory, setIsMandatory] = useState<boolean>(
    initialItem?.isMandatory ?? true,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(loadError ?? null);
  const [typeDropdownOpen, setTypeDropdownOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/dropdown-settings?activeOnly=true", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((body: { ok?: boolean; data?: { options?: DropdownItemTypeOption[] } }) => {
        if (active && body.ok && Array.isArray(body.data?.options)) {
          setDropdownOptions(body.data.options);
        }
      })
      .catch(() => undefined);

    fetch("/api/hotels?status=active", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((body: { ok?: boolean; data?: { hotels?: HotelFilterOption[] } }) => {
        if (active && body.ok && Array.isArray(body.data?.hotels)) {
          const activeHotels = body.data.hotels;
          setHotels(activeHotels);
          setHotelId((current) => {
            if (current && activeHotels.some((h) => h.id === current)) return current;
            if (queryHotelId && activeHotels.some((h) => h.id === queryHotelId)) {
              return queryHotelId;
            }
            return activeHotels[0]?.id ?? "";
          });
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [mode, queryHotelId]);

  useEffect(() => {
    let active = true;
    const url = hotelId
      ? `/api/room-categories?activeOnly=true&hotelId=${encodeURIComponent(hotelId)}`
      : "/api/room-categories?activeOnly=true";

    fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((body: { ok?: boolean; data?: { categories?: Array<{ name?: string }> } }) => {
        if (active && body.ok && Array.isArray(body.data?.categories)) {
          const names = Array.from(
            new Set(
              body.data.categories
                .map((cat) => (typeof cat.name === "string" ? cat.name.trim() : ""))
                .filter(Boolean),
            ),
          );
          setAvailableCategories(names);
          setSelectedCategories((prev) => prev.filter((c) => names.includes(c)));
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [hotelId]);

  function toggleCategory(category: string) {
    setSelectedCategories((prev) =>
      prev.includes(category) ? prev.filter((item) => item !== category) : [...prev, category],
    );
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!hotelId) {
      setError("Select a hotel.");
      return;
    }

    if (!itemTypeId) {
      setError("Select an item type.");
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Item name is required.");
      return;
    }

    const parsedQty = Number.parseInt(expectedQuantity.trim(), 10);
    if (!Number.isFinite(parsedQty) || parsedQty < 1 || parsedQty > 1000) {
      setError("Expected quantity must be between 1 and 1000.");
      return;
    }

    setSubmitting(true);
    try {
      const url = initialItem
        ? `/api/room-assets-amenities/${encodeURIComponent(initialItem.id)}`
        : "/api/room-assets-amenities";
      const method = initialItem ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId,
          itemTypeId,
          kind: mode === "asset" ? "Asset" : mode === "amenity" ? "Amenity" : undefined,
          name: trimmedName,
          description: description.trim() || null,
          expectedQuantity: parsedQty,
          replacementCost: replacementCost.trim()
            ? Number.parseInt(replacementCost.trim(), 10)
            : null,
          roomCategories: selectedCategories,
          isMandatory,
        }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        error?: { message?: string };
      };

      if (!response.ok || !body.ok) {
        throw new Error(body.error?.message ?? "Failed to save item.");
      }

      router.push("/dashboard/room-assets-amenities");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save item.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
      <div className="sticky top-16 z-10 -mx-4 -mt-4 flex flex-col gap-3 border-b border-border bg-surface px-4 py-4 sm:-mx-6 sm:-mt-6 sm:px-6">
        <Link
          href="/dashboard/room-assets-amenities"
          className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-on-surface-muted hover:text-primary"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          <span>Back to Room Assets &amp; Amenities</span>
        </Link>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
              {mode === "amenity"
                ? isEditing
                  ? "Edit Amenity"
                  : "Create Amenity"
                : mode === "asset"
                  ? isEditing
                    ? "Edit Asset"
                    : "Create Asset"
                  : isEditing
                    ? "Edit Asset / Amenity"
                    : "Create Asset / Amenity"}
            </h1>
            <p className="text-sm leading-5 text-on-surface-muted">
              {mode === "amenity"
                ? isEditing
                  ? "Update room amenity details and category assignments."
                  : "Configure a room amenity and assign room categories."
                : mode === "asset"
                  ? isEditing
                    ? "Update room asset details and category assignments."
                    : "Configure a tracked hardware asset and assign room categories."
                  : isEditing
                    ? "Update room amenity or asset details and category assignments."
                    : "Configure a room amenity or tracked hardware asset and assign room categories."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/room-assets-amenities"
              className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-4 text-[13px] font-medium text-on-surface hover:bg-surface-muted"
            >
              Cancel
            </Link>
            <button
              type="submit"
              form="asset-amenity-form"
              disabled={submitting}
              className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-4 text-[13px] font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
            >
              {submitting
                ? "Saving..."
                : mode === "amenity"
                  ? isEditing
                    ? "Update Amenity"
                    : "Create Amenity"
                  : mode === "asset"
                    ? isEditing
                      ? "Update Asset"
                      : "Create Asset"
                    : isEditing
                      ? "Update Item"
                      : "Create Item"}
            </button>
          </div>
        </div>
      </div>

      <form
        id="asset-amenity-form"
        onSubmit={onSubmit}
        className="flex flex-col gap-6 rounded-card border border-border bg-surface-card p-6"
      >
        <section className="flex flex-col gap-4">
          <div className="border-b border-border pb-3">
            <h2 className="text-[18px] leading-6 font-semibold tracking-[-0.2px] text-on-surface">
              Item Specification
            </h2>
            <p className="mt-0.5 text-xs text-on-surface-muted">
              Tracked during room inspections and checkout audits.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="aa-hotel" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Hotel / Organisation *
              </label>
              <div className="relative flex w-full items-center">
                <select
                  id="aa-hotel"
                  required
                  aria-expanded={hotelDropdownOpen}
                  value={hotelId}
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
                    setHotelId(e.target.value);
                    setSelectedCategories([]);
                  }}
                  onBlur={() => setHotelDropdownOpen(false)}
                  style={{ backgroundImage: "none" }}
                  className="h-10 w-full cursor-pointer appearance-none rounded-control border border-border bg-surface-card pr-8 pl-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                >
                  <option value="">Select hotel</option>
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
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="aa-type" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Item Type *
              </label>
              <div className="relative flex w-full items-center">
                <select
                  id="aa-type"
                  required
                  aria-expanded={typeDropdownOpen}
                  value={itemTypeId}
                  onMouseDown={() => setTypeDropdownOpen((prev) => !prev)}
                  onKeyDown={(e) => {
                    if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key)) {
                      setTypeDropdownOpen(true);
                    } else if (e.key === "Escape" || e.key === "Tab") {
                      setTypeDropdownOpen(false);
                    }
                  }}
                  onChange={(e) => {
                    setTypeDropdownOpen(false);
                    setItemTypeId(e.target.value);
                  }}
                  onBlur={() => setTypeDropdownOpen(false)}
                  style={{ backgroundImage: "none" }}
                  className="h-10 w-full cursor-pointer appearance-none rounded-control border border-border bg-surface-card pr-8 pl-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                >
                  <option value="">Select item type</option>
                  {filteredDropdownOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <svg
                  className={`pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-on-surface-muted transition-transform duration-state-change ${
                    typeDropdownOpen ? "rotate-180" : ""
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
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="aa-name" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Item Name *
              </label>
              <input
                id="aa-name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter item name"
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="aa-expected-qty" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Expected Quantity *
              </label>
              <input
                id="aa-expected-qty"
                type="number"
                required
                min={1}
                max={1000}
                value={expectedQuantity}
                onChange={(e) => setExpectedQuantity(e.target.value)}
                placeholder="1"
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface tabular-nums placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="aa-cost" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Replacement Cost (₹)
              </label>
              <input
                id="aa-cost"
                type="number"
                min={0}
                value={replacementCost}
                onChange={(e) => setReplacementCost(e.target.value)}
                placeholder="Enter replacement cost"
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface tabular-nums placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] leading-[18px] font-medium text-on-surface">
                Inspection Requirement
              </span>
              <div className="flex h-10 items-center gap-6">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-on-surface">
                  <input
                    type="radio"
                    name="aa-mandatory"
                    checked={isMandatory}
                    onChange={() => setIsMandatory(true)}
                    className="h-4 w-4 border-border text-primary"
                  />
                  <span>Mandatory</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-on-surface">
                  <input
                    type="radio"
                    name="aa-mandatory"
                    checked={!isMandatory}
                    onChange={() => setIsMandatory(false)}
                    className="h-4 w-4 border-border text-primary"
                  />
                  <span>Optional</span>
                </label>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 md:col-span-2">
              <label htmlFor="aa-description" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Description
              </label>
              <textarea
                id="aa-description"
                rows={3}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Enter item description, brand/model notes, or inspection instructions"
                className="rounded-control border border-border bg-surface-card px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5 md:col-span-2">
              <span className="text-[13px] leading-[18px] font-medium text-on-surface">
                Assigned Room Categories
              </span>
              <div className="flex flex-wrap gap-4 pt-1">
                {availableCategories.length === 0 ? (
                  <p className="text-sm text-on-surface-muted">
                    No active room categories found.
                  </p>
                ) : (
                  availableCategories.map((category) => (
                    <label key={category} className="inline-flex items-center gap-2 text-sm text-on-surface">
                      <input
                        type="checkbox"
                        checked={selectedCategories.includes(category)}
                        onChange={() => toggleCategory(category)}
                        className="h-4 w-4 rounded border-border text-primary"
                      />
                      <span>{category}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>

        {error ? (
          <p role="alert" className="rounded-control bg-error-container px-3 py-2 text-xs text-on-error-container">
            {error}
          </p>
        ) : null}
      </form>
    </main>
  );
}

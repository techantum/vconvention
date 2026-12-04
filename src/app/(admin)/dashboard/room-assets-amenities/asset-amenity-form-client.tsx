"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AssetAmenityOption } from "./room-assets-amenities-client";

const ROOM_CATEGORIES = ["Suite", "Vididhillu", "Deluxe", "Standard"] as const;

export function AssetAmenityFormClient({
  initialItem,
  dropdownOptions,
  loadError,
}: {
  initialItem: AssetAmenityOption | null;
  dropdownOptions: AssetAmenityOption[];
  loadError?: string | null;
}) {
  const router = useRouter();
  const isEditing = Boolean(initialItem);

  const [itemType, setItemType] = useState(
    initialItem?.itemType || dropdownOptions[0]?.itemType || "Amenity",
  );
  const [name, setName] = useState(initialItem?.label ?? "");
  const [skuPrefix, setSkuPrefix] = useState("");
  const [replacementCost, setReplacementCost] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>(["Suite", "Vididhillu"]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(loadError ?? null);

  function toggleCategory(category: string) {
    setSelectedCategories((prev) =>
      prev.includes(category) ? prev.filter((item) => item !== category) : [...prev, category],
    );
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Item name is required.");
      return;
    }

    setSubmitting(true);
    try {
      const normalizedType = itemType === "Asset" ? "Asset" : "Amenity";
      const url = initialItem
        ? `/api/dropdown-settings/options/${encodeURIComponent(initialItem.id)}`
        : "/api/dropdown-settings";
      const method = initialItem ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: trimmedName,
          itemType: normalizedType,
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
    <main className="flex flex-1 flex-col gap-6 p-6">
      <div className="sticky top-16 z-10 -mx-6 -mt-6 flex flex-col gap-3 border-b border-border bg-surface px-6 py-4">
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
              {isEditing ? "Edit Asset / Amenity" : "Create Asset / Amenity"}
            </h1>
            <p className="text-sm leading-5 text-on-surface-muted">
              {isEditing
                ? "Update room amenity or asset details and category assignments."
                : "Configure a room amenity or tracked hardware asset and assign room categories."}
            </p>
          </div>
          <div className="flex items-center gap-2">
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
              {submitting ? "Saving..." : isEditing ? "Update Item" : "Create Item"}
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
              <label htmlFor="aa-type" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Item Type *
              </label>
              <select
                id="aa-type"
                value={itemType}
                onChange={(e) => setItemType(e.target.value)}
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              >
                <option value="Amenity">Amenity</option>
                <option value="Asset">Asset</option>
                {dropdownOptions.map((opt) => (
                  <option key={opt.id} value={opt.itemType || opt.label}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="aa-name" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Item Name *
              </label>
              <input
                id="aa-name"
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter item name"
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="aa-code" className="text-[13px] leading-[18px] font-medium text-on-surface">
                SKU / Asset Tag Prefix
              </label>
              <input
                id="aa-code"
                type="text"
                value={skuPrefix}
                onChange={(e) => setSkuPrefix(e.target.value)}
                placeholder="Enter SKU or tag prefix"
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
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

            <div className="flex flex-col gap-1.5 md:col-span-2">
              <span className="text-[13px] leading-[18px] font-medium text-on-surface">
                Assigned Room Categories
              </span>
              <div className="flex flex-wrap gap-4 pt-1">
                {ROOM_CATEGORIES.map((category) => (
                  <label key={category} className="inline-flex items-center gap-2 text-sm text-on-surface">
                    <input
                      type="checkbox"
                      checked={selectedCategories.includes(category)}
                      onChange={() => toggleCategory(category)}
                      className="h-4 w-4 rounded border-border text-primary"
                    />
                    <span>{category}</span>
                  </label>
                ))}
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

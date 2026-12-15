"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

export type MappingFormCategory = {
  id: string;
  name: string;
  code: string;
  baseRate: number;
};

export type MappingFormRatePlan = {
  id: string;
  roomCategoryId: string;
  name: string;
  weekdayRate: number;
  weekendRate: number;
};

export type MappingFormConnection = {
  id: string;
  channelName: string;
};

export type MappingFormInitialRow = {
  id: string;
  hotelId: string;
  channelConnectionId: string;
  roomCategoryId: string;
  roomCategoryName: string;
  ratePlanId: string | null;
  externalRoomTypeId: string;
  externalRoomTypeName: string;
  externalRatePlanId: string;
  externalRatePlanName: string;
  markupPercent: number;
};

export function MappingFormClient({
  mode,
  hotelId,
  hotelName,
  connections,
  categories,
  ratePlans,
  initialConnectionId,
  initialRow,
  prefillCategoryId,
  prefillExtRoomId,
  prefillExtRoomName,
  prefillExtRateId,
  prefillExtRateName,
}: {
  mode: "create" | "edit";
  hotelId: string;
  hotelName: string;
  connections: MappingFormConnection[];
  categories: MappingFormCategory[];
  ratePlans: MappingFormRatePlan[];
  initialConnectionId: string;
  initialRow: MappingFormInitialRow | null;
  prefillCategoryId?: string;
  prefillExtRoomId?: string;
  prefillExtRoomName?: string;
  prefillExtRateId?: string;
  prefillExtRateName?: string;
}) {
  const router = useRouter();
  const matchedCat = prefillCategoryId
    ? categories.find((c) => c.id === prefillCategoryId)
    : prefillExtRoomName
      ? categories.find((c) =>
          prefillExtRoomName.toLowerCase().includes(c.name.toLowerCase()),
        )
      : undefined;
  const defaultCatId =
    initialRow?.roomCategoryId ?? matchedCat?.id ?? categories[0]?.id ?? "";
  const defaultPlan = ratePlans.find((rp) => rp.roomCategoryId === defaultCatId);

  const [connectionId, setConnectionId] = useState(
    initialRow?.channelConnectionId ?? initialConnectionId ?? connections[0]?.id ?? "",
  );
  const [formCategoryId, setFormCategoryId] = useState(defaultCatId);
  const [formRatePlanId, setFormRatePlanId] = useState(
    initialRow?.ratePlanId ?? (mode === "create" ? defaultPlan?.id ?? "" : ""),
  );
  const [formExtRoomName, setFormExtRoomName] = useState(
    initialRow?.externalRoomTypeName ?? prefillExtRoomName ?? matchedCat?.name ?? "",
  );
  const [formExtRateName, setFormExtRateName] = useState(
    initialRow?.externalRatePlanName ??
      prefillExtRateName ??
      defaultPlan?.name ??
      "BAR • Room Only",
  );
  const [formExtRoomId, setFormExtRoomId] = useState(
    initialRow?.externalRoomTypeId ?? prefillExtRoomId ?? "",
  );
  const [formExtRateId, setFormExtRateId] = useState(
    initialRow?.externalRatePlanId ?? prefillExtRateId ?? "",
  );
  const [formMarkup, setFormMarkup] = useState(
    initialRow ? String(initialRow.markupPercent) : "0",
  );
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formCategoryRatePlans = useMemo(
    () => ratePlans.filter((rp) => rp.roomCategoryId === formCategoryId),
    [ratePlans, formCategoryId],
  );

  const backHref = "/dashboard/room-rate-mapping";

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!hotelId || !connectionId || !formCategoryId || saving) return;

    const parsedMarkup = formMarkup.trim() === "" ? 0 : Number(formMarkup);
    if (!Number.isFinite(parsedMarkup) || parsedMarkup < -50 || parsedMarkup > 200) {
      setError("Channel markup must be a valid number between -50% and +200%.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (mode === "edit" && initialRow) {
        const res = await fetch(`/api/ota/mappings/${encodeURIComponent(initialRow.id)}`, {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ratePlanId: formRatePlanId || null,
            externalRoomTypeId: formExtRoomId,
            externalRoomTypeName: formExtRoomName,
            externalRatePlanId: formExtRateId,
            externalRatePlanName: formExtRateName,
            markupPercent: parsedMarkup,
            status: "mapped",
            isActive: true,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "Failed to update mapping.");
        }
      } else {
        const res = await fetch("/api/ota/mappings", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId,
            channelConnectionId: connectionId,
            roomCategoryId: formCategoryId,
            ratePlanId: formRatePlanId || null,
            externalRoomTypeId: formExtRoomId,
            externalRoomTypeName: formExtRoomName,
            externalRatePlanId: formExtRateId,
            externalRatePlanName: formExtRateName,
            markupPercent: parsedMarkup,
            status: "mapped",
            isActive: true,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "Failed to save mapping.");
        }
      }
      router.push(backHref);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save mapping.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!initialRow || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/ota/mappings/${encodeURIComponent(initialRow.id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Failed to remove mapping.");
      }
      router.push(backHref);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove mapping.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="flex-1 p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg sm:gap-gutter-xl w-full">
      <div className="sticky top-16 z-10 -mx-gutter-lg -mt-gutter-lg sm:-mx-gutter-xl sm:-mt-gutter-xl flex flex-col gap-gutter-sm border-b border-border bg-surface/95 px-gutter-lg sm:px-gutter-xl py-gutter-md backdrop-blur-sm">
        <button
          type="button"
          onClick={() => router.push(backHref)}
          className="inline-flex items-center gap-gutter-xs text-on-surface-muted hover:text-primary w-fit cursor-pointer"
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
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          <span data-design-text-token="label-md" className="font-label text-label-md">
            Back to Room &amp; Rate Mapping
          </span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
          <div className="min-w-0">
            <h1 className="font-title text-page-title text-on-surface">
              {mode === "edit" && initialRow
                ? `Edit Mapping — ${initialRow.roomCategoryName}`
                : "Add Room & Rate Mapping"}
            </h1>
            <p className="font-body text-body-md text-on-surface-muted mt-1">
              {hotelName
                ? `${hotelName} • Link room category and rate plan to Channex.`
                : "Link room category and rate plan to Channex."}
            </p>
          </div>

          {!(mode === "edit" && !initialRow) ? (
            <div className="flex flex-wrap items-center justify-end gap-gutter-sm sm:gap-gutter-md shrink-0">
              {mode === "edit" && initialRow ? (
                <PermissionGate permission="room_rate_mapping.update" hotelId={hotelId}>
                  {confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="danger"
                        size="md"
                        disabled={saving}
                        onClick={() => void handleDelete()}
                      >
                        {saving ? "Removing..." : "Confirm Remove"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="md"
                        disabled={saving}
                        onClick={() => setConfirmDelete(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      disabled={saving}
                      onClick={() => setConfirmDelete(true)}
                      className="border-error/30 bg-error-container text-on-error-container"
                    >
                      Remove Mapping
                    </Button>
                  )}
                </PermissionGate>
              ) : null}

              <Button href={backHref} variant="secondary" size="md">
                Cancel
              </Button>
              <PermissionGate
                permission={
                  mode === "edit" ? "room_rate_mapping.update" : "room_rate_mapping.create"
                }
                hotelId={hotelId}
              >
                <Button
                  type="submit"
                  form="room-rate-mapping-form"
                  variant="primary"
                  size="md"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Mapping"}
                </Button>
              </PermissionGate>
            </div>
          ) : null}
        </div>
      </div>

      <section className="w-full max-w-full rounded-card border border-border bg-surface-card p-gutter-xl">
        {mode === "edit" && !initialRow ? (
          <p role="alert" className="px-gutter-md py-3 rounded-control bg-error-container text-on-error-container font-body text-body-md">
            Room &amp; rate mapping record not found.
          </p>
        ) : (
          <form id="room-rate-mapping-form" onSubmit={handleSave} className="flex flex-col gap-gutter-md">
            {error ? (
              <p role="alert" className="px-gutter-md py-3 rounded-control bg-error-container text-on-error-container font-body text-body-md">
                {error}
              </p>
            ) : null}

            {mode === "create" && connections.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-md text-on-surface">
                  OTA Channel Connection
                </label>
                <Select
                  value={connectionId}
                  onChange={(e) => setConnectionId(e.target.value)}
                  wrapperClassName="relative w-full"
                  className="w-full cursor-pointer"
                >
                  {connections.map((conn) => (
                    <option key={conn.id} value={conn.id}>
                      {conn.channelName}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label className="font-label text-label-md text-on-surface">
                V Convention Room Category
              </label>
              <Select
                value={formCategoryId}
                disabled={mode === "edit"}
                onChange={(e) => {
                  const nextCatId = e.target.value;
                  setFormCategoryId(nextCatId);
                  const defaultRp = ratePlans.find((rp) => rp.roomCategoryId === nextCatId);
                  setFormRatePlanId(defaultRp?.id ?? "");
                }}
                wrapperClassName="relative w-full"
                className="w-full cursor-pointer"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({cat.code}) — ₹{cat.baseRate.toLocaleString("en-IN")}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-label text-label-md text-on-surface">
                V Convention Rate Plan (Optional)
              </label>
              <Select
                value={formRatePlanId}
                onChange={(e) => setFormRatePlanId(e.target.value)}
                wrapperClassName="relative w-full"
                className="w-full cursor-pointer"
              >
                <option value="">Category Base Rate (Auto)</option>
                {formCategoryRatePlans.map((rp) => (
                  <option key={rp.id} value={rp.id}>
                    {rp.name} — ₹{rp.weekdayRate.toLocaleString("en-IN")} wkday / ₹
                    {rp.weekendRate.toLocaleString("en-IN")} wkend
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-md text-on-surface">
                  Channex Room Name <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formExtRoomName}
                  onChange={(e) => setFormExtRoomName(e.target.value)}
                  placeholder="Deluxe Room"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-md text-on-surface">
                  Rate Plan Name <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formExtRateName}
                  onChange={(e) => setFormExtRateName(e.target.value)}
                  placeholder="BAR • Room Only"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-md text-on-surface">
                  Channex Room Type ID <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formExtRoomId}
                  onChange={(e) => setFormExtRoomId(e.target.value)}
                  placeholder="Channex Room Type UUID"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-md text-on-surface">
                  Channex Rate Plan ID <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formExtRateId}
                  onChange={(e) => setFormExtRateId(e.target.value)}
                  placeholder="Channex Rate Plan UUID"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-label text-label-md text-on-surface">
                Channel Markup (%){" "}
                <span className="text-xs font-normal text-on-surface-muted">(-50% to +200%)</span>
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={formMarkup}
                onChange={(e) => setFormMarkup(e.target.value)}
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums"
              />
            </div>
          </form>
        )}
      </section>
    </main>
  );
}

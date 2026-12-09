"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Select } from "@/components/ui/select";
import type { OtaExternalListing } from "@/lib/ota/types";
import type { ChannelConnectionDTO } from "@/server/services/ota-channel-service";

type HotelOption = {
  id: string;
  name: string;
  code: string;
};

type MappingRow = {
  id: string;
  hotelId: string;
  channelConnectionId: string;
  channelName: string;
  channelCode: string;
  roomCategoryId: string;
  roomCategoryName: string;
  roomCategoryCode: string;
  ratePlanId: string | null;
  ratePlanName: string | null;
  externalRoomTypeId: string;
  externalRoomTypeName: string;
  externalRatePlanId: string;
  externalRatePlanName: string;
  markupPercent: number;
  status: "mapped" | "review_rate" | "unmapped" | "disabled";
  isActive: boolean;
};

type CategoryOption = {
  id: string;
  name: string;
  code: string;
  baseRate: number;
  availableToday: number;
  totalRooms: number;
};

type RatePlanOption = {
  id: string;
  roomCategoryId: string;
  name: string;
  weekdayRate: number;
  weekendRate: number;
};

export function RoomRateMappingClient({
  hotels,
  hotelId,
  connections,
  initialSelectedConnectionId,
  initialMappings,
  categories,
  ratePlans = [],
}: {
  hotels: HotelOption[];
  hotelId: string;
  connections: ChannelConnectionDTO[];
  initialSelectedConnectionId: string;
  initialMappings: MappingRow[];
  categories: CategoryOption[];
  ratePlans?: RatePlanOption[];
}) {
  const router = useRouter();
  const [mappings, setMappings] = useState<MappingRow[]>(initialMappings);
  const [selectedConnectionId, setSelectedConnectionId] = useState<string>(
    initialSelectedConnectionId,
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [pulling, setPulling] = useState(false);
  const [pushingCatalog, setPushingCatalog] = useState(false);
  const [autoMapping, setAutoMapping] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [showAdvancedTools, setShowAdvancedTools] = useState(false);
  const [pulledListings, setPulledListings] = useState<OtaExternalListing[]>([]);
  const [pulledMode, setPulledMode] = useState<"live" | "simulated" | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  // Add / Edit Mapping modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<MappingRow | null>(null);
  const [formCategoryId, setFormCategoryId] = useState(categories[0]?.id ?? "");
  const [formRatePlanId, setFormRatePlanId] = useState("");
  const [formExtRoomId, setFormExtRoomId] = useState("");
  const [formExtRoomName, setFormExtRoomName] = useState("");
  const [formExtRateId, setFormExtRateId] = useState("");
  const [formExtRateName, setFormExtRateName] = useState("BAR • Room Only");
  const [formMarkup, setFormMarkup] = useState("0");
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const activeConnectionId =
    selectedConnectionId !== "all" ? selectedConnectionId : connections[0]?.id;

  async function refreshMappings() {
    if (!hotelId) return;
    const res = await fetch(`/api/ota/mappings?hotelId=${encodeURIComponent(hotelId)}`, {
      credentials: "same-origin",
    });
    const json = await res.json();
    if (res.ok && json.ok) {
      setMappings(
        (json.data.mappings ?? []).map((m: MappingRow) => ({
          ...m,
          markupPercent: Number(m.markupPercent),
        })),
      );
    }
  }

  function openAddModal(prefill?: OtaExternalListing, prefillCategoryId?: string) {
    setEditingRow(null);
    setConfirmDelete(false);
    const matchedCat = prefillCategoryId
      ? categories.find((c) => c.id === prefillCategoryId)
      : prefill
        ? categories.find((c) =>
            prefill.externalRoomTypeName.toLowerCase().includes(c.name.toLowerCase()),
          )
        : undefined;
    const nextCatId = matchedCat?.id ?? categories[0]?.id ?? "";
    const defaultPlan = ratePlans.find((rp) => rp.roomCategoryId === nextCatId);
    setFormCategoryId(nextCatId);
    setFormRatePlanId(defaultPlan?.id ?? "");
    setFormExtRoomId(prefill?.externalRoomTypeId ?? "");
    setFormExtRoomName(prefill?.externalRoomTypeName ?? matchedCat?.name ?? "");
    setFormExtRateId(prefill?.externalRatePlanId ?? "");
    setFormExtRateName(prefill?.externalRatePlanName ?? defaultPlan?.name ?? "BAR • Room Only");
    setFormMarkup("0");
    setModalOpen(true);
  }

  function openEditModal(row: MappingRow) {
    setEditingRow(row);
    setConfirmDelete(false);
    setFormCategoryId(row.roomCategoryId);
    setFormRatePlanId(row.ratePlanId ?? "");
    setFormExtRoomId(row.externalRoomTypeId);
    setFormExtRoomName(row.externalRoomTypeName);
    setFormExtRateId(row.externalRatePlanId);
    setFormExtRateName(row.externalRatePlanName);
    setFormMarkup(String(row.markupPercent));
    setModalOpen(true);
  }

  async function handleAutoMapAndSync() {
    if (!activeConnectionId) {
      setFeedback({
        type: "error",
        text: "Connect this hotel to Channex first on the Channel Connections page.",
      });
      return;
    }
    setPushingCatalog(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/ota/connections/${activeConnectionId}/push-catalog`, {
        method: "POST",
        credentials: "same-origin",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Automatic mapping & sync failed.");
      }
      const d = json.data;
      const availPushed = d.syncResult?.availabilityResult?.pushedCount ?? 0;
      const hasErrors = Array.isArray(d.errors) && d.errors.length > 0;
      setFeedback({
        type: hasErrors && d.mappedCount === 0 ? "error" : "success",
        text: `All done! ${d.mappedCount} room type(s) mapped and ${availPushed} live availability & rate updates synced to Channex.${hasErrors ? ` (${d.errors.join("; ")})` : ""}`,
      });
      await refreshMappings();
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Automatic mapping & sync failed.",
      });
    } finally {
      setPushingCatalog(false);
    }
  }

  async function handleSyncNow() {
    if (!activeConnectionId) {
      setFeedback({ type: "error", text: "Select a connected OTA channel first." });
      return;
    }
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/ota/connections/${activeConnectionId}/sync`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ daysAhead: 30, includeRates: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Sync failed.");
      }
      const avail = json.data?.availabilityResult;
      const rates = json.data?.rateResult;
      const ok = avail?.ok && rates?.ok;
      setFeedback({
        type: ok ? "success" : "error",
        text: ok
          ? `Synced live room availability (${avail?.pushedCount ?? 0} updates) and rates (${rates?.pushedCount ?? 0} updates) to Channex.`
          : `${avail?.message ?? ""} ${rates?.message ?? ""}`.trim(),
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Sync failed.",
      });
    } finally {
      setSyncing(false);
    }
  }

  async function handlePullListings() {
    if (!activeConnectionId) {
      setFeedback({ type: "error", text: "Connect an OTA channel first." });
      return;
    }
    setPulling(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/ota/connections/${activeConnectionId}/listings`, {
        credentials: "same-origin",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Failed to pull OTA listings.");
      }
      const listings: OtaExternalListing[] = json.data?.listings ?? [];
      setPulledListings(listings);
      setPulledMode(json.data?.mode ?? "simulated");
      setFeedback({
        type: "success",
        text:
          listings.length > 0
            ? `Pulled ${listings.length} listing(s) from Channex.`
            : 'No listings found in Channex yet. Click "Auto-Map & Sync All Rooms" to create them automatically.',
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Failed to pull listings.",
      });
    } finally {
      setPulling(false);
    }
  }

  async function handleSaveMapping(e: React.FormEvent) {
    e.preventDefault();
    if (!hotelId || !activeConnectionId || !formCategoryId) return;
    const parsedMarkup = formMarkup.trim() === "" ? 0 : Number(formMarkup);
    if (!Number.isFinite(parsedMarkup) || parsedMarkup < -50 || parsedMarkup > 200) {
      setFeedback({
        type: "error",
        text: "Channel markup must be a valid number between -50% and +200%.",
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      if (editingRow) {
        const res = await fetch(`/api/ota/mappings/${editingRow.id}`, {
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
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "Failed to update mapping.");
        }
        setFeedback({ type: "success", text: "Room mapping updated and synced to Channex." });
      } else {
        const res = await fetch("/api/ota/mappings", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId,
            channelConnectionId: activeConnectionId,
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
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "Failed to save mapping.");
        }
        setFeedback({ type: "success", text: "Room mapping saved and synced to Channex." });
      }
      setModalOpen(false);
      await refreshMappings();
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Failed to save mapping.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleMapping(row: MappingRow) {
    setTogglingId(row.id);
    setFeedback(null);
    try {
      const nextActive = !row.isActive;
      const res = await fetch(`/api/ota/mappings/${row.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isActive: nextActive,
          status: nextActive ? "mapped" : "disabled",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Failed to update mapping status.");
      }
      setFeedback({
        type: "success",
        text: `${row.roomCategoryName} mapping ${nextActive ? "enabled" : "disabled"}.`,
      });
      await refreshMappings();
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Failed to update mapping status.",
      });
    } finally {
      setTogglingId(null);
    }
  }

  async function handleAutoMatchExisting() {
    if (!hotelId) return;
    setAutoMapping(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/ota/mappings/auto-map", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId,
          ...(selectedConnectionId !== "all" ? { connectionId: selectedConnectionId } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Auto-matching OTA rooms failed.");
      }
      const d = json.data as {
        mappedCreated: number;
        alreadyMapped: number;
        unmatchedCount: number;
        unmatchedNames: string[];
      };
      setFeedback({
        type: "success",
        text: `Auto-mapped ${d.mappedCreated} new listing(s) (${d.alreadyMapped} already mapped${
          d.unmatchedCount > 0 ? `, ${d.unmatchedCount} unmatched` : ""
        }).`,
      });
      await refreshMappings();
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Auto-mapping failed.",
      });
    } finally {
      setAutoMapping(false);
    }
  }

  async function handleDeleteMapping(row: MappingRow) {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/ota/mappings/${row.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.error?.message ?? "Failed to remove mapping.");
      }
      setModalOpen(false);
      setConfirmDelete(false);
      setFeedback({ type: "success", text: `Removed mapping for ${row.roomCategoryName}.` });
      await refreshMappings();
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Failed to remove mapping.",
      });
    } finally {
      setSaving(false);
    }
  }

  const filtered = mappings.filter((m) => {
    if (selectedConnectionId !== "all" && m.channelConnectionId !== selectedConnectionId) {
      return false;
    }
    if (selectedCategoryId !== "all" && m.roomCategoryId !== selectedCategoryId) {
      return false;
    }
    if (selectedStatus !== "all" && m.status !== selectedStatus) {
      return false;
    }
    return true;
  });

  const mappedCategoryIds = new Set(
    mappings
      .filter(
        (m) =>
          (selectedConnectionId === "all" || m.channelConnectionId === selectedConnectionId) &&
          m.isActive &&
          m.status === "mapped",
      )
      .map((m) => m.roomCategoryId),
  );
  const mappedCategoryCount = mappedCategoryIds.size;
  const unmappedCategories = categories.filter((cat) => !mappedCategoryIds.has(cat.id));
  const formCategoryRatePlans = ratePlans.filter((rp) => rp.roomCategoryId === formCategoryId);

  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl min-w-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-title text-page-title text-on-surface">Room &amp; Rate Mapping</h1>
          <p className="font-body text-body-md text-on-surface-muted">
            Automatically map your room categories, live room availability, and rates to Channex.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            disabled={pushingCatalog || connections.length === 0 || categories.length === 0}
            onClick={handleAutoMapAndSync}
            title="Creates any missing VCONVENTION room categories in Channex, saves their mappings, and pushes 30-day availability & rates"
            className="cursor-pointer inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="font-label text-label-md">
              {pushingCatalog ? "Mapping & Syncing..." : "Auto-Map & Sync All Rooms"}
            </span>
          </button>
          <button
            type="button"
            disabled={syncing || connections.length === 0 || mappings.length === 0}
            onClick={handleSyncNow}
            title="Pushes the latest 30-day room availability and INR rates for already-mapped categories without changing mappings"
            className="cursor-pointer inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="font-label text-label-md">
              {syncing ? "Syncing..." : "Sync Availability & Rates"}
            </span>
          </button>
        </div>
      </div>

      {/* Simple Status Banner when no channel connected for this hotel */}
      {connections.length === 0 ? (
        <section className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <p className="font-label text-label-md text-on-surface">
              This hotel is not connected to Channex yet
            </p>
            <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
              Connect this hotel in 1 click on Channel Connections, and all rooms will be mapped
              automatically.
            </p>
          </div>
          <Link
            href="/dashboard/channel-connections"
            className="shrink-0 inline-flex items-center justify-center h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
          >
            Go to Channel Connections
          </Link>
        </section>
      ) : null}

      {feedback ? (
        <div
          role="status"
          className={`px-gutter-lg py-gutter-md rounded-control border font-body text-body-md flex items-center justify-between ${
            feedback.type === "success"
              ? "bg-success-container border-success/30 text-on-success-container"
              : "bg-error-container border-error/30 text-on-error-container"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-4 text-xs underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Main Mapping Card */}
      <section
        aria-label="Category Mapping Table"
        className="bg-surface-card border border-border rounded-card"
      >
        <div className="p-gutter-lg border-b border-border flex flex-col xl:flex-row xl:items-center xl:justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            {hotels.length > 1 ? (
              <Select
                aria-label="Select Hotel"
                value={hotelId}
                onChange={(e) =>
                  router.push(`/dashboard/room-rate-mapping?hotelId=${e.target.value}`)
                }
                className="w-44 max-w-[180px] truncate"
              >
                {hotels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </Select>
            ) : null}

            {connections.length > 1 ? (
              <Select
                aria-label="Select OTA Channel"
                value={selectedConnectionId}
                onChange={(e) => setSelectedConnectionId(e.target.value)}
                className="max-w-[200px] truncate"
              >
                <option value="all">All Connected Channels</option>
                {connections.map((conn) => (
                  <option key={conn.id} value={conn.id}>
                    {conn.channelName}
                  </option>
                ))}
              </Select>
            ) : null}

            <Select
              aria-label="Filter by Room Category"
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by Mapping Status"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="mapped">Mapped</option>
              <option value="review_rate">Review Rate</option>
              <option value="disabled">Disabled</option>
            </Select>

            {selectedCategoryId !== "all" || selectedStatus !== "all" ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryId("all");
                  setSelectedStatus("all");
                }}
                className="h-10 px-gutter-md rounded-control border border-border bg-surface text-on-surface-muted hover:text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm transition-colors"
              >
                Reset
              </button>
            ) : null}
          </div>

          <div className="flex items-center justify-between xl:justify-end gap-gutter-md shrink-0">
            <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums whitespace-nowrap">
              {mappedCategoryCount} / {categories.length} Room Types Mapped
            </span>
            <button
              type="button"
              onClick={() => setShowAdvancedTools((prev) => !prev)}
              className="font-supporting text-supporting-sm text-primary hover:underline whitespace-nowrap"
            >
              {showAdvancedTools ? "Hide Advanced" : "Advanced Tools"}
            </button>
          </div>
        </div>

        {showAdvancedTools ? (
          <div className="px-gutter-xl py-gutter-md bg-surface border-b border-border flex flex-wrap items-center justify-between gap-gutter-md">
            <p className="font-supporting text-supporting-sm text-on-surface-muted">
              Already have rooms created in Channex? Auto-match existing listings, inspect them, or
              map custom IDs manually.
            </p>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                disabled={autoMapping || connections.length === 0 || categories.length === 0}
                onClick={handleAutoMatchExisting}
                title="Pulls existing room types & rate plans already in Channex and auto-matches them to your VCONVENTION categories by name"
                className="cursor-pointer h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                {autoMapping ? "Auto-Matching..." : "Auto-Match Existing Listings"}
              </button>
              <button
                type="button"
                disabled={pulling || connections.length === 0}
                onClick={handlePullListings}
                title="Inspect raw room types and rate plans currently stored in Channex"
                className="cursor-pointer h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                {pulling ? "Pulling..." : "Pull Channex Listings"}
              </button>
              <button
                type="button"
                disabled={connections.length === 0 || categories.length === 0}
                onClick={() => openAddModal()}
                title="Manually link a VCONVENTION room category to a specific Channex Room Type & Rate Plan UUID"
                className="cursor-pointer h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                + Manual Map
              </button>
            </div>
          </div>
        ) : null}

        {pulledListings.length > 0 ? (
          <div className="p-gutter-lg bg-surface border-b border-border flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <p className="font-label text-label-md text-on-surface">
                Channex Listings ({pulledMode === "live" ? "Live" : "Simulated"})
              </p>
              <button
                type="button"
                onClick={() => setPulledListings([])}
                className="text-xs text-on-surface-muted hover:text-on-surface underline"
              >
                Hide
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
              {pulledListings.map((item) => {
                const existingMap = mappings.find(
                  (m) =>
                    m.channelConnectionId === activeConnectionId &&
                    m.externalRoomTypeId === item.externalRoomTypeId &&
                    m.externalRatePlanId === item.externalRatePlanId &&
                    m.isActive &&
                    m.status === "mapped",
                );

                return (
                  <div
                    key={`${item.externalRoomTypeId}-${item.externalRatePlanId}`}
                    className="p-gutter-md rounded-control bg-surface-card border border-border flex items-center justify-between gap-gutter-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-label text-label-md text-on-surface truncate">
                        {item.externalRoomTypeName}
                      </p>
                      <p className="font-supporting text-supporting-sm text-on-surface-muted truncate">
                        {item.externalRatePlanName}
                      </p>
                    </div>
                    {existingMap ? (
                      <span className="shrink-0 inline-flex items-center gap-1.5 h-8 px-gutter-md rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                        <span className="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true" />
                        <span>Mapped ({existingMap.roomCategoryName})</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openAddModal(item)}
                        className="shrink-0 h-8 px-gutter-md rounded-control bg-primary-container text-primary hover:bg-primary hover:text-on-primary font-supporting text-supporting-sm transition-colors"
                      >
                        Map This
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {connections.length > 0 && unmappedCategories.length > 0 ? (
          <div className="px-gutter-lg py-gutter-md bg-warning-container/40 border-b border-border flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface">
              <span className="font-semibold text-on-warning-container">
                Unmapped Categories ({unmappedCategories.length}):
              </span>
              {unmappedCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => openAddModal(undefined, cat.id)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-amber-300 bg-surface-card px-2.5 py-0.5 text-xs font-medium text-on-surface hover:bg-amber-50"
                >
                  <span>{cat.name}</span>
                  <span className="text-primary">+ Map</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface border-b border-border">
              <tr>
                <th className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                  V Convention Category
                </th>
                <th className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                  Available Today
                </th>
                <th className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                  Channex Room Type
                </th>
                <th className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                  Rate Plan
                </th>
                <th className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                  Markup
                </th>
                <th className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                  Status
                </th>
                <th className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                  >
                    {connections.length > 0
                      ? 'No rooms mapped yet. Click "Auto-Map & Sync All Rooms" above to map and sync automatically.'
                      : "Connect this hotel on Channel Connections to start mapping rooms."}
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const catStats = categories.find((c) => c.id === row.roomCategoryId);
                  return (
                    <tr key={row.id} className="hover:bg-surface">
                      <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface whitespace-nowrap">
                        {row.roomCategoryName}
                      </td>
                      <td className="py-gutter-md px-gutter-lg font-label text-label-md tabular-nums whitespace-nowrap">
                        <span
                          className={
                            (catStats?.availableToday ?? 0) > 0
                              ? "text-on-success-container"
                              : "text-on-warning-container"
                          }
                        >
                          {catStats?.availableToday ?? 0} / {catStats?.totalRooms ?? 0} rooms
                        </span>
                      </td>
                      <td
                        title={row.externalRoomTypeId}
                        className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap"
                      >
                        {row.externalRoomTypeName}
                      </td>
                      <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                        <div>{row.externalRatePlanName}</div>
                        {row.ratePlanName ? (
                          <div className="text-[11px] text-primary">PMS: {row.ratePlanName}</div>
                        ) : null}
                      </td>
                      <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface tabular-nums whitespace-nowrap">
                        {row.markupPercent >= 0 ? `+${row.markupPercent}%` : `${row.markupPercent}%`}
                      </td>
                      <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${
                            row.status === "mapped"
                              ? "bg-success-container text-on-success-container"
                              : row.status === "disabled"
                                ? "bg-surface-muted text-on-surface-muted"
                                : "bg-warning-container text-on-warning-container"
                          }`}
                        >
                          {row.status === "mapped" ? (
                            <span className="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true" />
                          ) : null}
                          <span>
                            {row.status === "mapped"
                              ? "Mapped"
                              : row.status === "review_rate"
                                ? "Review Rate"
                                : row.status === "disabled"
                                  ? "Disabled"
                                  : "Unmapped"}
                          </span>
                        </span>
                      </td>
                      <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-gutter-xs">
                          <button
                            type="button"
                            onClick={() => openEditModal(row)}
                            className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={togglingId === row.id}
                            onClick={() => handleToggleMapping(row)}
                            className={`h-8 cursor-pointer px-gutter-md rounded-control border border-border bg-surface-card font-supporting text-supporting-sm disabled:cursor-not-allowed disabled:opacity-50 ${
                              row.isActive
                                ? "text-on-error-container hover:bg-error-container"
                                : "text-on-success-container hover:bg-success-container"
                            }`}
                          >
                            {togglingId === row.id
                              ? "Updating..."
                              : row.isActive
                                ? "Disable"
                                : "Enable"}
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

      {modalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4"
        >
          <div className="w-full max-w-xl bg-surface-card border border-border rounded-card p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between border-b border-border pb-gutter-md">
              <h2 className="font-section text-section-heading text-on-surface">
                {editingRow ? `Edit Mapping — ${editingRow.roomCategoryName}` : "Add Room & Rate Mapping"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-on-surface-muted hover:text-on-surface text-sm px-2 py-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveMapping} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label className="font-label text-label-md text-on-surface">
                  V Convention Room Category
                </label>
                <Select
                  value={formCategoryId}
                  disabled={Boolean(editingRow)}
                  onChange={(e) => {
                    const nextCatId = e.target.value;
                    setFormCategoryId(nextCatId);
                    const defaultPlan = ratePlans.find((rp) => rp.roomCategoryId === nextCatId);
                    setFormRatePlanId(defaultPlan?.id ?? "");
                  }}
                  wrapperClassName="relative w-full"
                  className="w-full"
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
                  className="w-full"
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
                    Channex Room Name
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
                    Rate Plan Name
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
                    Channex Room Type ID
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
                    Channex Rate Plan ID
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
                  Channel Markup (%) <span className="text-xs font-normal text-on-surface-muted">(-50% to +200%)</span>
                </label>
                <input
                  type="number"
                  min={-50}
                  max={200}
                  step="0.5"
                  value={formMarkup}
                  onChange={(e) => setFormMarkup(e.target.value)}
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums"
                />
              </div>

              <footer className="pt-gutter-md border-t border-border flex items-center justify-between gap-gutter-md">
                {editingRow ? (
                  confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleDeleteMapping(editingRow)}
                        className="h-10 cursor-pointer px-gutter-md rounded-control bg-error text-on-error font-label text-label-md disabled:opacity-50"
                      >
                        {saving ? "Removing..." : "Confirm Remove"}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setConfirmDelete(false)}
                        className="h-10 cursor-pointer px-gutter-sm text-xs text-on-surface-muted hover:text-on-surface"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmDelete(true)}
                      className="h-10 cursor-pointer px-gutter-lg rounded-control border border-error/30 bg-error-container text-on-error-container font-label text-label-md disabled:opacity-50"
                    >
                      Remove Mapping
                    </button>
                  )
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-gutter-md">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Save Mapping"}
                  </button>
                </div>
              </footer>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  );
}

"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { getRouteState, setRouteState } from "@/lib/navigation/clean-route-state";
import {
  ROOM_BLOCK_REASON_LABELS,
  ROOM_STATUS_LABELS,
  type AllocationSource,
  type RoomBlockReason,
  type RoomStatus,
} from "@/lib/rooms/rules";

type RoomDetailsResponse = {
  room: {
    id: string;
    hotelId: string;
    hotelName: string;
    categoryName: string;
    roomNumber: string;
    floor: string;
    status: RoomStatus;
    location?: string | null;
    description?: string | null;
  };
  allocations: Array<{
    id: string;
    reservationCode: string;
    guestName: string;
    source: AllocationSource;
    channelName: string | null;
    checkInDate: string;
    checkOutDate: string;
    status: string;
    notes: string | null;
  }>;
  blocks: Array<{
    id: string;
    reason: RoomBlockReason;
    startDate: string;
    endDate: string;
    remarks: string | null;
    status: "active" | "released" | "expired";
  }>;
  statusHistory: Array<{
    id: string;
    previousStatus: RoomStatus | null;
    newStatus: RoomStatus;
    reason: string | null;
    source: string;
    changedByName: string | null;
    changedByEmail: string | null;
    createdAt: string;
  }>;
};

const SOURCE_LABELS: Record<AllocationSource, string> = {
  walk_in: "Walk-In",
  direct: "Direct",
  ota: "OTA",
  corporate: "Corporate",
  group: "Group",
};

function getSourceBadgeClass(source: AllocationSource) {
  switch (source) {
    case "ota":
      return "bg-info-container text-on-info-container";
    case "walk_in":
      return "bg-success-container text-on-success-container";
    default:
      return "bg-surface-muted text-on-surface-muted";
  }
}

function formatDisplayDate(iso: string) {
  if (!iso) return "";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function RoomAvailabilityDetailsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [toastState, setToastState] = useState<{
    message: string;
    variant: "success" | "error";
  } | null>(null);

  const roomIdParam = searchParams.get("roomId") ?? searchParams.get("id") ?? "";
  const startParam = searchParams.get("startDate") ?? "";
  const endParam = searchParams.get("endDate") ?? "";

  const [detailsData, setDetailsData] = useState<RoomDetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [releaseTarget, setReleaseTarget] = useState<{
    id: string;
    reason: RoomBlockReason;
    startDate: string;
    endDate: string;
  } | null>(null);
  const [releaseRemarks, setReleaseRemarks] = useState("");
  const [releaseSubmitting, setReleaseSubmitting] = useState(false);

  const fetchDetails = useCallback(async () => {
    const saved = getRouteState<{ roomId?: string }>("room-availability-details");
    const roomId = roomIdParam || saved.roomId || "";
    if (!roomId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const body = (await res.json()) as {
        ok?: boolean;
        data?: RoomDetailsResponse;
        error?: { message?: string };
      };
      if (!res.ok || !body.ok || !body.data) {
        setError(body.error?.message ?? "Unable to load room details.");
        return;
      }
      setDetailsData(body.data);
    } catch {
      setError("Network error while loading room details.");
    } finally {
      setLoading(false);
    }
  }, [roomIdParam, router]);

  useEffect(() => {
    let active = true;
    const saved = getRouteState<{ roomId?: string }>("room-availability-details");
    const roomId = roomIdParam || saved.roomId || "";
    if (!roomId) {
      Promise.resolve().then(() => {
        if (!active) return;
        setError("Room ID is missing.");
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }
    fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const body = (await res.json()) as {
          ok?: boolean;
          data?: RoomDetailsResponse;
          error?: { message?: string };
        };
        if (!active) return;
        if (!res.ok || !body.ok || !body.data) {
          setError(body.error?.message ?? "Unable to load room details.");
          return;
        }
        setDetailsData(body.data);
      })
      .catch(() => {
        if (active) setError("Network error while loading room details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [roomIdParam, router]);

  async function handleConfirmReleaseBlock() {
    if (!releaseTarget || releaseSubmitting) return;
    setReleaseSubmitting(true);
    try {
      const res = await fetch(
        `/api/room-blocks/${encodeURIComponent(releaseTarget.id)}/release`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            releaseRemarks: releaseRemarks.trim() || null,
          }),
        },
      );
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setToastState({
          message: errBody?.error?.message ?? "Failed to release block.",
          variant: "error",
        });
        return;
      }
      setReleaseTarget(null);
      setReleaseRemarks("");
      setToastState({
        message: `Block released for Room ${detailsData?.room.roomNumber ?? ""}.`,
        variant: "success",
      });
      await fetchDetails();
    } catch {
      setToastState({ message: "Network error while releasing block.", variant: "error" });
    } finally {
      setReleaseSubmitting(false);
    }
  }

  return (
    <main className="flex-1 p-gutter-xl w-full max-w-full flex flex-col gap-gutter-xl">
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div className="flex flex-col gap-2">
          <Link
            href="/dashboard/room-availability"
            className="inline-flex items-center gap-1.5 font-label text-label-md text-on-surface-muted hover:text-on-surface w-fit"
          >
            ← Back to Room Availability
          </Link>
          <h1 className="font-page text-page-title text-on-surface">
            {detailsData ? `Room ${detailsData.room.roomNumber}` : "Room Details"}
          </h1>
          {detailsData ? (
            <p className="font-supporting text-supporting-sm text-on-surface-muted">
              {detailsData.room.hotelName} • {detailsData.room.categoryName} •{" "}
              {detailsData.room.floor}
            </p>
          ) : null}
        </div>

        {detailsData ? (
          <PermissionGate permission="rooms.update" hotelId={detailsData.room.hotelId}>
            {detailsData.room.status === "available" ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const saved = getRouteState<{ startDate?: string; endDate?: string }>(
                    "room-availability-details",
                  );
                  setRouteState("room-availability-block", {
                    roomId: detailsData.room.id,
                    startDate: startParam || saved.startDate,
                    endDate: endParam || saved.endDate,
                  });
                  router.push("/dashboard/room-availability/block");
                }}
                className="cursor-pointer"
              >
                Block Room
              </Button>
            ) : null}
          </PermissionGate>
        ) : null}
      </div>

      {loading ? (
        <div className="bg-surface-card border border-border rounded-card p-gutter-xl font-body text-body-md text-on-surface-muted">
          Loading room details...
        </div>
      ) : error ? (
        <div className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-md">
          <div className="rounded-control bg-error-container px-gutter-md py-gutter-sm font-body text-body-md text-on-error-container">
            {error}
          </div>
          <div>
            <Button
              href="/dashboard/room-availability"
              variant="secondary"
              className="cursor-pointer"
            >
              Back to Room Availability
            </Button>
          </div>
        </div>
      ) : detailsData ? (
        <div className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-xl">
          <section className="flex flex-col gap-gutter-sm">
            <h2 className="font-label text-label-md text-on-surface">
              Room Allocations ({detailsData.allocations.length})
            </h2>
            {detailsData.allocations.length === 0 ? (
              <p className="font-supporting text-supporting-sm text-on-surface-muted p-gutter-md rounded-control bg-surface border border-border">
                No allocations recorded for this room.
              </p>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                {detailsData.allocations.map((alloc) => (
                  <div
                    key={alloc.id}
                    className="p-gutter-md rounded-control bg-surface border border-border flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-md text-on-surface">
                        {alloc.guestName} ({alloc.reservationCode})
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full font-supporting text-supporting-sm ${getSourceBadgeClass(
                          alloc.source,
                        )}`}
                      >
                        {alloc.source === "ota" && alloc.channelName
                          ? alloc.channelName
                          : SOURCE_LABELS[alloc.source]}
                      </span>
                    </div>
                    <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                      {formatDisplayDate(alloc.checkInDate)} →{" "}
                      {formatDisplayDate(alloc.checkOutDate)} • Status: {alloc.status}
                    </span>
                    {alloc.notes ? (
                      <span className="font-supporting text-supporting-sm text-on-surface">
                        {alloc.notes}
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-gutter-sm">
            <h2 className="font-label text-label-md text-on-surface">
              Maintenance &amp; Room Blocks ({detailsData.blocks.length})
            </h2>
            {detailsData.blocks.length === 0 ? (
              <p className="font-supporting text-supporting-sm text-on-surface-muted p-gutter-md rounded-control bg-surface border border-border">
                No active or historical blocks for this room.
              </p>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                {detailsData.blocks.map((blk) => (
                  <div
                    key={blk.id}
                    className="p-gutter-md rounded-control bg-surface border border-border flex flex-wrap items-start justify-between gap-gutter-sm"
                  >
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-gutter-sm">
                        <span className="font-label text-label-md text-on-surface">
                          {ROOM_BLOCK_REASON_LABELS[blk.reason]}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full font-supporting text-supporting-sm ${
                            blk.status === "active"
                              ? "bg-error-container text-on-error-container"
                              : "bg-surface-muted text-on-surface-muted"
                          }`}
                        >
                          {blk.status}
                        </span>
                      </div>
                      <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                        {formatDisplayDate(blk.startDate)} → {formatDisplayDate(blk.endDate)}
                      </span>
                      {blk.remarks ? (
                        <span className="font-supporting text-supporting-sm text-on-surface">
                          {blk.remarks}
                        </span>
                      ) : null}
                    </div>

                    {blk.status === "active" ? (
                      <PermissionGate permission="rooms.update" hotelId={detailsData.room.hotelId}>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setReleaseTarget({
                              id: blk.id,
                              reason: blk.reason,
                              startDate: blk.startDate,
                              endDate: blk.endDate,
                            });
                            setReleaseRemarks("");
                          }}
                          className="cursor-pointer text-on-success-container"
                        >
                          Release
                        </Button>
                      </PermissionGate>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-gutter-sm">
            <h2 className="font-label text-label-md text-on-surface">
              Status Modification History
            </h2>
            {detailsData.statusHistory.length === 0 ? (
              <p className="font-supporting text-supporting-sm text-on-surface-muted p-gutter-md rounded-control bg-surface border border-border">
                No status changes recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-border border border-border rounded-control overflow-hidden">
                {detailsData.statusHistory.map((h) => (
                  <div
                    key={h.id}
                    className="p-gutter-md bg-surface-card flex items-start justify-between gap-gutter-sm"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="font-label text-label-md text-on-surface">
                        {h.previousStatus ? `${ROOM_STATUS_LABELS[h.previousStatus]} → ` : ""}
                        {ROOM_STATUS_LABELS[h.newStatus]}
                      </span>
                      {h.reason ? (
                        <span className="font-supporting text-supporting-sm text-on-surface-muted">
                          {h.reason}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-supporting text-supporting-sm text-on-surface block">
                        {h.changedByName || h.changedByEmail || h.source}
                      </span>
                      <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                        {formatDateTime(h.createdAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* Release Block Confirmation Modal */}
      {releaseTarget && detailsData ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="release-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-lg"
          onClick={() => setReleaseTarget(null)}
        >
          <div
            className="w-full max-w-md bg-surface-card border border-border rounded-card shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-gutter-xl py-gutter-lg border-b border-border">
              <h2 id="release-modal-title" className="font-section text-section-heading text-on-surface">
                Release Block — Room {detailsData.room.roomNumber}
              </h2>
              <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                Release active {ROOM_BLOCK_REASON_LABELS[releaseTarget.reason]} block (
                {formatDisplayDate(releaseTarget.startDate)}–
                {formatDisplayDate(releaseTarget.endDate)}).
              </p>
            </div>
            <div className="p-gutter-xl flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1">
                <label htmlFor="rel-remarks" className="font-label text-label-md text-on-surface">
                  Release Remarks (Optional)
                </label>
                <input
                  id="rel-remarks"
                  type="text"
                  value={releaseRemarks}
                  onChange={(e) => setReleaseRemarks(e.target.value)}
                  placeholder="e.g. Repair completed and inspected"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                />
              </div>
              <div className="pt-gutter-md border-t border-border flex items-center justify-end gap-gutter-sm">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => setReleaseTarget(null)}
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={releaseSubmitting}
                  onClick={() => void handleConfirmReleaseBlock()}
                  className="cursor-pointer"
                >
                  {releaseSubmitting ? "Releasing..." : "Release Block"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
      {toastState ? (
        <Toast
          message={toastState.message}
          variant={toastState.variant}
          onDismiss={() => setToastState(null)}
        />
      ) : null}
    </main>
  );
}

export default function RoomAvailabilityDetailsPage() {
  return (
    <Suspense fallback={null}>
      <RoomAvailabilityDetailsContent />
    </Suspense>
  );
}

"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { getRouteState } from "@/lib/navigation/clean-route-state";

type RoomDetailDto = {
  id: string;
  hotelId: string;
  roomNumber: string;
  categoryName?: string;
  category?: string;
  floor: string;
  location?: string | null;
  description?: string | null;
  status: string;
  assignedAssetsAmenities?: Array<{ id: string; name: string; kind: string }>;
  blocks?: Array<{
    id: string;
    reason: string;
    startDate: string;
    endDate: string;
    remarks?: string | null;
    status: string;
    releasedAt?: string | null;
    releaseRemarks?: string | null;
  }>;
  statusHistory?: Array<{
    id: string;
    previousStatus?: string | null;
    newStatus: string;
    reason: string;
    changedBy: string;
    changedAt: string;
  }>;
};

function RoomInventoryDetailsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const idParam = searchParams.get("id") ?? "";

  const [room, setRoom] = useState<RoomDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const id = idParam || getRouteState<{ id?: string }>("room-inventory-details").id || "";
    if (!id) {
      Promise.resolve().then(() => {
        if (!active) return;
        setError("Room ID is missing.");
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }

    fetch("/api/rooms", { credentials: "same-origin", cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          data?: { rooms?: RoomDetailDto[] };
          error?: { message?: string };
        };
        if (!res.ok || !body.ok) {
          throw new Error(body.error?.message ?? "Failed to load room details.");
        }
        const match = (body.data?.rooms ?? []).find((r) => r.id === id) ?? null;
        if (!active) return;
        if (!match) {
          setError("Room not found.");
        } else {
          setRoom(match);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load room details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [idParam, router]);

  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div>
          <h1 className="font-title text-page-title text-on-surface tabular-nums">
            {room ? `Room ${room.roomNumber}` : "Room Details"}
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            {room
              ? `${room.categoryName ?? room.category ?? "Category"} • ${room.floor}`
              : "Room specifications, amenities, blocks, and status history."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <Button href="/dashboard/room-inventory" variant="secondary" size="md" className="cursor-pointer">
            Back to Room Inventory
          </Button>
          {room ? (
            <PermissionGate permission="rooms.update" hotelId={room.hotelId}>
              <Button
                href={`/dashboard/edit-room?id=${encodeURIComponent(room.id)}`}
                variant="primary"
                size="md"
                className="cursor-pointer"
              >
                Edit Room
              </Button>
            </PermissionGate>
          ) : null}
        </div>
      </div>

      {loading ? (
        <section className="rounded-card border border-border bg-surface-card p-gutter-xl">
          <p className="py-8 text-center font-body text-body-md text-on-surface-muted">
            Loading room details...
          </p>
        </section>
      ) : error || !room ? (
        <section className="rounded-card border border-border bg-surface-card p-gutter-xl">
          <p role="alert" className="px-gutter-md py-3 rounded-control bg-error-container text-on-error-container font-body text-body-md">
            {error ?? "Room not found."}
          </p>
        </section>
      ) : (
        <section className="rounded-card border border-border bg-surface-card p-gutter-xl flex flex-col gap-gutter-xl">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-lg p-gutter-lg rounded-control bg-surface border border-border">
            <div>
              <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                Category
              </span>
              <span className="font-label text-label-md text-on-surface mt-0.5 block">
                {room.categoryName ?? room.category ?? "—"}
              </span>
            </div>
            <div>
              <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                Floor
              </span>
              <span className="font-label text-label-md text-on-surface mt-0.5 block">
                {room.floor}
              </span>
            </div>
            <div>
              <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                Status
              </span>
              <span className="font-label text-label-md text-on-surface mt-0.5 block">
                {room.status}
              </span>
            </div>
            <div>
              <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                Location
              </span>
              <span className="font-label text-label-md text-on-surface mt-0.5 block">
                {room.location || "—"}
              </span>
            </div>
          </div>

          <div>
            <h2 className="font-label text-label-md text-on-surface mb-1">Description</h2>
            <p className="font-body text-body-md text-on-surface-muted">
              {room.description || "No description provided."}
            </p>
          </div>

          <div>
            <h2 className="font-label text-label-md text-on-surface mb-2">
              Assigned Assets &amp; Amenities
            </h2>
            {!room.assignedAssetsAmenities || room.assignedAssetsAmenities.length === 0 ? (
              <p className="font-body text-body-md text-on-surface-muted">
                No assets or amenities assigned to this category.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {room.assignedAssetsAmenities.map((item) => (
                  <span
                    key={item.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs text-on-surface"
                  >
                    <span className="font-medium">{item.name}</span>
                    <span className="text-on-surface-muted">({item.kind})</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-gutter-md">
            <h2 className="font-label text-label-md text-on-surface">
              Maintenance &amp; Room Blocks
            </h2>
            {!room.blocks || room.blocks.length === 0 ? (
              <p className="font-supporting text-supporting-sm text-on-surface-muted p-gutter-md rounded-control bg-surface border border-border">
                No active or historical blocks for this room.
              </p>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                {room.blocks.map((blk) => (
                  <div
                    key={blk.id}
                    className="p-gutter-md rounded-control border border-border bg-surface flex flex-wrap items-start justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-gutter-sm">
                        <span className="font-label text-label-md text-on-surface">
                          {blk.reason}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full font-supporting text-supporting-sm bg-surface-muted text-on-surface-muted">
                          {blk.status}
                        </span>
                      </div>
                      <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                        {blk.startDate} to {blk.endDate}
                      </span>
                      {blk.remarks ? (
                        <span className="font-supporting text-supporting-sm text-on-surface">
                          {blk.remarks}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {room.statusHistory && room.statusHistory.length > 0 ? (
            <div className="flex flex-col gap-gutter-md">
              <h2 className="font-label text-label-md text-on-surface">Status History</h2>
              <div className="flex flex-col divide-y divide-border border border-border rounded-control overflow-hidden">
                {room.statusHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-gutter-md bg-surface flex flex-wrap items-start justify-between gap-gutter-sm"
                  >
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-gutter-sm font-label text-label-md text-on-surface">
                        {entry.previousStatus ? (
                          <>
                            <span className="text-on-surface-muted">{entry.previousStatus}</span>
                            <span className="text-on-surface-muted">→</span>
                          </>
                        ) : null}
                        <span>{entry.newStatus}</span>
                      </div>
                      <span className="font-supporting text-supporting-sm text-on-surface-muted">
                        {entry.reason}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-supporting text-supporting-sm text-on-surface block">
                        {entry.changedBy}
                      </span>
                      <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                        {entry.changedAt}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      )}
    </main>
  );
}

export default function RoomInventoryDetailsPage() {
  return (
    <Suspense fallback={<p className="p-gutter-xl text-sm text-on-surface-muted">Loading room details...</p>}>
      <RoomInventoryDetailsContent />
    </Suspense>
  );
}

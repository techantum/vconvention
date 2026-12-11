"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { getRouteState, setRouteState } from "@/lib/navigation/clean-route-state";
import {
  ROOM_BLOCK_REASONS,
  ROOM_BLOCK_REASON_LABELS,
  todayIsoDate,
  type RoomBlockReason,
} from "@/lib/rooms/rules";

type RoomSummary = {
  id: string;
  hotelId: string;
  hotelName: string;
  categoryName: string;
  roomNumber: string;
  floor: string;
};

function BlockRoomContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [toastState, setToastState] = useState<{
    message: string;
    variant: "success" | "error";
  } | null>(null);

  const roomIdParam = searchParams.get("roomId") ?? searchParams.get("id") ?? "";
  const startParam = searchParams.get("startDate") ?? "";
  const endParam = searchParams.get("endDate") ?? "";

  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [blockReason, setBlockReason] = useState<RoomBlockReason>("maintenance");
  const [blockStart, setBlockStart] = useState(startParam || todayIsoDate());
  const [blockEnd, setBlockEnd] = useState(endParam || startParam || todayIsoDate());
  const [blockRemarks, setBlockRemarks] = useState("");
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const saved = getRouteState<{ roomId?: string; startDate?: string; endDate?: string }>(
      "room-availability-block",
    );
    const roomId = roomIdParam || saved.roomId || "";
    if (!roomId) {
      Promise.resolve().then(() => {
        if (!active) return;
        setLoadError("Room ID is missing.");
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }
    if (!startParam && saved.startDate) {
      Promise.resolve().then(() => {
        if (!active) return;
        setBlockStart(saved.startDate!);
        setBlockEnd(saved.endDate || saved.startDate!);
      });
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
          data?: { room: RoomSummary };
          error?: { message?: string };
        };
        if (!active) return;
        if (!res.ok || !body.ok || !body.data?.room) {
          setLoadError(body.error?.message ?? "Unable to load room information.");
          return;
        }
        setRoom(body.data.room);
      })
      .catch(() => {
        if (active) setLoadError("Network error while loading room.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [roomIdParam, startParam, router]);

  async function handleBlockSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room || blockSubmitting) return;

    if (blockEnd < blockStart) {
      setBlockError("End date must be on or after start date.");
      return;
    }

    setBlockSubmitting(true);
    setBlockError(null);
    try {
      const res = await fetch("/api/room-blocks", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: room.hotelId,
          roomId: room.id,
          reason: blockReason,
          startDate: blockStart,
          endDate: blockEnd,
          remarks: blockRemarks.trim() || null,
        }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setBlockError(errBody?.error?.message ?? "Failed to block room.");
        return;
      }
      setToastState({
        message: `Room ${room.roomNumber} blocked (${ROOM_BLOCK_REASON_LABELS[blockReason]}).`,
        variant: "success",
      });
      setTimeout(() => {
        setRouteState("room-availability-details", { roomId: room.id });
        router.push("/dashboard/room-availability/details");
        router.refresh();
      }, 500);
    } catch {
      setBlockError("Network error while blocking room.");
    } finally {
      setBlockSubmitting(false);
    }
  }

  const backHref = room
    ? "/dashboard/room-availability/details"
    : "/dashboard/room-availability";

  return (
    <main className="flex-1 p-gutter-xl w-full max-w-full flex flex-col gap-gutter-xl">
      <div className="flex flex-col gap-2">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 font-label text-label-md text-on-surface-muted hover:text-on-surface w-fit"
        >
          ← Back
        </Link>
        <h1 className="font-page text-page-title text-on-surface">
          {room ? `Block Room ${room.roomNumber}` : "Block Room"}
        </h1>
        <p className="font-supporting text-supporting-sm text-on-surface-muted">
          {room
            ? `${room.hotelName} • ${room.categoryName} • ${room.floor}`
            : "Prevent bookings for maintenance or operational hold."}
        </p>
      </div>

      {loading ? (
        <div className="bg-surface-card border border-border rounded-card p-gutter-xl font-body text-body-md text-on-surface-muted">
          Loading room information...
        </div>
      ) : loadError || !room ? (
        <div className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-md">
          <div className="rounded-control bg-error-container px-gutter-md py-gutter-sm font-body text-body-md text-on-error-container">
            {loadError ?? "Room not found."}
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
      ) : (
        <form
          onSubmit={handleBlockSubmit}
          className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg"
        >
          {blockError ? (
            <div className="rounded-control bg-error-container px-gutter-md py-gutter-sm font-supporting text-supporting-sm text-on-error-container">
              {blockError}
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="blk-reason" className="font-label text-label-md text-on-surface">
              Blocking Reason <span className="text-error">*</span>
            </label>
            <Select
              id="blk-reason"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value as RoomBlockReason)}
              wrapperClassName="relative w-full"
              className="h-10 w-full pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
              iconClassName="w-4 h-4 right-3"
            >
              {ROOM_BLOCK_REASONS.map((r) => (
                <option key={r} value={r}>
                  {ROOM_BLOCK_REASON_LABELS[r]}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="blk-start" className="font-label text-label-md text-on-surface">
                Start Date <span className="text-error">*</span>
              </label>
              <input
                id="blk-start"
                type="date"
                required
                value={blockStart}
                onChange={(e) => setBlockStart(e.target.value)}
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="blk-end" className="font-label text-label-md text-on-surface">
                End Date <span className="text-error">*</span>
              </label>
              <input
                id="blk-end"
                type="date"
                required
                value={blockEnd}
                onChange={(e) => setBlockEnd(e.target.value)}
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="blk-remarks" className="font-label text-label-md text-on-surface">
              Remarks (Optional)
            </label>
            <textarea
              id="blk-remarks"
              rows={3}
              value={blockRemarks}
              onChange={(e) => setBlockRemarks(e.target.value)}
              placeholder="Maintenance ticket or hold remarks..."
              className="p-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
            />
          </div>

          <div className="pt-gutter-md border-t border-border flex items-center justify-end gap-gutter-sm">
            <Button href={backHref} variant="secondary" className="cursor-pointer">
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={blockSubmitting}
              className="cursor-pointer"
            >
              {blockSubmitting ? "Blocking..." : "Confirm Block"}
            </Button>
          </div>
        </form>
      )}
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

export default function BlockRoomPage() {
  return (
    <Suspense fallback={null}>
      <BlockRoomContent />
    </Suspense>
  );
}

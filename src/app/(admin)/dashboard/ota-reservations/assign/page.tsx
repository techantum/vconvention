"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { getRouteState } from "@/lib/navigation/clean-route-state";

type OtaReservationItem = {
  id: string;
  hotelId: string;
  guestName: string;
  externalBookingId: string;
  checkInDate: string;
  checkOutDate: string;
  roomId: string | null;
  roomCategoryId: string | null;
  roomCategoryName: string | null;
};

type RoomOption = {
  id: string;
  roomNumber: string;
  categoryId: string;
  categoryName: string;
  status: string;
  availabilityState?: string;
  isActive: boolean;
};

function formatIstDateRange(start: string, end: string) {
  const fmt = (iso: string) =>
    iso
      ? new Intl.DateTimeFormat("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Kolkata",
        }).format(new Date(`${iso.slice(0, 10)}T12:00:00+05:30`))
      : "—";
  return `${fmt(start)} → ${fmt(end)}`;
}

function AssignOtaRoomContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const idParam = searchParams.get("id") ?? "";

  const [reservation, setReservation] = useState<OtaReservationItem | null>(null);
  const [allRooms, setAllRooms] = useState<RoomOption[]>([]);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const id = idParam || getRouteState<{ id?: string }>("ota-reservation-assign").id || "";
    if (!id) {
      Promise.resolve().then(() => {
        if (!active) return;
        setError("OTA reservation ID is missing.");
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }

    (async () => {
      try {
        const res = await fetch("/api/ota/reservations", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          data?: { reservations?: OtaReservationItem[] };
          error?: { message?: string };
        };
        if (!res.ok || !body.ok) {
          throw new Error(body.error?.message ?? "Failed to load OTA reservation.");
        }
        const match = (body.data?.reservations ?? []).find((r) => r.id === id) ?? null;
        if (!active) return;
        if (!match) {
          setError("OTA reservation not found.");
          return;
        }
        setReservation(match);

        const qs = new URLSearchParams({
          hotelId: match.hotelId,
          startDate: match.checkInDate,
          endDate: match.checkOutDate,
        });
        const availRes = await fetch(`/api/room-availability?${qs.toString()}`, {
          credentials: "same-origin",
        });
        const availJson = (await availRes.json().catch(() => ({}))) as {
          ok?: boolean;
          data?: { rooms?: RoomOption[] };
          error?: { message?: string };
        };
        if (!active) return;
        if (availRes.ok && availJson.ok) {
          const list = availJson.data?.rooms ?? [];
          const freeRooms = list.filter(
            (r) =>
              r.isActive &&
              ((r.availabilityState ?? r.status) === "available" || r.id === match.roomId),
          );
          freeRooms.sort((a, b) => {
            const aMatch = a.categoryId === match.roomCategoryId ? 0 : 1;
            const bMatch = b.categoryId === match.roomCategoryId ? 0 : 1;
            if (aMatch !== bMatch) return aMatch - bMatch;
            return a.roomNumber.localeCompare(b.roomNumber);
          });
          setAllRooms(freeRooms);
          const matching = match.roomCategoryId
            ? freeRooms.filter((r) => r.categoryId === match.roomCategoryId)
            : freeRooms;
          setSelectedRoomId(matching[0]?.id ?? "");
        } else {
          setError(availJson.error?.message ?? "Failed to load available rooms for these dates.");
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load assignment details.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [idParam, router]);

  const visibleRooms = useMemo(() => {
    if (!reservation) return [];
    if (reservation.roomCategoryId && !showAllCategories) {
      return allRooms.filter((r) => r.categoryId === reservation.roomCategoryId);
    }
    return allRooms;
  }, [reservation, allRooms, showAllCategories]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!reservation || !selectedRoomId || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/ota/reservations/${encodeURIComponent(reservation.id)}/assign`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: selectedRoomId, notes: notes.trim() || undefined }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: { message?: string };
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? "Failed to assign room.");
      }
      router.push("/dashboard/ota-reservations");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error while assigning room.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div>
          <h1 className="font-title text-page-title text-on-surface">Assign Physical Room</h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            {reservation
              ? `${reservation.guestName} • ${reservation.externalBookingId} (${formatIstDateRange(
                  reservation.checkInDate,
                  reservation.checkOutDate,
                )})`
              : "Assign an available physical room to this OTA reservation."}
          </p>
        </div>
        <Button href="/dashboard/ota-reservations" variant="secondary" size="md" className="cursor-pointer">
          Back to OTA Reservations
        </Button>
      </div>

      <section className="w-full max-w-full rounded-card border border-border bg-surface-card p-gutter-xl">
        {loading ? (
          <p className="py-8 text-center font-body text-body-md text-on-surface-muted">
            Loading available rooms...
          </p>
        ) : !reservation ? (
          <p role="alert" className="px-gutter-md py-3 rounded-control bg-error-container text-on-error-container font-body text-body-md">
            {error ?? "OTA reservation not found."}
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-lg">
            {error ? (
              <p role="alert" className="px-gutter-md py-3 rounded-control bg-error-container text-on-error-container font-body text-body-md">
                {error}
              </p>
            ) : null}

            <div className="rounded-control border border-border bg-surface px-4 py-3 text-sm">
              <span className="text-on-surface-muted">Booked Category: </span>
              <span className="font-medium text-on-surface">
                {reservation.roomCategoryName ?? "Unmapped OTA Room Type"}
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="assign-room-select" className="font-label text-label-md text-on-surface">
                {reservation.roomCategoryName && !showAllCategories
                  ? `Select ${reservation.roomCategoryName} Room`
                  : "Select Available Physical Room"}{" "}
                <span className="text-error">*</span>
              </label>
              <Select
                id="assign-room-select"
                value={selectedRoomId}
                onChange={(e) => setSelectedRoomId(e.target.value)}
                required
                wrapperClassName="relative w-full"
                className="h-10 pl-gutter-md pr-9"
                iconClassName="w-4 h-4 right-3"
              >
                <option value="">Select a room...</option>
                {visibleRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Room {r.roomNumber} ({r.categoryName})
                  </option>
                ))}
              </Select>
              {visibleRooms.length === 0 ? (
                <p className="text-xs text-warning">
                  No free rooms available for these dates in this category.
                </p>
              ) : null}
            </div>

            {reservation.roomCategoryId ? (
              <label className="flex items-center gap-2 text-xs text-on-surface-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAllCategories}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setShowAllCategories(next);
                    const nextList = next
                      ? allRooms
                      : allRooms.filter((r) => r.categoryId === reservation.roomCategoryId);
                    setSelectedRoomId(nextList[0]?.id ?? "");
                  }}
                />
                Show other room categories (upgrade / override)
              </label>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="assign-notes" className="font-label text-label-md text-on-surface">
                Notes (optional)
              </label>
              <textarea
                id="assign-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Room assignment remarks..."
                className="p-gutter-md rounded-control border border-border bg-surface-card text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            <div className="pt-gutter-md border-t border-border flex items-center justify-end gap-gutter-md">
              <Button href="/dashboard/ota-reservations" variant="secondary" size="md" className="cursor-pointer">
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={submitting || !selectedRoomId}
                className="cursor-pointer"
              >
                {submitting ? "Assigning..." : "Confirm Room Assignment"}
              </Button>
            </div>
          </form>
        )}
      </section>
    </main>
  );
}

export default function AssignOtaRoomPage() {
  return (
    <Suspense fallback={<p className="p-gutter-xl text-sm text-on-surface-muted">Loading assignment page...</p>}>
      <AssignOtaRoomContent />
    </Suspense>
  );
}

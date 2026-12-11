"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { getRouteState } from "@/lib/navigation/clean-route-state";

type OtaReservationDetail = {
  id: string;
  guestName: string;
  guestEmail: string | null;
  guestPhone: string | null;
  externalBookingId: string;
  externalRevisionId: string;
  hotelBookingId: string | null;
  reservationCode: string | null;
  channelName: string;
  hotelName: string;
  roomCategoryName: string | null;
  roomNumber: string | null;
  checkInDate: string;
  checkOutDate: string;
  adults: number;
  children: number;
  grossAmount: number;
  commissionAmount: number;
  netAmount: number;
  acknowledgedAt: string | null;
  conflictMessage: string | null;
};

function formatIstDate(iso: string) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${iso.slice(0, 10)}T12:00:00+05:30`));
}

function formatIstDateTime(iso: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function formatInr(amount: number) {
  return `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(amount)}`;
}

function OtaReservationDetailsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const idParam = searchParams.get("id") ?? "";

  const [item, setItem] = useState<OtaReservationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const id = idParam || getRouteState<{ id?: string }>("ota-reservation-details").id || "";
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

    fetch("/api/ota/reservations", { credentials: "same-origin", cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          data?: { reservations?: OtaReservationDetail[] };
          error?: { message?: string };
        };
        if (!res.ok || !body.ok) {
          throw new Error(body.error?.message ?? "Failed to load OTA reservation.");
        }
        const match = (body.data?.reservations ?? []).find((r) => r.id === id) ?? null;
        if (!active) return;
        if (!match) {
          setError("OTA reservation not found.");
        } else {
          setItem(match);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load OTA reservation.");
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
          <h1 className="font-title text-page-title text-on-surface">
            {item ? item.guestName : "OTA Reservation Details"}
          </h1>
          <p className="font-mono text-xs text-on-surface-muted mt-1">
            {item ? `OTA Ref: ${item.externalBookingId} • Revision: ${item.externalRevisionId}` : ""}
          </p>
        </div>
        <Button href="/dashboard/ota-reservations" variant="secondary" size="md" className="cursor-pointer">
          Back to OTA Reservations
        </Button>
      </div>

      <section className="rounded-card border border-border bg-surface-card p-gutter-xl">
        {loading ? (
          <p className="py-8 text-center font-body text-body-md text-on-surface-muted">
            Loading OTA reservation...
          </p>
        ) : error || !item ? (
          <p role="alert" className="px-gutter-md py-3 rounded-control bg-error-container text-on-error-container font-body text-body-md">
            {error ?? "OTA reservation not found."}
          </p>
        ) : (
          <>
            {item.conflictMessage ? (
              <div className="mb-4 rounded-control border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                {item.conflictMessage}
              </div>
            ) : null}
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              <div>
                <dt className="text-xs text-on-surface-muted">OTA Booking ID</dt>
                <dd className="font-mono text-xs font-medium text-on-surface mt-1">
                  {item.externalBookingId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Hotel Booking ID</dt>
                <dd className="font-mono text-xs font-medium text-primary mt-1">
                  {item.hotelBookingId ?? item.reservationCode ?? "Pending"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Channel</dt>
                <dd className="font-medium text-on-surface mt-1">{item.channelName}</dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Hotel &amp; Category</dt>
                <dd className="font-medium text-on-surface mt-1">
                  {item.hotelName} • {item.roomCategoryName ?? "Unmapped"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Assigned Room</dt>
                <dd className="font-medium text-on-surface mt-1">
                  {item.roomNumber ? `Room ${item.roomNumber}` : "Not assigned"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Stay Dates (IST)</dt>
                <dd className="font-medium text-on-surface mt-1">
                  {formatIstDate(item.checkInDate)} → {formatIstDate(item.checkOutDate)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Guests</dt>
                <dd className="font-medium text-on-surface mt-1">
                  {item.adults} Adult{item.adults === 1 ? "" : "s"}
                  {item.children > 0 ? `, ${item.children} Child` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Gross / Commission / Net (INR)</dt>
                <dd className="font-medium text-on-surface mt-1 tabular-nums">
                  {formatInr(item.grossAmount)} / {formatInr(item.commissionAmount)} /{" "}
                  {formatInr(item.netAmount)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Channex Ack (IST)</dt>
                <dd className="font-medium text-on-surface mt-1">
                  {item.acknowledgedAt
                    ? formatIstDateTime(item.acknowledgedAt)
                    : "Pending acknowledgement"}
                </dd>
              </div>
              {item.guestEmail ? (
                <div>
                  <dt className="text-xs text-on-surface-muted">Guest Email</dt>
                  <dd className="truncate text-on-surface mt-1">{item.guestEmail}</dd>
                </div>
              ) : null}
              {item.guestPhone ? (
                <div>
                  <dt className="text-xs text-on-surface-muted">Guest Phone</dt>
                  <dd className="text-on-surface mt-1">{item.guestPhone}</dd>
                </div>
              ) : null}
            </dl>
          </>
        )}
      </section>
    </main>
  );
}

export default function OtaReservationDetailsPage() {
  return (
    <Suspense fallback={<p className="p-gutter-xl text-sm text-on-surface-muted">Loading OTA reservation...</p>}>
      <OtaReservationDetailsContent />
    </Suspense>
  );
}

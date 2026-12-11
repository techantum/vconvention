"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { getRouteState } from "@/lib/navigation/clean-route-state";

type CheckInDetailItem = {
  id: string;
  bookingCode: string;
  hotelId: string;
  hotelName: string;
  sourceLabel: string;
  guestName: string;
  guestPhone?: string;
  guestEmail?: string;
  checkInStatusLabel: string;
  roomNumber?: string | null;
  categoryName: string;
  actualCheckInAt?: string | null;
  checkInDate: string;
  checkOutDate: string;
  totalPayable: number;
  advanceAmount: number;
  balanceLabel: string;
};

function formatDateShort(iso: string) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${iso.slice(0, 10)}T12:00:00+05:30`));
}

function formatDateTimeDisplay(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function formatInr(amount: number) {
  return `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(amount)}`;
}

function CheckInDetailsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const idParam = searchParams.get("id") ?? "";

  const [item, setItem] = useState<CheckInDetailItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const id = idParam || getRouteState<{ id?: string }>("check-in-details").id || "";
    if (!id) {
      Promise.resolve().then(() => {
        if (!active) return;
        setError("Check-in reservation ID is missing.");
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }

    fetch("/api/check-ins?hotelId=all", { credentials: "same-origin", cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          data?: { arrivals?: CheckInDetailItem[] };
          error?: { message?: string };
        };
        if (!res.ok || !body.ok) {
          throw new Error(body.error?.message ?? "Failed to load check-in details.");
        }
        const match = (body.data?.arrivals ?? []).find((row) => row.id === id) ?? null;
        if (!active) return;
        if (!match) {
          setError("Check-in record not found.");
        } else {
          setItem(match);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load check-in details.");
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
            {item ? `${item.bookingCode} • Check-In Details` : "Check-In Details"}
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            {item ? `${item.hotelName} • ${item.sourceLabel}` : "Guest arrival and room assignment details."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <Button href="/dashboard/check-ins" variant="secondary" size="md" className="cursor-pointer">
            Back to Check-Ins
          </Button>
          {item ? (
            <PermissionGate
              permission={["all_reservations.update", "reservations_check_in.update"]}
              hotelId={item.hotelId}
            >
              <Button
                href={`/dashboard/edit-reservation?id=${encodeURIComponent(item.id)}`}
                variant="primary"
                size="md"
                className="cursor-pointer"
              >
                Open Reservation
              </Button>
            </PermissionGate>
          ) : null}
        </div>
      </div>

      <section className="rounded-card border border-border bg-surface-card p-gutter-xl">
        {loading ? (
          <p className="py-8 text-center font-body text-body-md text-on-surface-muted">
            Loading check-in details...
          </p>
        ) : error || !item ? (
          <p role="alert" className="px-gutter-md py-3 rounded-control bg-error-container text-on-error-container font-body text-body-md">
            {error ?? "Check-in record not found."}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg text-body-md">
            <div>
              <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                Guest Name
              </span>
              <span className="font-label text-label-md text-on-surface">{item.guestName}</span>
            </div>
            <div>
              <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                Check-In Status
              </span>
              <span className="font-label text-label-md text-on-surface">
                {item.checkInStatusLabel}
              </span>
            </div>
            <div>
              <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                Room Assigned
              </span>
              <span className="font-body text-body-md text-on-surface">
                {item.roomNumber
                  ? `${item.categoryName} • Room ${item.roomNumber}`
                  : `${item.categoryName} • Unassigned`}
              </span>
            </div>
            <div>
              <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                Actual Check-In Date &amp; Time
              </span>
              <span className="font-body text-body-md text-on-surface">
                {formatDateTimeDisplay(item.actualCheckInAt)}
              </span>
            </div>
            <div>
              <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                Stay Window
              </span>
              <span className="font-body text-body-md text-on-surface">
                {`${formatDateShort(item.checkInDate)} → ${formatDateShort(item.checkOutDate)}`}
              </span>
            </div>
            <div>
              <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                Payment &amp; Balance
              </span>
              <span className="font-label text-label-md text-on-surface tabular-nums">
                {item.totalPayable > 0
                  ? `Paid ${formatInr(item.advanceAmount)} / ${formatInr(item.totalPayable)} (${item.balanceLabel})`
                  : item.balanceLabel}
              </span>
            </div>
            {item.guestPhone || item.guestEmail ? (
              <div className="sm:col-span-2 lg:col-span-3">
                <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                  Contact
                </span>
                <span className="font-body text-body-md text-on-surface">
                  {[item.guestPhone, item.guestEmail].filter(Boolean).join(" • ")}
                </span>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </main>
  );
}

export default function CheckInDetailsPage() {
  return (
    <Suspense fallback={<p className="p-gutter-xl text-sm text-on-surface-muted">Loading check-in details...</p>}>
      <CheckInDetailsContent />
    </Suspense>
  );
}

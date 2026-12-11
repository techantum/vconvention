"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { getRouteState } from "@/lib/navigation/clean-route-state";

type CheckoutDetailItem = {
  id: string;
  bookingCode: string;
  hotelName: string;
  sourceLabel: string;
  guestName: string;
  stayStatusLabel: string;
  roomNumber: string;
  categoryName: string;
  actualCheckoutAt?: string | null;
  checkInDate: string;
  checkOutDate: string;
  finalTotalPayable: number;
  inspectionLabel: string;
  inspectionRemarks?: string | null;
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

function CheckoutDetailsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const idParam = searchParams.get("id") ?? "";

  const [item, setItem] = useState<CheckoutDetailItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const id = idParam || getRouteState<{ id?: string }>("checkout-details").id || "";
    if (!id) {
      Promise.resolve().then(() => {
        if (!active) return;
        setError("Checkout reservation ID is missing.");
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }

    fetch("/api/checkouts?hotelId=all", { credentials: "same-origin", cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          data?: { departures?: CheckoutDetailItem[] };
          error?: { message?: string };
        };
        if (!res.ok || !body.ok) {
          throw new Error(body.error?.message ?? "Failed to load checkout details.");
        }
        const match = (body.data?.departures ?? []).find((row) => row.id === id) ?? null;
        if (!active) return;
        if (!match) {
          setError("Checkout record not found.");
        } else {
          setItem(match);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load checkout details.");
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
            {item ? `${item.bookingCode} • Checkout Summary` : "Checkout Summary"}
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            {item ? `${item.hotelName} • ${item.sourceLabel}` : "Departure, inspection, and settlement summary."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <Button href="/dashboard/checkouts" variant="secondary" size="md" className="cursor-pointer">
            Back to Checkouts
          </Button>
          <Button href="/dashboard/invoices" variant="primary" size="md" className="cursor-pointer">
            View Invoices
          </Button>
        </div>
      </div>

      <section className="rounded-card border border-border bg-surface-card p-gutter-xl">
        {loading ? (
          <p className="py-8 text-center font-body text-body-md text-on-surface-muted">
            Loading checkout summary...
          </p>
        ) : error || !item ? (
          <p role="alert" className="px-gutter-md py-3 rounded-control bg-error-container text-on-error-container font-body text-body-md">
            {error ?? "Checkout record not found."}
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
                Stay Status
              </span>
              <span className="font-label text-label-md text-on-surface">
                {item.stayStatusLabel}
              </span>
            </div>
            <div>
              <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                Room &amp; Category
              </span>
              <span className="font-body text-body-md text-on-surface">
                {`${item.roomNumber} • ${item.categoryName}`}
              </span>
            </div>
            <div>
              <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                Actual Checkout Date &amp; Time
              </span>
              <span className="font-body text-body-md text-on-surface">
                {formatDateTimeDisplay(item.actualCheckoutAt)}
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
                Final Payment Total
              </span>
              <span className="font-label text-label-md text-on-surface tabular-nums">
                {`${formatInr(item.finalTotalPayable)} (Settled)`}
              </span>
            </div>
            <div>
              <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                Room Inspection
              </span>
              <span className="font-body text-body-md text-on-surface">
                {item.inspectionLabel}
              </span>
            </div>
            {item.inspectionRemarks ? (
              <div className="sm:col-span-2">
                <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                  Remarks
                </span>
                <span className="font-body text-body-md text-on-surface">
                  {item.inspectionRemarks}
                </span>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </main>
  );
}

export default function CheckoutDetailsPage() {
  return (
    <Suspense fallback={<p className="p-gutter-xl text-sm text-on-surface-muted">Loading checkout summary...</p>}>
      <CheckoutDetailsContent />
    </Suspense>
  );
}

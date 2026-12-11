"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { getRouteState } from "@/lib/navigation/clean-route-state";

type RateHistoryEntryDto = {
  id: string;
  action: string;
  planName: string;
  updatedBy: string;
  updatedAt: string;
  previousRates: {
    weekdayRate: number;
    weekendRate: number;
    corporateRate: number | null;
    extraAdultCharge: number;
  } | null;
  currentRates: {
    weekdayRate: number;
    weekendRate: number;
    corporateRate: number | null;
    extraAdultCharge: number;
  };
};

type RoomRatePlanSummary = {
  id: string;
  hotelName: string;
  categoryName: string;
  planName: string;
};

function formatHistoryRate(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value)}`;
}

function formatHistoryDateTime(value: string) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function RateHistoryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const idParam = searchParams.get("id") ?? "";

  const [plan, setPlan] = useState<RoomRatePlanSummary | null>(null);
  const [entries, setEntries] = useState<RateHistoryEntryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const id = idParam || getRouteState<{ id?: string }>("room-pricing-history").id || "";
    if (!id) {
      Promise.resolve().then(() => {
        if (!active) return;
        setError("Rate plan ID is missing.");
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }

    fetch(`/api/room-pricing/${encodeURIComponent(id)}?history=true`, {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          data?: { ratePlan?: RoomRatePlanSummary; history?: RateHistoryEntryDto[] };
          error?: { message?: string };
        };
        if (!res.ok || !body.ok || !body.data) {
          throw new Error(body.error?.message ?? "Failed to load rate history.");
        }
        if (!active) return;
        setPlan(body.data.ratePlan ?? null);
        setEntries(body.data.history ?? []);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load rate history.");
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
            {plan ? `Rate History — ${plan.categoryName}` : "Rate History"}
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            {plan ? `${plan.hotelName} • ${plan.planName}` : "Audit trail of room rate plan updates."}
          </p>
        </div>
        <Button href="/dashboard/room-pricing" variant="secondary" size="md" className="cursor-pointer">
          Back to Room Pricing
        </Button>
      </div>

      <section className="rounded-card border border-border bg-surface-card p-gutter-xl flex flex-col gap-gutter-md">
        {loading ? (
          <p className="py-8 text-center font-body text-body-md text-on-surface-muted">
            Loading rate history...
          </p>
        ) : error ? (
          <p role="alert" className="px-gutter-md py-3 rounded-control bg-error-container text-on-error-container font-body text-body-md">
            {error}
          </p>
        ) : entries.length === 0 ? (
          <p className="py-8 text-center font-body text-body-md text-on-surface-muted">
            No rate changes recorded yet for this category.
          </p>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-control border border-border bg-surface p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-border pb-gutter-sm">
                <div>
                  <span className="font-label text-label-md text-on-surface">{entry.action}</span>
                  <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                    {`${entry.planName} • Updated by ${entry.updatedBy}`}
                  </span>
                </div>
                <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                  {formatHistoryDateTime(entry.updatedAt)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md text-body-md">
                <div>
                  <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                    Weekday Rate
                  </span>
                  {entry.previousRates ? (
                    <span className="font-supporting text-supporting-sm text-on-surface-muted line-through mr-1.5 tabular-nums">
                      {formatHistoryRate(entry.previousRates.weekdayRate)}
                    </span>
                  ) : null}
                  <span className="font-label text-label-md text-on-surface tabular-nums">
                    {formatHistoryRate(entry.currentRates.weekdayRate)}
                  </span>
                </div>
                <div>
                  <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                    Weekend Rate
                  </span>
                  {entry.previousRates ? (
                    <span className="font-supporting text-supporting-sm text-on-surface-muted line-through mr-1.5 tabular-nums">
                      {formatHistoryRate(entry.previousRates.weekendRate)}
                    </span>
                  ) : null}
                  <span className="font-label text-label-md text-on-surface tabular-nums">
                    {formatHistoryRate(entry.currentRates.weekendRate)}
                  </span>
                </div>
                <div>
                  <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                    Corporate Rate
                  </span>
                  {entry.previousRates ? (
                    <span className="font-supporting text-supporting-sm text-on-surface-muted line-through mr-1.5 tabular-nums">
                      {formatHistoryRate(entry.previousRates.corporateRate)}
                    </span>
                  ) : null}
                  <span className="font-label text-label-md text-on-surface tabular-nums">
                    {formatHistoryRate(entry.currentRates.corporateRate)}
                  </span>
                </div>
                <div>
                  <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                    Extra Adult
                  </span>
                  {entry.previousRates ? (
                    <span className="font-supporting text-supporting-sm text-on-surface-muted line-through mr-1.5 tabular-nums">
                      {formatHistoryRate(entry.previousRates.extraAdultCharge)}
                    </span>
                  ) : null}
                  <span className="font-label text-label-md text-on-surface tabular-nums">
                    {formatHistoryRate(entry.currentRates.extraAdultCharge)}
                  </span>
                </div>
              </div>
            </div>
          ))
        )}
      </section>
    </main>
  );
}

export default function RoomPricingHistoryPage() {
  return (
    <Suspense fallback={<p className="p-gutter-xl text-sm text-on-surface-muted">Loading rate history...</p>}>
      <RateHistoryContent />
    </Suspense>
  );
}

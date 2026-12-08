"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Pagination } from "@/components/ui/pagination";
import type {
  InspectionHotelOption,
  RoomInspectionRecord,
} from "../room-inspections/room-inspections-client";

function AlignedHotelSelect({
  value,
  hotels,
  onChange,
}: {
  value: string;
  hotels: InspectionHotelOption[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative flex w-full items-center sm:w-auto">
      <select
        aria-label="Filter by Hotel"
        aria-expanded={open}
        value={value}
        onMouseDown={() => setOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key)) setOpen(true);
          else if (e.key === "Escape" || e.key === "Tab") setOpen(false);
        }}
        onChange={(e) => {
          setOpen(false);
          onChange(e.target.value);
        }}
        onBlur={() => setOpen(false)}
        style={{ backgroundImage: "none" }}
        className="h-10 w-full cursor-pointer appearance-none rounded-control border border-border bg-surface-card pr-8 pl-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:w-56"
      >
        <option value="all">All Hotels</option>
        {hotels.map((hotel) => (
          <option key={hotel.id} value={hotel.id}>
            {hotel.name} ({hotel.code})
          </option>
        ))}
      </select>
      <svg
        className={`pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-on-surface-muted transition-transform duration-state-change ${
          open ? "rotate-180" : ""
        }`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  );
}

export function MiscChargesClient({
  initialInspections,
  initialHotels,
}: {
  initialInspections: RoomInspectionRecord[];
  initialHotels: InspectionHotelOption[];
}) {
  const [inspections, setInspections] = useState<RoomInspectionRecord[]>(initialInspections);
  const [hotels] = useState<InspectionHotelOption[]>(initialHotels);
  const [selectedHotelId, setSelectedHotelId] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 2400);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/room-inspections", { credentials: "same-origin", cache: "no-store" })
      .then((res) => res.json())
      .then((body: { ok?: boolean; data?: { inspections?: RoomInspectionRecord[] } }) => {
        if (active && body.ok && Array.isArray(body.data?.inspections)) {
          setInspections(body.data.inspections);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const chargeRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows: Array<{
      inspection: RoomInspectionRecord;
      item: RoomInspectionRecord["items"][number];
      chargeAmount: number;
    }> = [];

    for (const insp of inspections) {
      if (selectedHotelId !== "all" && insp.hotelId !== selectedHotelId) continue;
      for (const item of insp.items) {
        if (item.conditionStatus !== "Damaged" && item.conditionStatus !== "Missing") {
          continue;
        }
        if (
          q &&
          !insp.roomNumber.toLowerCase().includes(q) &&
          !item.itemName.toLowerCase().includes(q) &&
          !insp.hotelName.toLowerCase().includes(q)
        ) {
          continue;
        }
        const missingQty = Math.max(1, item.expectedQuantity - item.observedQuantity);
        const unitCost = item.replacementCost ?? 0;
        rows.push({
          inspection: insp,
          item,
          chargeAmount: unitCost * missingQty,
        });
      }
    }
    return rows;
  }, [inspections, selectedHotelId, search]);

  const totalPages = Math.max(1, Math.ceil(chargeRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return chargeRows.slice(start, start + pageSize);
  }, [chargeRows, pageSize, safePage]);

  async function resolveCharge(
    inspection: RoomInspectionRecord,
    item: RoomInspectionRecord["items"][number],
  ) {
    setBusyId(item.id);
    try {
      const response = await fetch(
        `/api/room-inspections/${encodeURIComponent(inspection.id)}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: [
              {
                id: item.id,
                conditionStatus: "Verified",
                observedQuantity: item.expectedQuantity,
              },
            ],
          }),
        },
      );
      const body = (await response.json()) as {
        ok?: boolean;
        data?: { inspection?: RoomInspectionRecord };
        error?: { message?: string };
      };
      if (!response.ok || !body.ok || !body.data?.inspection) {
        throw new Error(body.error?.message ?? "Failed to update item.");
      }

      const updated = body.data.inspection;
      setInspections((current) =>
        current.map((row) => (row.id === updated.id ? { ...row, ...updated } : row)),
      );
      showToast(`Marked ${item.itemName} as Verified for Room ${inspection.roomNumber}.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Failed to update item.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
            Miscellaneous Charges
          </h1>
          <p className="text-sm leading-5 text-on-surface-muted">
            Replacement charges automatically flagged from Damaged or Missing items during room inspections.
          </p>
        </div>
        <Link
          href="/dashboard/room-inspections"
          className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-4 text-[13px] font-medium text-on-surface hover:bg-surface-muted whitespace-nowrap"
        >
          View Room Inspections
        </Link>
      </div>

      <section
        aria-label="Miscellaneous Charges Table"
        className="overflow-hidden rounded-card border border-border bg-surface-card"
      >
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6">
          <div className="relative w-full sm:w-auto">
            <svg
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-on-surface-muted"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search room or item..."
              aria-label="Search miscellaneous charges"
              className="h-10 w-full rounded-control border border-border bg-surface-card pr-3 pl-9 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:w-64"
            />
          </div>

          <AlignedHotelSelect
            value={selectedHotelId}
            hotels={hotels}
            onChange={(val) => {
              setSelectedHotelId(val);
              setPage(1);
            }}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Room
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Hotel &amp; Category
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Item Name
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Condition
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Description
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Replacement Charge
                </th>
                <th scope="col" className="px-4 py-3 text-right text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-sm text-on-surface-muted">
                    No damaged or missing items flagged across room inspections.
                  </td>
                </tr>
              ) : (
                paginatedRows.map(({ inspection, item, chargeAmount }) => (
                  <tr key={item.id} className="transition-colors duration-150 hover:bg-surface">
                    <td className="px-4 py-3 text-[13px] font-semibold whitespace-nowrap text-on-surface tabular-nums">
                      <Link
                        href={`/dashboard/schedule-edit-inspection?id=${encodeURIComponent(inspection.id)}`}
                        className="hover:text-primary"
                      >
                        Room {inspection.roomNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface-muted">
                      {inspection.hotelName}
                      {inspection.categoryName ? ` · ${inspection.categoryName}` : ""}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium whitespace-nowrap text-on-surface">
                      {item.itemName} ({item.kind})
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center rounded-full bg-error-container px-2.5 py-1 text-xs font-medium text-on-error-container">
                        {item.conditionStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-on-surface-muted max-w-[260px]">
                      {item.remarks || "—"}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium whitespace-nowrap text-on-surface tabular-nums">
                      {chargeAmount > 0 ? `₹${chargeAmount.toLocaleString("en-IN")}` : "—"}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void resolveCharge(inspection, item)}
                        className="h-8 rounded-control border border-border bg-surface-card px-3 text-xs text-on-surface hover:bg-surface-muted disabled:opacity-60"
                      >
                        Mark Verified
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {chargeRows.length > 10 ? (
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={chargeRows.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
            itemLabel="charges"
          />
        ) : null}
      </section>

      {toast ? (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-control border border-border bg-on-surface px-4 py-3 text-[13px] font-medium text-surface-card shadow-lg"
        >
          {toast}
        </div>
      ) : null}
    </main>
  );
}

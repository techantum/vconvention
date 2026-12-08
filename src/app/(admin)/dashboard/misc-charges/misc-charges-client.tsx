"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import type {
  InspectionHotelOption,
  RoomInspectionRecord,
} from "../room-inspections/room-inspections-client";

export type MiscChargeRecord = {
  id: string;
  chargeCode: string;
  hotelId: string;
  hotelName: string;
  hotelCode: string;
  roomId: string | null;
  roomNumber: string;
  bookingRef: string | null;
  guestName: string | null;
  inspectionItemId: string | null;
  chargeCategory: string;
  description: string;
  quantity: number;
  unitRate: number;
  gstRate: number;
  amount: number;
  folioStatus: string;
  createdAt: string;
};

const CHARGE_CATEGORIES = [
  "Minibar Consumption",
  "Laundry",
  "Extra Bed",
  "Airport Pickup",
  "Damage / Missing Item",
  "Late Checkout",
  "Other Incidental",
] as const;

const FOLIO_STATUSES = ["Draft", "Unpaid", "Posted to Folio", "Voided"] as const;

function statusBadgeClass(status: string): string {
  switch (status) {
    case "Posted to Folio":
      return "bg-success-container text-on-success-container";
    case "Draft":
      return "bg-info-container text-on-info-container";
    case "Voided":
      return "bg-surface-muted text-on-surface-muted";
    case "Damaged":
    case "Missing":
      return "bg-error-container text-on-error-container";
    default:
      return "bg-warning-container text-on-warning-container";
  }
}

type UnifiedChargeRow =
  | {
      source: "charge";
      key: string;
      charge: MiscChargeRecord;
    }
  | {
      source: "inspection";
      key: string;
      inspection: RoomInspectionRecord;
      item: RoomInspectionRecord["items"][number];
      chargeAmount: number;
    };

export function MiscChargesClient({
  initialInspections,
  initialCharges = [],
  initialHotels,
}: {
  initialInspections: RoomInspectionRecord[];
  initialCharges?: MiscChargeRecord[];
  initialHotels: InspectionHotelOption[];
}) {
  const [inspections, setInspections] = useState<RoomInspectionRecord[]>(initialInspections);
  const [charges, setCharges] = useState<MiscChargeRecord[]>(initialCharges);
  const [hotels] = useState<InspectionHotelOption[]>(initialHotels);
  const [selectedHotelId, setSelectedHotelId] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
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
    Promise.all([
      fetch("/api/room-inspections", { credentials: "same-origin", cache: "no-store" }).then(
        (res) => res.json(),
      ),
      fetch("/api/misc-charges", { credentials: "same-origin", cache: "no-store" }).then((res) =>
        res.json(),
      ),
    ])
      .then(
        ([inspBody, chargesBody]: [
          { ok?: boolean; data?: { inspections?: RoomInspectionRecord[] } },
          { ok?: boolean; data?: { charges?: MiscChargeRecord[] } },
        ]) => {
          if (!active) return;
          if (inspBody?.ok && Array.isArray(inspBody.data?.inspections)) {
            setInspections(inspBody.data.inspections);
          }
          if (chargesBody?.ok && Array.isArray(chargesBody.data?.charges)) {
            setCharges(chargesBody.data.charges);
          }
        },
      )
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  const unifiedRows = useMemo<UnifiedChargeRow[]>(() => {
    const q = search.trim().toLowerCase();
    const rows: UnifiedChargeRow[] = [];
    const linkedInspectionItemIds = new Set(
      charges.map((c) => c.inspectionItemId).filter((id): id is string => Boolean(id)),
    );

    for (const charge of charges) {
      if (selectedHotelId !== "all" && charge.hotelId !== selectedHotelId) continue;
      if (categoryFilter !== "all" && charge.chargeCategory !== categoryFilter) continue;
      if (statusFilter !== "all" && charge.folioStatus !== statusFilter) continue;
      if (
        q &&
        !charge.roomNumber.toLowerCase().includes(q) &&
        !(charge.guestName ?? "").toLowerCase().includes(q) &&
        !(charge.bookingRef ?? "").toLowerCase().includes(q) &&
        charge.description.toLowerCase().includes(q) &&
        charge.hotelName.toLowerCase().includes(q)
      ) {
        continue;
      }
      rows.push({ source: "charge", key: `chg-${charge.id}`, charge });
    }

    for (const insp of inspections) {
      if (selectedHotelId !== "all" && insp.hotelId !== selectedHotelId) continue;
      for (const item of insp.items) {
        if (item.conditionStatus !== "Damaged" && item.conditionStatus !== "Missing") {
          continue;
        }
        if (linkedInspectionItemIds.has(item.id)) continue;
        if (categoryFilter !== "all" && categoryFilter !== "Damage / Missing Item") continue;
        if (statusFilter !== "all" && statusFilter !== "Unpaid") continue;
        if (
          q &&
          !insp.roomNumber.toLowerCase().includes(q) &&
          !(insp.guestName ?? "").toLowerCase().includes(q) &&
          !item.itemName.toLowerCase().includes(q) &&
          !insp.hotelName.toLowerCase().includes(q)
        ) {
          continue;
        }
        const missingQty = Math.max(1, item.expectedQuantity - item.observedQuantity);
        const unitCost = item.replacementCost ?? 0;
        rows.push({
          source: "inspection",
          key: `insp-${item.id}`,
          inspection: insp,
          item,
          chargeAmount: unitCost * missingQty,
        });
      }
    }

    return rows;
  }, [charges, inspections, selectedHotelId, categoryFilter, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(unifiedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return unifiedRows.slice(start, start + pageSize);
  }, [unifiedRows, pageSize, safePage]);

  async function voidCharge(charge: MiscChargeRecord) {
    setBusyId(charge.id);
    try {
      const response = await fetch(`/api/misc-charges/${encodeURIComponent(charge.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folioStatus: "Voided" }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        data?: { charge?: MiscChargeRecord };
        error?: { message?: string };
      };
      if (!response.ok || !body.ok || !body.data?.charge) {
        throw new Error(body.error?.message ?? "Failed to void charge.");
      }

      const updated = body.data.charge;
      setCharges((current) =>
        current.map((row) => (row.id === updated.id ? { ...row, ...updated } : row)),
      );
      showToast(`Charge ${charge.chargeCode} voided.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Failed to void charge.");
    } finally {
      setBusyId(null);
    }
  }

  async function resolveInspectionItem(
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
      <div className="sticky top-16 z-10 -mx-4 -mt-4 flex flex-col gap-4 border-b border-border bg-surface px-4 py-4 sm:-mx-6 sm:-mt-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
            Miscellaneous Charges
          </h1>
          <p className="text-sm leading-5 text-on-surface-muted">
            Post mini-bar, laundry, late checkout, and incidental charges to active guest folios.
          </p>
        </div>
        <Link
          href={
            selectedHotelId !== "all"
              ? `/dashboard/add-edit-miscellaneous-charge?hotelId=${encodeURIComponent(selectedHotelId)}`
              : "/dashboard/add-edit-miscellaneous-charge"
          }
          className="inline-flex h-10 items-center justify-center gap-2 rounded-control bg-primary px-4 text-[13px] font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover whitespace-nowrap"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M5 12h14" />
            <path d="M12 5v14" />
          </svg>
          <span>Post Charge</span>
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
              placeholder="Search room or guest..."
              aria-label="Search room or guest"
              className="h-10 w-full rounded-control border border-border bg-surface-card pr-3 pl-9 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:w-64"
            />
          </div>

          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <Select
              aria-label="Filter by Hotel"
              value={selectedHotelId}
              onChange={(e) => {
                setSelectedHotelId(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-48"
            >
              <option value="all">All Hotels</option>
              {hotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {hotel.name} ({hotel.code})
                </option>
              ))}
            </Select>

            <Select
              aria-label="All Charge Categories"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-48"
            >
              <option value="all">All Charge Categories</option>
              {CHARGE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>

            <Select
              aria-label="All Folio Statuses"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-44"
            >
              <option value="all">All Folio Statuses</option>
              {FOLIO_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Room &amp; Guest
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Charge Category
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Description
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Amount
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Folio Status
                </th>
                <th scope="col" className="px-4 py-3 text-right text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-sm text-on-surface-muted">
                    No miscellaneous charges or flagged inspection items found.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => {
                  if (row.source === "charge") {
                    const { charge } = row;
                    return (
                      <tr key={row.key} className="transition-colors duration-150 hover:bg-surface">
                        <td className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface">
                          <div className="flex flex-col">
                            <span>
                              {charge.roomNumber}
                              {charge.guestName ? ` • ${charge.guestName}` : ""}
                            </span>
                            <span className="text-xs font-normal text-on-surface-muted">
                              {charge.hotelName}
                              {charge.bookingRef ? ` · ${charge.bookingRef}` : ""}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface-muted">
                          {charge.chargeCategory}
                        </td>
                        <td className="px-4 py-3 text-sm text-on-surface max-w-[280px]">
                          {charge.description}
                        </td>
                        <td className="px-4 py-3 text-sm font-semibold whitespace-nowrap text-on-surface tabular-nums">
                          ₹{charge.amount.toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${statusBadgeClass(
                              charge.folioStatus,
                            )}`}
                          >
                            {charge.folioStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Link
                              href={`/dashboard/add-edit-miscellaneous-charge?id=${encodeURIComponent(charge.id)}`}
                              className="inline-flex h-8 items-center rounded-control border border-border bg-surface-card px-3 text-xs text-on-surface hover:bg-surface-muted"
                            >
                              Edit
                            </Link>
                            {charge.folioStatus !== "Voided" ? (
                              <button
                                type="button"
                                disabled={busyId === charge.id}
                                onClick={() => void voidCharge(charge)}
                                className="h-8 rounded-control border border-error/40 bg-surface-card px-3 text-xs text-error hover:bg-error-container disabled:opacity-60"
                              >
                                Void
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  const { inspection, item, chargeAmount } = row;
                  return (
                    <tr key={row.key} className="transition-colors duration-150 hover:bg-surface">
                      <td className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface">
                        <div className="flex flex-col">
                          <span>
                            {inspection.roomNumber}
                            {inspection.guestName ? ` • ${inspection.guestName}` : ""}
                          </span>
                          <span className="text-xs font-normal text-on-surface-muted">
                            {inspection.hotelName}
                            {inspection.categoryName ? ` · ${inspection.categoryName}` : ""}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface-muted">
                        Damage / Missing Item
                      </td>
                      <td className="px-4 py-3 text-sm text-on-surface max-w-[280px]">
                        <span>
                          {item.itemName} ({item.conditionStatus})
                        </span>
                        {item.remarks ? (
                          <span className="block text-xs text-on-surface-muted">{item.remarks}</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold whitespace-nowrap text-on-surface tabular-nums">
                        {chargeAmount > 0 ? `₹${chargeAmount.toLocaleString("en-IN")}` : "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${statusBadgeClass(
                            item.conditionStatus,
                          )}`}
                        >
                          Unpaid ({item.conditionStatus})
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            href={`/dashboard/add-edit-miscellaneous-charge?inspectionItemId=${encodeURIComponent(item.id)}`}
                            className="inline-flex h-8 items-center rounded-control border border-border bg-surface-card px-3 text-xs text-on-surface hover:bg-surface-muted"
                          >
                            Edit
                          </Link>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void resolveInspectionItem(inspection, item)}
                            className="h-8 rounded-control border border-border bg-surface-card px-3 text-xs text-on-surface hover:bg-surface-muted disabled:opacity-60"
                          >
                            Mark Verified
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

        {unifiedRows.length > 10 ? (
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={unifiedRows.length}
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

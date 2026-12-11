"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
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

function billingStatusLabel(status: string): string {
  return status === "Posted to Folio" ? "Added to Bill" : status;
}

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
  const [selectedHotelId, setSelectedHotelId] = useState(
    () => pickDefaultVConventionHotelId(initialHotels) || "all",
  );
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

  const allRows = useMemo<UnifiedChargeRow[]>(() => {
    const rows: UnifiedChargeRow[] = [];
    const linkedInspectionItemIds = new Set(
      charges.map((c) => c.inspectionItemId).filter((id): id is string => Boolean(id)),
    );

    for (const charge of charges) {
      rows.push({ source: "charge", key: `chg-${charge.id}`, charge });
    }

    for (const insp of inspections) {
      for (const item of insp.items) {
        if (item.conditionStatus !== "Damaged" && item.conditionStatus !== "Missing") {
          continue;
        }
        if (linkedInspectionItemIds.has(item.id)) continue;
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
  }, [charges, inspections]);

  function getRowMeta(row: UnifiedChargeRow) {
    if (row.source === "charge") {
      return {
        hotelId: row.charge.hotelId,
        category: row.charge.chargeCategory,
        status: row.charge.folioStatus,
        searchable: [
          row.charge.roomNumber,
          row.charge.guestName ?? "",
          row.charge.bookingRef ?? "",
          row.charge.chargeCode,
          row.charge.chargeCategory,
          row.charge.description,
          row.charge.hotelName,
        ]
          .join(" ")
          .toLowerCase(),
      };
    }
    return {
      hotelId: row.inspection.hotelId,
      category: "Damage / Missing Item",
      status: "Unpaid",
      searchable: [
        row.inspection.roomNumber,
        row.inspection.guestName ?? "",
        row.inspection.hotelName,
        row.inspection.categoryName ?? "",
        row.item.itemName,
        row.item.remarks ?? "",
        "Damage / Missing Item",
      ]
        .join(" ")
        .toLowerCase(),
    };
  }

  const availableHotels = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matchingHotelIds = new Set<string>();
    for (const row of allRows) {
      const meta = getRowMeta(row);
      if (categoryFilter !== "all" && meta.category !== categoryFilter) continue;
      if (statusFilter !== "all" && meta.status !== statusFilter) continue;
      if (q && !meta.searchable.includes(q)) continue;
      matchingHotelIds.add(meta.hotelId);
    }
    if (categoryFilter === "all" && statusFilter === "all" && !q) {
      return hotels;
    }
    return hotels.filter((h) => matchingHotelIds.has(h.id) || h.id === selectedHotelId);
  }, [allRows, hotels, categoryFilter, statusFilter, search, selectedHotelId]);

  const availableCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    const present = new Set<string>();
    for (const row of allRows) {
      const meta = getRowMeta(row);
      if (selectedHotelId !== "all" && meta.hotelId !== selectedHotelId) continue;
      if (statusFilter !== "all" && meta.status !== statusFilter) continue;
      if (q && !meta.searchable.includes(q)) continue;
      present.add(meta.category);
    }
    if (categoryFilter !== "all") present.add(categoryFilter);
    const ordered: string[] = CHARGE_CATEGORIES.filter((cat) => present.has(cat));
    for (const cat of present) {
      if (!ordered.includes(cat)) ordered.push(cat);
    }
    return ordered;
  }, [allRows, selectedHotelId, statusFilter, search]);

  const availableStatuses = useMemo(() => {
    const q = search.trim().toLowerCase();
    const present = new Set<string>();
    for (const row of allRows) {
      const meta = getRowMeta(row);
      if (selectedHotelId !== "all" && meta.hotelId !== selectedHotelId) continue;
      if (categoryFilter !== "all" && meta.category !== categoryFilter) continue;
      if (q && !meta.searchable.includes(q)) continue;
      present.add(meta.status);
    }
    if (statusFilter !== "all") present.add(statusFilter);
    const ordered: string[] = FOLIO_STATUSES.filter((st) => present.has(st));
    for (const st of present) {
      if (!ordered.includes(st)) ordered.push(st);
    }
    return ordered;
  }, [allRows, selectedHotelId, categoryFilter, search]);

  const unifiedRows = useMemo<UnifiedChargeRow[]>(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((row) => {
      const meta = getRowMeta(row);
      if (selectedHotelId !== "all" && meta.hotelId !== selectedHotelId) return false;
      if (categoryFilter !== "all" && meta.category !== categoryFilter) return false;
      if (statusFilter !== "all" && meta.status !== statusFilter) return false;
      if (q && !meta.searchable.includes(q)) return false;
      return true;
    });
  }, [allRows, selectedHotelId, categoryFilter, statusFilter, search]);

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
            Post mini-bar, laundry, late checkout, and incidental charges to active guest bills.
          </p>
        </div>
        <PermissionGate permission={["misc_charges.create", "room_operations_audits.create"]}>
          <Link
            href={
              selectedHotelId !== "all"
                ? `/dashboard/misc-charges/create?hotelId=${encodeURIComponent(selectedHotelId)}`
                : "/dashboard/misc-charges/create"
            }
            className="inline-flex h-10 items-center justify-center gap-2 rounded-control bg-primary px-4 text-[13px] font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover whitespace-nowrap"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="M12 5v14" />
            </svg>
            <span>Post Charge</span>
          </Link>
        </PermissionGate>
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
                setCategoryFilter("all");
                setStatusFilter("all");
                setPage(1);
              }}
              className="w-full sm:w-48"
            >
              <option value="all">All Hotels</option>
              {availableHotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {displayHotelName(hotel.name)}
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
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>

            <Select
              aria-label="All Billing Statuses"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-44"
            >
              <option value="all">All Billing Statuses</option>
              {availableStatuses.map((status) => (
                <option key={status} value={status}>
                  {billingStatusLabel(status)}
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
                  Billing Status
                </th>
                <th scope="col" className="px-4 py-3 text-center text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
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
                            {billingStatusLabel(charge.folioStatus)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <PermissionGate permission={["misc_charges.update", "room_operations_audits.update"]} hotelId={charge.hotelId}>
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {charge.folioStatus === "Draft" ? (
                                <Link
                                  href={`/dashboard/misc-charges/edit/${encodeURIComponent(charge.id)}`}
                                  className="inline-flex h-8 items-center rounded-control border border-border bg-surface-card px-3 text-xs text-on-surface hover:bg-surface-muted"
                                >
                                  Edit
                                </Link>
                              ) : null}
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
                          </PermissionGate>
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
                        <PermissionGate permission={["misc_charges.update", "room_operations_audits.update"]} hotelId={inspection.hotelId}>
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Link
                              href={`/dashboard/misc-charges/edit?inspectionItemId=${encodeURIComponent(item.id)}`}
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
                        </PermissionGate>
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

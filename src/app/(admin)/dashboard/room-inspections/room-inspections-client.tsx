"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Pagination } from "@/components/ui/pagination";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { setRouteState } from "@/lib/navigation/clean-route-state";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";

export type InspectionChecklistItem = {
  id: string;
  itemId: string;
  kind: string;
  itemName: string;
  expectedQuantity: number;
  observedQuantity: number;
  isMandatory: boolean;
  conditionStatus: string;
  remarks: string | null;
  replacementCost?: number | null;
};

export type RoomInspectionRecord = {
  id: string;
  hotelId: string;
  hotelName: string;
  hotelCode: string;
  roomId: string;
  roomNumber: string;
  roomStatus?: string;
  categoryId: string | null;
  categoryName: string | null;
  inspectionType: string;
  guestName: string | null;
  reservationRef: string | null;
  inspectedByName: string | null;
  overallStatus: string;
  exceptionApproved?: boolean;
  exceptionReason?: string | null;
  exceptionApprovedBy?: string | null;
  remarks: string | null;
  createdAt: string;
  updatedAt: string;
  checklistTotal: number;
  checklistVerified: number;
  items: InspectionChecklistItem[];
};

export type InspectionHotelOption = {
  id: string;
  code: string;
  name: string;
};

function statusBadgeClasses(status: string): string {
  switch (status) {
    case "Approved":
    case "Passed":
      return "bg-success-container text-on-success-container";
    case "Issues Flagged":
      return "bg-error-container text-on-error-container";
    case "In Progress":
      return "bg-info-container text-on-info-container";
    default:
      return "bg-warning-container text-on-warning-container";
  }
}

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatCreatedDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function RoomInspectionsClient({
  initialInspections,
  initialHotels,
}: {
  initialInspections: RoomInspectionRecord[];
  initialHotels: InspectionHotelOption[];
}) {
  const [inspections, setInspections] = useState<RoomInspectionRecord[]>(initialInspections);
  const [hotels, setHotels] = useState<InspectionHotelOption[]>(initialHotels);
  const [selectedHotelId, setSelectedHotelId] = useState<string>(
    () => pickDefaultVConventionHotelId(initialHotels) || "all",
  );
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [hotelOpen, setHotelOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [exceptionTarget, setExceptionTarget] = useState<RoomInspectionRecord | null>(null);
  const [exceptionReason, setExceptionReason] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 2600);
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/room-inspections", { credentials: "same-origin", cache: "no-store" }).then(
        (res) => res.json(),
      ),
      fetch("/api/hotels?status=active", { credentials: "same-origin", cache: "no-store" }).then(
        (res) => res.json(),
      ),
    ])
      .then(
        ([inspBody, hotelsBody]: [
          { ok?: boolean; data?: { inspections?: RoomInspectionRecord[] } },
          { ok?: boolean; data?: { hotels?: InspectionHotelOption[] } },
        ]) => {
          if (!active) return;
          if (inspBody?.ok && Array.isArray(inspBody.data?.inspections)) {
            setInspections(inspBody.data.inspections);
          }
          if (hotelsBody?.ok && Array.isArray(hotelsBody.data?.hotels)) {
            setHotels(hotelsBody.data.hotels);
          }
        },
      )
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  const filteredInspections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inspections.filter((row) => {
      if (selectedHotelId !== "all" && row.hotelId !== selectedHotelId) return false;
      if (statusFilter !== "all" && row.overallStatus !== statusFilter) return false;
      if (fromDate || toDate) {
        const dateKey = toLocalDateKey(row.createdAt);
        if (!dateKey) return false;
        if (fromDate && dateKey < fromDate) return false;
        if (toDate && dateKey > toDate) return false;
      }
      if (!q) return true;
      return (
        row.roomNumber.toLowerCase().includes(q) ||
        (row.categoryName ?? "").toLowerCase().includes(q) ||
        row.inspectionType.toLowerCase().includes(q) ||
        (row.inspectedByName ?? "").toLowerCase().includes(q) ||
        row.hotelName.toLowerCase().includes(q)
      );
    });
  }, [inspections, selectedHotelId, statusFilter, fromDate, toDate, search]);

  const totalPages = Math.max(1, Math.ceil(filteredInspections.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedInspections = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredInspections.slice(start, start + pageSize);
  }, [filteredInspections, pageSize, safePage]);

  async function approveInspection(
    row: RoomInspectionRecord,
    exceptionPayload?: { exceptionApproved: boolean; exceptionReason: string },
  ) {
    const incompleteMandatory = row.items.filter(
      (item) =>
        item.isMandatory &&
        item.conditionStatus !== "Verified" &&
        item.conditionStatus !== "Not Applicable",
    );

    if (incompleteMandatory.length > 0 && !exceptionPayload) {
      setExceptionReason(row.exceptionReason ?? "");
      setExceptionTarget(row);
      return;
    }

    setBusyId(row.id);
    try {
      const response = await fetch(`/api/room-inspections/${encodeURIComponent(row.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          overallStatus: "Approved",
          ...(exceptionPayload ?? {}),
        }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        data?: { inspection?: RoomInspectionRecord };
        error?: { message?: string };
      };
      if (!response.ok || !body.ok || !body.data?.inspection) {
        throw new Error(body.error?.message ?? "Failed to approve inspection.");
      }

      const updated = body.data.inspection;
      setInspections((current) =>
        current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
      );
      setExceptionTarget(null);
      setExceptionReason("");
      showToast(
        exceptionPayload
          ? `Room ${row.roomNumber} approved via authorised exception.`
          : `Room ${row.roomNumber} approved.`,
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Failed to approve inspection.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
      <div className="sticky top-16 z-10 -mx-4 -mt-4 flex flex-col gap-4 border-b border-border bg-surface px-4 py-4 sm:-mx-6 sm:-mt-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
            Room Inspections
          </h1>
          <p className="text-sm leading-5 text-on-surface-muted">
            Verify room readiness, category-assigned assets, and guest amenities before check-in or after checkout.
          </p>
        </div>
        <PermissionGate
          permission={["room_inspections.create", "room_operations_audits.create"]}
          hotelId={selectedHotelId === "all" ? null : selectedHotelId}
        >
          <Link
            href="/dashboard/room-inspections/create"
            onClick={() =>
              setRouteState("room-inspections", {
                hotelId: selectedHotelId !== "all" ? selectedHotelId : undefined,
              })
            }
            className="inline-flex h-10 items-center justify-center gap-2 rounded-control bg-primary px-4 text-[13px] font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover whitespace-nowrap"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M5 12h14" />
              <path d="M12 5v14" />
            </svg>
            <span>Schedule Inspection</span>
          </Link>
        </PermissionGate>
      </div>

      <section
        aria-label="Room Inspections List"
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
              placeholder="Search room, type, or manager..."
              aria-label="Search inspections"
              className="h-10 w-full rounded-control border border-border bg-surface-card pr-3 pl-9 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:w-64"
            />
          </div>

          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <div className="relative flex w-full items-center sm:w-auto">
              <select
                aria-label="Filter by Hotel"
                aria-expanded={hotelOpen}
                value={selectedHotelId}
                onMouseDown={() => setHotelOpen((prev) => !prev)}
                onKeyDown={(e) => {
                  if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key)) {
                    setHotelOpen(true);
                  } else if (e.key === "Escape" || e.key === "Tab") {
                    setHotelOpen(false);
                  }
                }}
                onChange={(e) => {
                  setHotelOpen(false);
                  setSelectedHotelId(e.target.value);
                  setPage(1);
                }}
                onBlur={() => setHotelOpen(false)}
                style={{ backgroundImage: "none" }}
                className="h-10 w-full cursor-pointer appearance-none rounded-control border border-border bg-surface-card pr-8 pl-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:w-56"
              >
                <option value="all">All Hotels</option>
                {hotels.map((hotel) => (
                  <option key={hotel.id} value={hotel.id}>
                    {displayHotelName(hotel.name)}
                  </option>
                ))}
              </select>
              <svg
                className={`pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-on-surface-muted transition-transform duration-state-change ${
                  hotelOpen ? "rotate-180" : ""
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

            <div className="relative flex w-full items-center sm:w-auto">
              <select
                aria-label="Filter by Status"
                aria-expanded={statusOpen}
                value={statusFilter}
                onMouseDown={() => setStatusOpen((prev) => !prev)}
                onKeyDown={(e) => {
                  if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key)) {
                    setStatusOpen(true);
                  } else if (e.key === "Escape" || e.key === "Tab") {
                    setStatusOpen(false);
                  }
                }}
                onChange={(e) => {
                  setStatusOpen(false);
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                onBlur={() => setStatusOpen(false)}
                style={{ backgroundImage: "none" }}
                className="h-10 w-full cursor-pointer appearance-none rounded-control border border-border bg-surface-card pr-8 pl-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:w-44"
              >
                <option value="all">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Issues Flagged">Issues Flagged</option>
                <option value="Passed">Passed</option>
                <option value="Approved">Approved</option>
              </select>
              <svg
                className={`pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-on-surface-muted transition-transform duration-state-change ${
                  statusOpen ? "rotate-180" : ""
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

            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              <input
                type="date"
                aria-label="Filter from created date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:w-40"
              />
              <input
                type="date"
                aria-label="Filter to created date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:w-40"
              />
              {fromDate || toDate ? (
                <button
                  type="button"
                  onClick={() => {
                    setFromDate("");
                    setToDate("");
                    setPage(1);
                  }}
                  className="h-10 rounded-control border border-border bg-surface-card px-3 text-xs font-medium text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                >
                  Clear Dates
                </button>
              ) : null}
            </div>
          </div>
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
                  Inspection Type
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Service Manager
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Checklist Progress
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Created Date
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-center text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginatedInspections.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-sm text-on-surface-muted">
                    No room inspections scheduled yet. Click Schedule Inspection to verify a room&apos;s category assets and amenities.
                  </td>
                </tr>
              ) : (
                paginatedInspections.map((row) => (
                  <tr key={row.id} className="transition-colors duration-150 hover:bg-surface">
                    <td className="px-4 py-3 text-[13px] font-semibold whitespace-nowrap text-on-surface tabular-nums">
                      Room {row.roomNumber}
                    </td>
                    <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface-muted">
                      {row.hotelName}
                      {row.categoryName ? ` · ${row.categoryName}` : ""}
                    </td>
                    <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface">
                      {row.inspectionType}
                    </td>
                    <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface-muted">
                      {row.inspectedByName || "Unassigned"}
                    </td>
                    <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface tabular-nums">
                      {row.checklistTotal === 0
                        ? "No checklist items"
                        : `${row.checklistVerified} / ${row.checklistTotal} verified`}
                    </td>
                    <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface-muted tabular-nums">
                      {formatCreatedDate(row.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${statusBadgeClasses(
                          row.overallStatus,
                        )}`}
                      >
                        {row.overallStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <PermissionGate
                          permission={["room_inspections.update", "room_operations_audits.update"]}
                          hotelId={row.hotelId}
                        >
                          <Link
                            href="/dashboard/room-inspections/edit"
                            onClick={() => setRouteState("room-inspections", { id: row.id })}
                            className="inline-flex h-8 items-center rounded-control border border-border bg-surface-card px-3 text-xs text-on-surface hover:bg-surface-muted"
                          >
                            Edit
                          </Link>
                        </PermissionGate>
                        {row.overallStatus !== "Approved" ? (
                          <button
                            type="button"
                            disabled={busyId === row.id}
                            onClick={() => void approveInspection(row)}
                            className="h-8 rounded-control bg-primary px-3 text-xs font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
                          >
                            Approve Room
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {filteredInspections.length > 10 ? (
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={filteredInspections.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
            itemLabel="inspections"
          />
        ) : null}
      </section>

      {exceptionTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exception-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4"
        >
          <div className="w-full max-w-md rounded-card border border-border bg-surface-card p-6 shadow-xl">
            <h2 id="exception-modal-title" className="text-lg font-semibold text-on-surface">
              Authorised Exception Required
            </h2>
            <p className="mt-1 text-sm text-on-surface-muted">
              Room {exceptionTarget.roomNumber} still has incomplete, damaged, or missing mandatory items:
            </p>
            <ul className="mt-2 list-disc pl-5 text-xs text-error">
              {exceptionTarget.items
                .filter(
                  (i) =>
                    i.isMandatory &&
                    i.conditionStatus !== "Verified" &&
                    i.conditionStatus !== "Not Applicable",
                )
                .map((i) => (
                  <li key={i.id}>
                    {i.itemName} ({i.conditionStatus})
                  </li>
                ))}
            </ul>
            <div className="mt-4 flex flex-col gap-1.5">
              <label htmlFor="insp-exception-reason" className="text-xs font-medium text-on-surface">
                Exception Reason <span className="text-error">*</span>
              </label>
              <textarea
                id="insp-exception-reason"
                rows={3}
                maxLength={300}
                value={exceptionReason}
                onChange={(e) => setExceptionReason(e.target.value)}
                placeholder="Explain why approval is granted despite incomplete mandatory items..."
                className="rounded-control border border-border bg-surface-card p-2.5 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setExceptionTarget(null);
                  setExceptionReason("");
                }}
                className="h-9 rounded-control border border-border bg-surface-card px-3 text-xs font-medium text-on-surface hover:bg-surface-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!exceptionReason.trim() || busyId === exceptionTarget.id}
                onClick={() =>
                  void approveInspection(exceptionTarget, {
                    exceptionApproved: true,
                    exceptionReason: exceptionReason.trim(),
                  })
                }
                className="h-9 rounded-control bg-primary px-3 text-xs font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
              >
                Approve with Exception
              </button>
            </div>
          </div>
        </div>
      ) : null}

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

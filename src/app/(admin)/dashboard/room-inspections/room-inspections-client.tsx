"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { getRouteState, setRouteState } from "@/lib/navigation/clean-route-state";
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

function isBlockingApprovalItem(item: InspectionChecklistItem): boolean {
  return (
    item.conditionStatus === "Damaged" ||
    item.conditionStatus === "Missing" ||
    (item.isMandatory &&
      item.conditionStatus !== "Verified" &&
      item.conditionStatus !== "Not Applicable")
  );
}

function itemConditionBadgeClasses(status: string): string {
  switch (status) {
    case "Verified":
      return "bg-success-container text-on-success-container";
    case "Not Applicable":
      return "bg-surface-muted text-on-surface-muted";
    case "Damaged":
    case "Missing":
      return "bg-error-container text-on-error-container";
    default:
      return "bg-warning-container text-on-warning-container";
  }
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
  const defaultHotelId = useMemo(
    () => pickDefaultVConventionHotelId(hotels) || "all",
    [hotels],
  );
  const [selectedHotelId, setSelectedHotelId] = useState<string>(
    () => pickDefaultVConventionHotelId(initialHotels) || "all",
  );
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const hasActiveFilters =
    search.trim() !== "" ||
    selectedHotelId !== defaultHotelId ||
    statusFilter !== "all" ||
    fromDate !== "" ||
    toDate !== "";

  function handleResetFilters() {
    setSearch("");
    setSelectedHotelId(defaultHotelId);
    setStatusFilter("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  }
  const [busyId, setBusyId] = useState<string | null>(null);
  const [exceptionTarget, setExceptionTarget] = useState<RoomInspectionRecord | null>(null);
  const [exceptionReason, setExceptionReason] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 4000);
  }

  useEffect(() => {
    const saved = getRouteState<{ toast?: string }>("room-inspections");
    if (!saved.toast) return;
    const message = saved.toast;
    setRouteState("room-inspections", {});
    const timer = window.setTimeout(() => showToast(message), 0);
    return () => window.clearTimeout(timer);
  }, []);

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
    let targetRow = row;

    if (!exceptionPayload) {
      setBusyId(row.id);
      try {
        const freshRes = await fetch(`/api/room-inspections/${encodeURIComponent(row.id)}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        const freshBody = (await freshRes.json()) as {
          ok?: boolean;
          data?: { inspection?: RoomInspectionRecord };
        };
        if (freshRes.ok && freshBody.ok && freshBody.data?.inspection) {
          targetRow = { ...row, ...freshBody.data.inspection };
          setInspections((current) =>
            current.map((item) => (item.id === targetRow.id ? targetRow : item)),
          );
        }
      } catch {
        // Fall back to currently loaded items if live refresh fails.
      } finally {
        setBusyId(null);
      }

      const blockingItems = targetRow.items.filter(isBlockingApprovalItem);
      if (blockingItems.length > 0) {
        setExceptionReason(targetRow.exceptionReason ?? "");
        setExceptionTarget(targetRow);
        return;
      }
    }

    setBusyId(targetRow.id);
    try {
      const response = await fetch(`/api/room-inspections/${encodeURIComponent(targetRow.id)}`, {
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
          ? `Room ${targetRow.roomNumber} approved via authorised exception.`
          : `Room ${targetRow.roomNumber} approved.`,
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
          <Button
            href="/dashboard/room-inspections/create"
            variant="primary"
            size="md"
            onClick={() =>
              setRouteState("room-inspections", {
                hotelId: selectedHotelId !== "all" ? selectedHotelId : undefined,
              })
            }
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
          </Button>
        </PermissionGate>
      </div>

      <section
        aria-label="Room Inspections List"
        className="overflow-hidden rounded-card border border-border bg-surface-card"
      >
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:flex-wrap lg:items-center lg:gap-2.5 sm:px-6">
          <div className="relative w-full lg:flex-1 lg:min-w-[220px]">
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
              className="h-10 w-full rounded-control border border-border bg-surface-card pr-3 pl-9 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center">
            <Select
              aria-label="Filter by Hotel"
              value={selectedHotelId}
              onChange={(e) => {
                setSelectedHotelId(e.target.value);
                setPage(1);
              }}
              wrapperClassName="relative w-full lg:w-44"
              className="w-full text-sm"
            >
              <option value="all">All Hotels</option>
              {hotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {displayHotelName(hotel.name)}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              wrapperClassName="relative w-full lg:w-40"
              className="w-full text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Issues Flagged">Issues Flagged</option>
              <option value="Passed">Passed</option>
              <option value="Approved">Approved</option>
            </Select>

            <DatePicker
              aria-label="Filter from created date"
              placeholder="From date"
              value={fromDate}
              onChange={(val) => {
                setFromDate(val);
                setPage(1);
              }}
              className="w-full lg:w-40"
            />

            <DatePicker
              aria-label="Filter to created date"
              placeholder="To date"
              min={fromDate || undefined}
              value={toDate}
              onChange={(val) => {
                setToDate(val);
                setPage(1);
              }}
              className="w-full lg:w-40"
            />

            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={!hasActiveFilters}
              onClick={handleResetFilters}
              className="w-full sm:col-span-2 lg:w-auto"
            >
              Reset Filters
            </Button>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                <th scope="col" className="px-3 py-3 text-xs font-medium whitespace-nowrap text-on-surface-muted">
                  Room
                </th>
                <th scope="col" className="px-3 py-3 text-xs font-medium whitespace-nowrap text-on-surface-muted">
                  Hotel &amp; Category
                </th>
                <th scope="col" className="px-3 py-3 text-xs font-medium whitespace-nowrap text-on-surface-muted">
                  Inspection Type
                </th>
                <th scope="col" className="px-3 py-3 text-xs font-medium whitespace-nowrap text-on-surface-muted">
                  Service Manager
                </th>
                <th scope="col" className="px-3 py-3 text-xs font-medium whitespace-nowrap text-on-surface-muted">
                  Checklist
                </th>
                <th scope="col" className="px-3 py-3 text-xs font-medium whitespace-nowrap text-on-surface-muted">
                  Created
                </th>
                <th scope="col" className="px-3 py-3 text-xs font-medium whitespace-nowrap text-on-surface-muted">
                  Status
                </th>
                <th scope="col" className="px-3 py-3 text-right text-xs font-medium whitespace-nowrap text-on-surface-muted">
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
                    <td className="px-3 py-3 text-[13px] font-semibold whitespace-nowrap text-on-surface tabular-nums">
                      Room {row.roomNumber}
                    </td>
                    <td
                      className="max-w-[160px] px-3 py-3 text-[13px]"
                      title={`${row.hotelName}${row.categoryName ? ` · ${row.categoryName}` : ""}`}
                    >
                      <div className="truncate font-medium text-on-surface">
                        {row.hotelName}
                      </div>
                      {row.categoryName ? (
                        <div className="truncate text-xs text-on-surface-muted">
                          {row.categoryName}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-[13px] whitespace-nowrap text-on-surface">
                      {row.inspectionType}
                    </td>
                    <td className="max-w-[120px] truncate px-3 py-3 text-[13px] text-on-surface-muted" title={row.inspectedByName || "Unassigned"}>
                      {row.inspectedByName || "Unassigned"}
                    </td>
                    <td className="px-3 py-3 text-[13px] whitespace-nowrap text-on-surface tabular-nums">
                      {row.checklistTotal === 0
                        ? "No items"
                        : `${row.checklistVerified} / ${row.checklistTotal} verified`}
                    </td>
                    <td className="px-3 py-3 text-[13px] whitespace-nowrap text-on-surface-muted tabular-nums">
                      {formatCreatedDate(row.createdAt)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadgeClasses(
                          row.overallStatus,
                        )}`}
                      >
                        {row.overallStatus}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <PermissionGate
                          permission={["room_inspections.update", "room_operations_audits.update"]}
                          hotelId={row.hotelId}
                        >
                          <Button
                            href="/dashboard/room-inspections/edit"
                            variant="secondary"
                            size="sm"
                            onClick={() => setRouteState("room-inspections", { id: row.id })}
                            className="px-2.5"
                          >
                            Edit
                          </Button>
                        </PermissionGate>
                        {row.overallStatus !== "Approved" ? (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            disabled={busyId === row.id}
                            onClick={() => void approveInspection(row)}
                            className="px-2.5"
                          >
                            Approve Room
                          </Button>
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
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-card border border-border bg-surface-card p-6 shadow-xl">
            <h2 id="exception-modal-title" className="text-lg font-semibold text-on-surface">
              Authorised Exception Required
            </h2>
            <p className="mt-1 text-sm text-on-surface-muted">
              Room {exceptionTarget.roomNumber} still has incomplete, damaged, or missing items
              across its checklists:
            </p>

            <div className="mt-3 flex-1 space-y-3 overflow-y-auto pr-1">
              {(
                [
                  {
                    label: "Assets",
                    items: exceptionTarget.items.filter((i) => i.kind === "Asset"),
                  },
                  {
                    label: "Amenities",
                    items: exceptionTarget.items.filter((i) => i.kind !== "Asset"),
                  },
                ] as const
              ).map((group) => {
                const verifiedCount = group.items.filter(
                  (i) => i.conditionStatus === "Verified" || i.conditionStatus === "Not Applicable",
                ).length;
                const sortedItems = [...group.items].sort(
                  (a, b) => Number(isBlockingApprovalItem(b)) - Number(isBlockingApprovalItem(a)),
                );

                return (
                  <div
                    key={group.label}
                    className="rounded-control border border-border bg-surface/60 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-on-surface">
                        {group.label}
                      </h3>
                      <span className="text-xs text-on-surface-muted tabular-nums">
                        {verifiedCount} / {group.items.length} verified
                      </span>
                    </div>

                    {sortedItems.length === 0 ? (
                      <p className="mt-1.5 text-xs text-on-surface-muted">
                        No {group.label.toLowerCase()} configured for this room.
                      </p>
                    ) : (
                      <ul className="mt-2 divide-y divide-border/60">
                        {sortedItems.map((item) => {
                          const isBlocking = isBlockingApprovalItem(item);
                          return (
                            <li
                              key={item.id}
                              className="flex flex-col gap-0.5 py-1.5 first:pt-0 last:pb-0"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-xs font-medium ${
                                    isBlocking ? "text-error" : "text-on-surface"
                                  }`}
                                >
                                  {item.itemName}
                                  {!item.isMandatory ? (
                                    <span className="ml-1 font-normal text-on-surface-muted">
                                      (Optional)
                                    </span>
                                  ) : null}
                                </span>
                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${itemConditionBadgeClasses(
                                    item.conditionStatus,
                                  )}`}
                                >
                                  {item.conditionStatus}
                                </span>
                              </div>
                              {item.remarks ? (
                                <p className="text-[11px] text-on-surface-muted">
                                  Issue: {item.remarks}
                                </p>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-col gap-1.5">
              <label
                htmlFor="insp-exception-reason"
                className="text-xs font-medium text-on-surface"
              >
                Exception Reason <span className="text-error">*</span>
              </label>
              <textarea
                id="insp-exception-reason"
                rows={3}
                maxLength={300}
                value={exceptionReason}
                onChange={(e) => setExceptionReason(e.target.value)}
                placeholder="Explain why approval is granted despite incomplete or flagged items..."
                className="rounded-control border border-border bg-surface-card p-2.5 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setExceptionTarget(null);
                  setExceptionReason("");
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!exceptionReason.trim() || busyId === exceptionTarget.id}
                onClick={() =>
                  void approveInspection(exceptionTarget, {
                    exceptionApproved: true,
                    exceptionReason: exceptionReason.trim(),
                  })
                }
              >
                Approve with Exception
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <Toast message={toast} variant="success" onDismiss={() => setToast(null)} />
      ) : null}
    </main>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Toast, type ToastVariant } from "@/components/ui/toast";
import type {
  InspectionHotelOption,
  RoomInspectionRecord,
} from "./room-inspections-client";

const CONDITION_OPTIONS = [
  "Pending",
  "Verified",
  "Damaged",
  "Missing",
  "Not Applicable",
] as const;

function formatLastChecked(updatedAt: string, managerName: string | null): string {
  const d = new Date(updatedAt);
  let dateLabel = "—";
  if (!Number.isNaN(d.getTime())) {
    const now = new Date();
    const isSameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    dateLabel = isSameDay
      ? "Today"
      : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }
  const staff = managerName?.trim();
  return staff ? `${dateLabel} • ${staff}` : dateLabel;
}

function conditionBadgeClass(status: string): string {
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

export function ChecklistBoardClient({
  mode,
  initialInspections,
  initialHotels,
}: {
  mode: "Asset" | "Amenity";
  initialInspections: RoomInspectionRecord[];
  initialHotels: InspectionHotelOption[];
}) {
  const [inspections, setInspections] = useState<RoomInspectionRecord[]>(initialInspections);
  const [hotels] = useState<InspectionHotelOption[]>(initialHotels);
  const defaultHotelId = useMemo(
    () => pickDefaultVConventionHotelId(hotels) || "all",
    [hotels],
  );
  const [selectedHotelId, setSelectedHotelId] = useState(
    () => pickDefaultVConventionHotelId(initialHotels) || "all",
  );
  const [statusFilter, setStatusFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const first = initialInspections[0]?.id;
    return first ? { [first]: true } : {};
  });
  const [draftRemarks, setDraftRemarks] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; variant: ToastVariant } | null>(null);

  const hasActiveFilters =
    search.trim() !== "" ||
    selectedHotelId !== defaultHotelId ||
    (mode === "Asset" && (statusFilter !== "all" || fromDate !== "" || toDate !== ""));

  function handleResetFilters() {
    setSearch("");
    setSelectedHotelId(defaultHotelId);
    setStatusFilter("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  }

  function showToast(message: string, variant: ToastVariant = "success") {
    setToast({ message, variant });
    window.setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 4000);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/room-inspections", { credentials: "same-origin", cache: "no-store" })
      .then((res) => res.json())
      .then((body: { ok?: boolean; data?: { inspections?: RoomInspectionRecord[] } }) => {
        if (active && body.ok && Array.isArray(body.data?.inspections)) {
          const list = body.data.inspections;
          setInspections(list);
          if (list[0]?.id) {
            setExpandedIds((prev) =>
              Object.keys(prev).length === 0 ? { [list[0].id]: true } : prev,
            );
          }
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const groupedInspections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inspections
      .filter((insp) => {
        if (selectedHotelId !== "all" && insp.hotelId !== selectedHotelId) return false;
        if (mode === "Asset" && (fromDate || toDate)) {
          const d = new Date(insp.createdAt);
          if (Number.isNaN(d.getTime())) return false;
          const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          if (fromDate && dateKey < fromDate) return false;
          if (toDate && dateKey > toDate) return false;
        }
        return true;
      })
      .map((insp) => {
        const items = insp.items.filter((item) => {
          const matchesKind = mode === "Asset" ? item.kind === "Asset" : item.kind !== "Asset";
          if (!matchesKind) return false;
          if (mode === "Asset" && statusFilter !== "all") {
            return item.conditionStatus === statusFilter;
          }
          return true;
        });
        return { inspection: insp, items };
      })
      .filter(({ inspection, items }) => {
        if (items.length === 0) return false;
        if (!q) return true;
        return (
          inspection.roomNumber.toLowerCase().includes(q) ||
          inspection.hotelName.toLowerCase().includes(q) ||
          (inspection.categoryName ?? "").toLowerCase().includes(q) ||
          items.some((item) => item.itemName.toLowerCase().includes(q))
        );
      });
  }, [inspections, selectedHotelId, statusFilter, fromDate, toDate, search, mode]);

  const totalPages = Math.max(1, Math.ceil(groupedInspections.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedGroups = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return groupedInspections.slice(start, start + pageSize);
  }, [groupedInspections, pageSize, safePage]);

  function toggleAccordion(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function updateChecklistItems(
    inspection: RoomInspectionRecord,
    updates: Array<{
      id: string;
      conditionStatus?: string;
      observedQuantity?: number;
      remarks?: string | null;
    }>,
    busyToken: string,
  ) {
    setBusyKey(busyToken);
    try {
      const response = await fetch(
        `/api/room-inspections/${encodeURIComponent(inspection.id)}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: updates }),
        },
      );
      const body = (await response.json()) as {
        ok?: boolean;
        data?: { inspection?: RoomInspectionRecord };
        error?: { message?: string };
      };
      if (!response.ok || !body.ok || !body.data?.inspection) {
        throw new Error(body.error?.message ?? "Failed to update checklist.");
      }

      const updated = body.data.inspection;
      setInspections((current) =>
        current.map((row) => (row.id === updated.id ? { ...row, ...updated } : row)),
      );
      setDraftRemarks((prev) => {
        const next = { ...prev };
        for (const item of updates) {
          if (
            item.conditionStatus === "Verified" ||
            item.conditionStatus === "Not Applicable"
          ) {
            delete next[item.id];
          }
        }
        return next;
      });
      showToast(`${mode} status updated for Room ${inspection.roomNumber}.`, "success");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Failed to update status.", "error");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
            {mode === "Asset" ? "Asset Checklists" : "Amenity Checklists"}
          </h1>
          <p className="text-sm leading-5 text-on-surface-muted">
            {mode === "Asset"
              ? "Expand any scheduled room inspection to verify and update physical room asset statuses."
              : "Expand any scheduled room inspection to verify and update guest amenity statuses."}
          </p>
        </div>
      </div>

      <section
        aria-label={`${mode} Checklists`}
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
              placeholder={`Search room or ${mode.toLowerCase()}...`}
              aria-label={`Search ${mode.toLowerCase()} checklists`}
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

            {mode === "Asset" ? (
              <>
                <Select
                  aria-label="Filter by Condition Status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  wrapperClassName="relative w-full lg:w-40"
                  className="w-full text-sm"
                >
                  <option value="all">All Statuses</option>
                  {CONDITION_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </Select>

                <DatePicker
                  aria-label="Filter from date"
                  placeholder="From date"
                  value={fromDate}
                  onChange={(val) => {
                    setFromDate(val);
                    setPage(1);
                  }}
                  className="w-full lg:w-40"
                />

                <DatePicker
                  aria-label="Filter to date"
                  placeholder="To date"
                  min={fromDate || undefined}
                  value={toDate}
                  onChange={(val) => {
                    setToDate(val);
                    setPage(1);
                  }}
                  className="w-full lg:w-40"
                />
              </>
            ) : null}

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

        <div className="flex flex-col divide-y divide-border">
          {paginatedGroups.length === 0 ? (
            <p className="px-6 py-6 text-sm text-on-surface-muted">
              No {mode.toLowerCase()} checklist items found for scheduled room inspections.
            </p>
          ) : (
            paginatedGroups.map(({ inspection, items }) => {
              const isOpen = Boolean(expandedIds[inspection.id]);
              const verifiedCount = items.filter(
                (item) =>
                  item.conditionStatus === "Verified" ||
                  item.conditionStatus === "Not Applicable",
              ).length;

              return (
                <div key={inspection.id} className="bg-surface-card">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleAccordion(inspection.id)}
                      className="flex flex-1 items-center gap-3 text-left"
                    >
                      <svg
                        className={`h-4 w-4 shrink-0 text-on-surface-muted transition-transform duration-150 ${
                          isOpen ? "rotate-90" : ""
                        }`}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                      <div className="flex flex-col gap-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-on-surface tabular-nums">
                            Room {inspection.roomNumber}
                          </span>
                          <span className="text-xs text-on-surface-muted">
                            {inspection.hotelName}
                            {inspection.categoryName ? ` · ${inspection.categoryName}` : ""}
                          </span>
                          <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs text-on-surface">
                            {inspection.inspectionType}
                          </span>
                        </div>
                        <span className="text-xs text-on-surface-muted">
                          Manager: {inspection.inspectedByName || "Unassigned"} ·{" "}
                          <span className="tabular-nums">
                            {verifiedCount} / {items.length} verified
                          </span>
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center gap-2">
                      {verifiedCount < items.length ? (
                        <PermissionGate
                          permission={[
                            mode === "Asset"
                              ? "asset_checklists.update"
                              : "amenity_checklists.update",
                            "room_inspections.update",
                            "room_operations_audits.update",
                          ]}
                          hotelId={inspection.hotelId}
                        >
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={busyKey === `all-${inspection.id}`}
                            onClick={() =>
                              void updateChecklistItems(
                                inspection,
                                items.map((item) => ({
                                  id: item.id,
                                  conditionStatus: "Verified",
                                  observedQuantity: item.expectedQuantity,
                                })),
                                `all-${inspection.id}`,
                              )
                            }
                          >
                            Mark All Verified
                          </Button>
                        </PermissionGate>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-success-container px-2.5 py-1 text-xs font-medium text-on-success-container">
                          All Verified
                        </span>
                      )}
                    </div>
                  </div>

                  {isOpen ? (
                    <div className="border-t border-border bg-surface/50 overflow-x-auto">
                      <table className="w-full min-w-[920px] table-fixed border-collapse text-left">
                        <colgroup>
                          {mode === "Asset" ? (
                            <>
                              <col className="w-[22%]" />
                              <col className="w-[11%]" />
                              <col className="w-[19%]" />
                              <col className="w-[11%]" />
                              <col className="w-[21%]" />
                              <col className="w-[16%]" />
                            </>
                          ) : (
                            <>
                              <col className="w-[20%]" />
                              <col className="w-[11%]" />
                              <col className="w-[10%]" />
                              <col className="w-[11%]" />
                              <col className="w-[10%]" />
                              <col className="w-[22%]" />
                              <col className="w-[16%]" />
                            </>
                          )}
                        </colgroup>
                        <thead className="border-b border-border bg-surface">
                          <tr>
                            <th
                              scope="col"
                              className="py-3 pl-6 pr-4 text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                            >
                              {mode === "Asset" ? "Asset Name" : "Amenity Name"}
                            </th>
                            <th
                              scope="col"
                              className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                            >
                              Requirement
                            </th>
                            {mode === "Asset" ? (
                              <th
                                scope="col"
                                className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                              >
                                Last Checked
                              </th>
                            ) : (
                              <>
                                <th
                                  scope="col"
                                  className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                                >
                                  Expected Qty
                                </th>
                                <th
                                  scope="col"
                                  className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                                >
                                  Observed Qty
                                </th>
                              </>
                            )}
                            <th
                              scope="col"
                              className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                            >
                              Status
                            </th>
                            <th
                              scope="col"
                              className="px-4 py-3 text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                            >
                              Description
                            </th>
                            <th
                              scope="col"
                              className="py-3 pl-4 pr-6 text-right text-[13px] font-medium whitespace-nowrap text-on-surface-muted"
                            >
                              Update Condition
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border bg-surface-card">
                          {items.map((item) => (
                            <tr
                              key={item.id}
                              className="transition-colors duration-150 hover:bg-surface"
                            >
                              <td className="py-3 pl-6 pr-4 align-middle text-sm font-medium text-on-surface">
                                <span className="block truncate" title={item.itemName}>
                                  {item.itemName}
                                </span>
                              </td>
                              <td className="px-4 py-3 align-middle whitespace-nowrap">
                                <span
                                  className={
                                    item.isMandatory
                                      ? "inline-flex items-center rounded-full bg-primary-container px-2.5 py-0.5 text-[11px] font-medium text-primary"
                                      : "inline-flex items-center rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-on-surface-muted"
                                  }
                                >
                                  {item.isMandatory ? "Mandatory" : "Optional"}
                                </span>
                              </td>
                              {mode === "Asset" ? (
                                <td className="px-4 py-3 align-middle text-sm whitespace-nowrap text-on-surface-muted">
                                  {formatLastChecked(
                                    inspection.updatedAt,
                                    inspection.inspectedByName,
                                  )}
                                </td>
                              ) : (
                                <>
                                  <td className="px-4 py-3 align-middle text-sm whitespace-nowrap text-on-surface-muted tabular-nums">
                                    {item.expectedQuantity}
                                  </td>
                                  <td className="px-4 py-3 align-middle text-sm whitespace-nowrap text-on-surface tabular-nums">
                                    <PermissionGate
                                      permission={[
                                        "amenity_checklists.update",
                                        "room_inspections.update",
                                        "room_operations_audits.update",
                                      ]}
                                      hotelId={inspection.hotelId}
                                      fallback={<span>{item.observedQuantity}</span>}
                                    >
                                      <input
                                        type="number"
                                        min={0}
                                        disabled={busyKey === item.id}
                                        aria-label={`Observed quantity for ${item.itemName}`}
                                        value={item.observedQuantity}
                                        onChange={(e) =>
                                          void updateChecklistItems(
                                            inspection,
                                            [
                                              {
                                                id: item.id,
                                                observedQuantity: Math.max(
                                                  0,
                                                  Number.parseInt(e.target.value || "0", 10),
                                                ),
                                              },
                                            ],
                                            item.id,
                                          )
                                        }
                                        className="h-9 w-20 rounded-control border border-border bg-surface-card px-2.5 text-sm text-on-surface tabular-nums focus:border-primary focus:outline-none disabled:opacity-60"
                                      />
                                    </PermissionGate>
                                  </td>
                                </>
                              )}
                              <td className="px-4 py-3 align-middle whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${conditionBadgeClass(
                                    item.conditionStatus,
                                  )}`}
                                >
                                  {item.conditionStatus}
                                </span>
                              </td>
                              <td className="px-4 py-3 align-middle">
                                {item.conditionStatus === "Damaged" ||
                                item.conditionStatus === "Missing" ? (
                                  <PermissionGate
                                    permission={[
                                      mode === "Asset"
                                        ? "asset_checklists.update"
                                        : "amenity_checklists.update",
                                      "room_inspections.update",
                                      "room_operations_audits.update",
                                    ]}
                                    hotelId={inspection.hotelId}
                                    fallback={
                                      <span className="block break-words text-xs text-on-surface-muted">
                                        {item.remarks || "—"}
                                      </span>
                                    }
                                  >
                                    <div className="flex w-full items-center gap-1.5">
                                      <input
                                        type="text"
                                        maxLength={300}
                                        disabled={busyKey === `desc-${item.id}`}
                                        aria-label={`Description for ${item.itemName}`}
                                        value={draftRemarks[item.id] ?? item.remarks ?? ""}
                                        onChange={(e) =>
                                          setDraftRemarks((prev) => ({
                                            ...prev,
                                            [item.id]: e.target.value,
                                          }))
                                        }
                                        placeholder={`Describe what happened (${item.conditionStatus.toLowerCase()})...`}
                                        className="h-9 min-w-0 flex-1 rounded-control border border-border bg-surface-card px-2.5 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none disabled:opacity-60"
                                      />
                                      <Button
                                        type="button"
                                        variant="secondary"
                                        size="sm"
                                        disabled={busyKey === `desc-${item.id}`}
                                        onClick={() =>
                                          void updateChecklistItems(
                                            inspection,
                                            [
                                              {
                                                id: item.id,
                                                remarks:
                                                  (draftRemarks[item.id] ?? item.remarks ?? "").trim() ||
                                                  null,
                                              },
                                            ],
                                            `desc-${item.id}`,
                                          )
                                        }
                                        className="h-9 shrink-0 px-2.5"
                                      >
                                        Save
                                      </Button>
                                    </div>
                                  </PermissionGate>
                                ) : (
                                  <span className="block break-words text-xs text-on-surface-muted">
                                    {item.remarks || "—"}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 pl-4 pr-6 align-middle text-right whitespace-nowrap">
                                <PermissionGate
                                  permission={[
                                    mode === "Asset"
                                      ? "asset_checklists.update"
                                      : "amenity_checklists.update",
                                    "room_inspections.update",
                                    "room_operations_audits.update",
                                  ]}
                                  hotelId={inspection.hotelId}
                                  fallback={
                                    <span className="text-xs text-on-surface-muted">View only</span>
                                  }
                                >
                                  <div className="inline-flex justify-end">
                                    <Select
                                      aria-label={`Condition for ${item.itemName}`}
                                      value={item.conditionStatus}
                                      disabled={busyKey === item.id}
                                      wrapperClassName="relative inline-flex w-36 items-center"
                                      className="h-9 w-full text-sm"
                                      onChange={(e) =>
                                        void updateChecklistItems(
                                          inspection,
                                          [{ id: item.id, conditionStatus: e.target.value }],
                                          item.id,
                                        )
                                      }
                                    >
                                      {CONDITION_OPTIONS.map((opt) => (
                                        <option key={opt} value={opt}>
                                          {opt}
                                        </option>
                                      ))}
                                    </Select>
                                  </div>
                                </PermissionGate>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        {groupedInspections.length > 10 ? (
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={groupedInspections.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
            itemLabel="inspections"
          />
        ) : null}
      </section>

      {toast ? (
        <Toast
          message={toast.message}
          variant={toast.variant}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </main>
  );
}

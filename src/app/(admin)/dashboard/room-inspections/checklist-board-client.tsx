"use client";

import { useEffect, useMemo, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { Pagination } from "@/components/ui/pagination";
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

function AlignedFilterSelect({
  ariaLabel,
  value,
  disabled,
  onChange,
  widthClass = "sm:w-56",
  children,
}: {
  ariaLabel: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  widthClass?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative flex w-full items-center sm:w-auto">
      <select
        aria-label={ariaLabel}
        aria-expanded={open}
        value={value}
        disabled={disabled}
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
        className={`h-9 w-full cursor-pointer appearance-none rounded-control border border-border bg-surface-card pr-8 pl-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${widthClass}`}
      >
        {children}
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
      showToast(`${mode} status updated for Room ${inspection.roomNumber}.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Failed to update status.");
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
              placeholder={`Search room or ${mode.toLowerCase()}...`}
              aria-label={`Search ${mode.toLowerCase()} checklists`}
              className="h-10 w-full rounded-control border border-border bg-surface-card pr-3 pl-9 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:w-64"
            />
          </div>

          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <AlignedFilterSelect
              ariaLabel="Filter by Hotel"
              value={selectedHotelId}
              onChange={(val) => {
                setSelectedHotelId(val);
                setPage(1);
              }}
            >
              <option value="all">All Hotels</option>
              {hotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {displayHotelName(hotel.name)}
                </option>
              ))}
            </AlignedFilterSelect>

            {mode === "Asset" ? (
              <>
                <AlignedFilterSelect
                  ariaLabel="Filter by Condition Status"
                  value={statusFilter}
                  widthClass="sm:w-44"
                  onChange={(val) => {
                    setStatusFilter(val);
                    setPage(1);
                  }}
                >
                  <option value="all">All Statuses</option>
                  {CONDITION_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </AlignedFilterSelect>

                <input
                  type="date"
                  aria-label="Filter from date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setPage(1);
                  }}
                  className="h-9 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:w-40"
                />
                <input
                  type="date"
                  aria-label="Filter to date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setPage(1);
                  }}
                  className="h-9 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:w-40"
                />
                {fromDate || toDate ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFromDate("");
                      setToDate("");
                      setPage(1);
                    }}
                    className="h-9 rounded-control border border-border bg-surface-card px-3 text-xs font-medium text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                  >
                    Clear Dates
                  </button>
                ) : null}
              </>
            ) : null}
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
                          <button
                            type="button"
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
                            className="h-8 rounded-control border border-border bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-muted disabled:opacity-60"
                          >
                            Mark All Verified
                          </button>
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
                      <table className="w-full border-collapse text-left">
                        <thead className="border-b border-border bg-surface">
                          <tr>
                            <th scope="col" className="px-6 py-2.5 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                              {mode === "Asset" ? "Asset Name" : "Amenity Name"}
                            </th>
                            {mode === "Asset" ? (
                              <th scope="col" className="px-4 py-2.5 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                                Last Checked
                              </th>
                            ) : (
                              <>
                                <th scope="col" className="px-4 py-2.5 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                                  Expected Qty
                                </th>
                                <th scope="col" className="px-4 py-2.5 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                                  Observed Qty
                                </th>
                              </>
                            )}
                            <th scope="col" className="px-4 py-2.5 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                              Status
                            </th>
                            <th scope="col" className="px-4 py-2.5 text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                              Description
                            </th>
                            <th scope="col" className="px-6 py-2.5 text-right text-[13px] font-medium whitespace-nowrap text-on-surface-muted">
                              Update Condition
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border bg-surface-card">
                          {items.map((item) => (
                            <tr key={item.id} className="transition-colors duration-150 hover:bg-surface">
                              <td className="px-6 py-3 text-sm font-medium whitespace-nowrap text-on-surface">
                                <div className="flex items-center gap-2">
                                  <span>{item.itemName}</span>
                                  <span
                                    className={
                                      item.isMandatory
                                        ? "rounded-full bg-primary-container px-2 py-0.5 text-[11px] font-normal text-primary"
                                        : "rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-normal text-on-surface-muted"
                                    }
                                  >
                                    {item.isMandatory ? "Mandatory" : "Optional"}
                                  </span>
                                </div>
                              </td>
                              {mode === "Asset" ? (
                                <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface-muted">
                                  {formatLastChecked(
                                    inspection.updatedAt,
                                    inspection.inspectedByName,
                                  )}
                                </td>
                              ) : (
                                <>
                                  <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface-muted tabular-nums">
                                    {item.expectedQuantity}
                                  </td>
                                  <td className="px-4 py-3 text-sm whitespace-nowrap text-on-surface tabular-nums">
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
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${conditionBadgeClass(
                                    item.conditionStatus,
                                  )}`}
                                >
                                  {item.conditionStatus}
                                </span>
                              </td>
                              <td className="px-4 py-3">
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
                                      <span className="text-xs text-on-surface-muted">
                                        {item.remarks || "—"}
                                      </span>
                                    }
                                  >
                                    <div className="flex items-center gap-1.5 min-w-[220px]">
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
                                        className="h-9 flex-1 rounded-control border border-border bg-surface-card px-2.5 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none disabled:opacity-60"
                                      />
                                      <button
                                        type="button"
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
                                        className="h-9 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-muted disabled:opacity-60"
                                      >
                                        Save
                                      </button>
                                    </div>
                                  </PermissionGate>
                                ) : (
                                  <span className="text-xs text-on-surface-muted">
                                    {item.remarks || "—"}
                                  </span>
                                )}
                              </td>
                              <td className="px-6 py-3 text-right whitespace-nowrap">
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
                                    <AlignedFilterSelect
                                      ariaLabel={`Condition for ${item.itemName}`}
                                      value={item.conditionStatus}
                                      disabled={busyKey === item.id}
                                      widthClass="w-36"
                                      onChange={(nextStatus) =>
                                        void updateChecklistItems(
                                          inspection,
                                          [{ id: item.id, conditionStatus: nextStatus }],
                                          item.id,
                                        )
                                      }
                                    >
                                      {CONDITION_OPTIONS.map((opt) => (
                                        <option key={opt} value={opt}>
                                          {opt}
                                        </option>
                                      ))}
                                    </AlignedFilterSelect>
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

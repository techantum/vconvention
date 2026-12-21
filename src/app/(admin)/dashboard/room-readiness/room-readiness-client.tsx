"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Toast, type ToastVariant } from "@/components/ui/toast";
import { setRouteState } from "@/lib/navigation/clean-route-state";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import type {
  InspectionHotelOption,
  RoomInspectionRecord,
} from "../room-inspections/room-inspections-client";

const ROOM_STATUS_OPTIONS = [
  { value: "available", label: "Available" },
  { value: "cleaning", label: "Cleaning" },
  { value: "maintenance", label: "Maintenance" },
  { value: "reserved", label: "Reserved" },
  { value: "occupied", label: "Occupied" },
] as const;

const INSPECTION_STATUS_OPTIONS = [
  "Pending",
  "In Progress",
  "Issues Flagged",
  "Passed",
  "Approved",
] as const;

function roomStatusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case "available":
      return "bg-success-container text-on-success-container";
    case "maintenance":
      return "bg-error-container text-on-error-container";
    case "cleaning":
    case "reserved":
      return "bg-warning-container text-on-warning-container";
    default:
      return "bg-info-container text-on-info-container";
  }
}

export function RoomReadinessClient({
  initialInspections,
  initialHotels,
}: {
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
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [exceptionPrompt, setExceptionPrompt] = useState<{
    row: RoomInspectionRecord;
    patch: { overallStatus?: string; roomStatus?: string };
    message: string;
  } | null>(null);
  const [exceptionReason, setExceptionReason] = useState("");
  const [toast, setToast] = useState<{ message: string; variant: ToastVariant } | null>(null);

  const hasActiveFilters = search.trim() !== "" || selectedHotelId !== defaultHotelId;

  function handleResetFilters() {
    setSearch("");
    setSelectedHotelId(defaultHotelId);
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
          setInspections(body.data.inspections);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inspections.filter((row) => {
      if (selectedHotelId !== "all" && row.hotelId !== selectedHotelId) return false;
      if (!q) return true;
      return (
        row.roomNumber.toLowerCase().includes(q) ||
        row.hotelName.toLowerCase().includes(q) ||
        (row.categoryName ?? "").toLowerCase().includes(q) ||
        (row.inspectedByName ?? "").toLowerCase().includes(q)
      );
    });
  }, [inspections, selectedHotelId, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, pageSize, safePage]);

  async function updateReadiness(
    row: RoomInspectionRecord,
    patch: {
      overallStatus?: string;
      roomStatus?: string;
      exceptionApproved?: boolean;
      exceptionReason?: string;
    },
  ) {
    setBusyId(row.id);
    try {
      const response = await fetch(`/api/room-inspections/${encodeURIComponent(row.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        data?: { inspection?: RoomInspectionRecord };
        error?: { code?: string; message?: string };
      };
      if (!response.ok || !body.ok || !body.data?.inspection) {
        if (body.error?.code === "MANDATORY_ITEMS_INCOMPLETE") {
          setExceptionReason(row.exceptionReason ?? "");
          setExceptionPrompt({
            row,
            patch: {
              overallStatus: patch.overallStatus,
              roomStatus: patch.roomStatus,
            },
            message: body.error.message ?? "Mandatory checklist items are incomplete.",
          });
          return;
        }
        throw new Error(body.error?.message ?? "Failed to update room readiness.");
      }

      const updated = body.data.inspection;
      setInspections((current) =>
        current.map((item) =>
          item.id === updated.id
            ? {
                ...item,
                ...updated,
                roomStatus: patch.roomStatus ?? updated.roomStatus ?? item.roomStatus,
              }
            : item,
        ),
      );
      setExceptionPrompt(null);
      setExceptionReason("");
      showToast(`Updated readiness for Room ${row.roomNumber}.`, "success");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Failed to update readiness.", "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
            Room Readiness
          </h1>
          <p className="text-sm leading-5 text-on-surface-muted">
            Review asset &amp; amenity inspection progress and update room readiness status.
          </p>
        </div>
      </div>

      <section
        aria-label="Room Readiness Table"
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
              placeholder="Search room, category, or hotel..."
              aria-label="Search room readiness"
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
              wrapperClassName="relative w-full lg:w-52"
              className="w-full text-sm"
            >
              <option value="all">All Hotels</option>
              {hotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {displayHotelName(hotel.name)}
                </option>
              ))}
            </Select>

            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={!hasActiveFilters}
              onClick={handleResetFilters}
              className="w-full lg:w-auto"
            >
              Reset Filters
            </Button>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                <th scope="col" className="px-4 py-3 text-xs font-medium whitespace-nowrap text-on-surface-muted">
                  Room
                </th>
                <th scope="col" className="px-4 py-3 text-xs font-medium whitespace-nowrap text-on-surface-muted">
                  Hotel &amp; Category
                </th>
                <th scope="col" className="px-4 py-3 text-center text-xs font-medium whitespace-nowrap text-on-surface-muted">
                  Assets Verified
                </th>
                <th scope="col" className="px-4 py-3 text-center text-xs font-medium whitespace-nowrap text-on-surface-muted">
                  Amenities Verified
                </th>
                <th scope="col" className="px-4 py-3 text-xs font-medium whitespace-nowrap text-on-surface-muted">
                  Inspection Status
                </th>
                <th scope="col" className="px-4 py-3 text-xs font-medium whitespace-nowrap text-on-surface-muted">
                  Room Readiness Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-sm text-on-surface-muted">
                    No room inspections scheduled yet.
                  </td>
                </tr>
              ) : (
                paginated.map((row) => {
                  const assetItems = row.items.filter((i) => i.kind === "Asset");
                  const amenityItems = row.items.filter((i) => i.kind !== "Asset");
                  const verifiedAssets = assetItems.filter(
                    (i) => i.conditionStatus === "Verified",
                  ).length;
                  const verifiedAmenities = amenityItems.filter(
                    (i) => i.conditionStatus === "Verified",
                  ).length;
                  const currentRoomStatus = (row.roomStatus ?? "available").toLowerCase();

                  return (
                    <tr key={row.id} className="transition-colors duration-150 hover:bg-surface">
                      <td className="px-4 py-3 text-[13px] font-semibold whitespace-nowrap text-on-surface tabular-nums">
                        <PermissionGate
                          permission={[
                            "room_readiness.update",
                            "room_inspections.update",
                            "room_operations_audits.update",
                          ]}
                          hotelId={row.hotelId}
                          fallback={<span>Room {row.roomNumber}</span>}
                        >
                          <Link
                            href="/dashboard/room-inspections/edit"
                            onClick={() => setRouteState("room-inspections", { id: row.id })}
                            className="hover:text-primary"
                          >
                            Room {row.roomNumber}
                          </Link>
                        </PermissionGate>
                      </td>
                      <td
                        className="max-w-[200px] px-4 py-3 text-[13px]"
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
                      <td className="px-4 py-3 text-center text-[13px] whitespace-nowrap text-on-surface tabular-nums">
                        {verifiedAssets} / {assetItems.length}
                      </td>
                      <td className="px-4 py-3 text-center text-[13px] whitespace-nowrap text-on-surface tabular-nums">
                        {verifiedAmenities} / {amenityItems.length}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Select
                          aria-label={`Inspection status for Room ${row.roomNumber}`}
                          value={row.overallStatus}
                          disabled={busyId === row.id}
                          wrapperClassName="relative inline-flex w-40 items-center"
                          className="h-9 w-full text-sm"
                          onChange={(e) =>
                            void updateReadiness(row, { overallStatus: e.target.value })
                          }
                        >
                          {INSPECTION_STATUS_OPTIONS.map((status) => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-2.5">
                          <span
                            className={`inline-flex w-24 items-center justify-center rounded-full px-2.5 py-1 text-xs font-medium capitalize ${roomStatusBadgeClass(
                              currentRoomStatus,
                            )}`}
                          >
                            {currentRoomStatus}
                          </span>
                          <Select
                            aria-label={`Room readiness status for Room ${row.roomNumber}`}
                            value={currentRoomStatus}
                            disabled={busyId === row.id}
                            wrapperClassName="relative inline-flex w-36 items-center"
                            className="h-9 w-full text-sm"
                            onChange={(e) =>
                              void updateReadiness(row, { roomStatus: e.target.value })
                            }
                          >
                            {ROOM_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > 10 ? (
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={filtered.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
            itemLabel="rooms"
          />
        ) : null}
      </section>

      {exceptionPrompt ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="readiness-exception-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4"
        >
          <div className="w-full max-w-md rounded-card border border-border bg-surface-card p-6 shadow-xl">
            <h2 id="readiness-exception-title" className="text-lg font-semibold text-on-surface">
              Authorised Exception Required
            </h2>
            <p className="mt-1 text-sm text-error">{exceptionPrompt.message}</p>
            <div className="mt-4 flex flex-col gap-1.5">
              <label htmlFor="readiness-exception-reason" className="text-xs font-medium text-on-surface">
                Exception Reason <span className="text-error">*</span>
              </label>
              <textarea
                id="readiness-exception-reason"
                rows={3}
                maxLength={300}
                value={exceptionReason}
                onChange={(e) => setExceptionReason(e.target.value)}
                placeholder="Enter authorised exception reason..."
                className="rounded-control border border-border bg-surface-card p-2.5 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setExceptionPrompt(null);
                  setExceptionReason("");
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!exceptionReason.trim() || busyId === exceptionPrompt.row.id}
                onClick={() =>
                  void updateReadiness(exceptionPrompt.row, {
                    ...exceptionPrompt.patch,
                    exceptionApproved: true,
                    exceptionReason: exceptionReason.trim(),
                  })
                }
              >
                Proceed with Exception
              </Button>
            </div>
          </div>
        </div>
      ) : null}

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

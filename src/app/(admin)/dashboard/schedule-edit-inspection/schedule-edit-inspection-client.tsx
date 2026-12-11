"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getRouteState } from "@/lib/navigation/clean-route-state";
import type {
  InspectionChecklistItem,
  InspectionHotelOption,
  RoomInspectionRecord,
} from "../room-inspections/room-inspections-client";

export type InspectionRoomOption = {
  id: string;
  hotelId: string;
  roomNumber: string;
  floor: string;
  categoryName: string;
};

export type InspectionServiceAssignment = {
  id: string;
  hotelId: string;
  managerName: string;
  role: string;
  floor: string;
};

export type InspectionCatalogItem = {
  id: string;
  hotelId: string | null;
  name: string;
  kind: string;
  itemTypeLabel: string;
  roomCategories: string[];
  expectedQuantity?: number;
  isMandatory?: boolean;
  isActive: boolean;
};

const DEFAULT_INSPECTION_TYPES = [
  "Check-in Readiness",
  "Checkout Audit",
  "Routine Inspection",
  "Maintenance Clearance",
] as const;

const OVERALL_STATUSES = [
  "Pending",
  "In Progress",
  "Passed",
  "Issues Flagged",
  "Approved",
] as const;

const CONDITION_STATUSES = [
  "Pending",
  "Verified",
  "Damaged",
  "Missing",
  "Not Applicable",
] as const;

type EditableChecklistItem = {
  id?: string;
  itemId: string;
  kind: string;
  itemName: string;
  expectedQuantity: number;
  observedQuantity: number;
  isMandatory: boolean;
  conditionStatus: (typeof CONDITION_STATUSES)[number];
  remarks: string;
};

function FormSelect({
  id,
  value,
  disabled,
  onChange,
  children,
}: {
  id?: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative flex w-full items-center">
      <select
        id={id}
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
        className="h-10 w-full cursor-pointer appearance-none rounded-control border border-border bg-surface-card pr-8 pl-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-on-surface-muted"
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

function matchesRoomFloor(assignmentFloor: string, roomFloor: string): boolean {
  const a = assignmentFloor.split("•")[0].trim().toLowerCase();
  const r = roomFloor.trim().toLowerCase();
  if (!a || !r) return false;
  return a === r || assignmentFloor.toLowerCase().startsWith(r) || r.startsWith(a);
}

function resolveAutoManagerName(
  assignments: InspectionServiceAssignment[],
  hotelId: string,
  roomFloor: string | undefined,
  fallbackName: string,
): string {
  const hotelAssignments = assignments.filter((a) => a.hotelId === hotelId);
  if (hotelAssignments.length === 0) return fallbackName;
  if (roomFloor) {
    const floorMatch = hotelAssignments.find((a) => matchesRoomFloor(a.floor, roomFloor));
    if (floorMatch) return floorMatch.managerName;
  }
  return hotelAssignments[0].managerName;
}

export function ScheduleEditInspectionClient({
  initialHotels,
  initialRooms,
  initialCatalog,
  initialServiceAssignments = [],
  initialInspectionTypes = [],
  defaultActorName,
}: {
  initialHotels: InspectionHotelOption[];
  initialRooms: InspectionRoomOption[];
  initialCatalog: InspectionCatalogItem[];
  initialServiceAssignments?: InspectionServiceAssignment[];
  initialInspectionTypes?: string[];
  defaultActorName: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const saved = getRouteState<{ id?: string; hotelId?: string }>("room-inspections");
  const inspectionId = searchParams.get("id") ?? saved.id ?? null;
  const queryHotelId = searchParams.get("hotelId") ?? saved.hotelId ?? null;
  const isEditing = Boolean(inspectionId);

  const [hotels] = useState<InspectionHotelOption[]>(initialHotels);
  const [rooms] = useState<InspectionRoomOption[]>(initialRooms);
  const [catalog] = useState<InspectionCatalogItem[]>(initialCatalog);

  const defaultHotelId =
    (queryHotelId && initialHotels.some((h) => h.id === queryHotelId) ? queryHotelId : null) ??
    initialHotels[0]?.id ??
    "";

  const [hotelId, setHotelId] = useState(defaultHotelId);
  const hotelRooms = useMemo(
    () => rooms.filter((r) => r.hotelId === hotelId),
    [rooms, hotelId],
  );
  const initialRoom = initialRooms.find((r) => r.hotelId === defaultHotelId);
  const [roomId, setRoomId] = useState(initialRoom?.id ?? "");
  const [inspectionTypeOptions, setInspectionTypeOptions] = useState<string[]>(() =>
    initialInspectionTypes.length > 0
      ? initialInspectionTypes
      : [...DEFAULT_INSPECTION_TYPES],
  );
  const [inspectionType, setInspectionType] = useState<string>(
    initialInspectionTypes[0] ?? DEFAULT_INSPECTION_TYPES[0],
  );
  const [inspectedByName, setInspectedByName] = useState(() =>
    resolveAutoManagerName(
      initialServiceAssignments,
      defaultHotelId,
      initialRoom?.floor,
      defaultActorName,
    ),
  );
  const [overallStatus, setOverallStatus] = useState<string>("Pending");
  const [exceptionApproved, setExceptionApproved] = useState(false);
  const [exceptionReason, setExceptionReason] = useState("");
  const [remarks, setRemarks] = useState("");
  const [checklistItems, setChecklistItems] = useState<EditableChecklistItem[]>([]);
  const [loadingExisting, setLoadingExisting] = useState(Boolean(inspectionId));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/dropdown-settings?key=inspection_type&activeOnly=true", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((body: { ok?: boolean; data?: { options?: Array<{ label?: string }> } }) => {
        if (!active || !body.ok || !Array.isArray(body.data?.options)) return;
        const labels = body.data.options
          .map((o) => (typeof o.label === "string" ? o.label.trim() : ""))
          .filter(Boolean);
        if (labels.length > 0) {
          setInspectionTypeOptions(labels);
          if (!inspectionId) {
            setInspectionType((current) =>
              labels.includes(current) ? current : labels[0],
            );
          }
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [inspectionId]);

  useEffect(() => {
    if (!inspectionId) return;
    let active = true;
    fetch(`/api/room-inspections/${encodeURIComponent(inspectionId)}`, {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((body: { ok?: boolean; data?: { inspection?: RoomInspectionRecord }; error?: { message?: string } }) => {
        if (!active) return;
        if (!body.ok || !body.data?.inspection) {
          setError(body.error?.message ?? "Inspection not found.");
          return;
        }
        const insp = body.data.inspection;
        setHotelId(insp.hotelId);
        setRoomId(insp.roomId);
        setInspectionType(insp.inspectionType);
        setInspectedByName(insp.inspectedByName ?? defaultActorName);
        setOverallStatus(insp.overallStatus);
        setExceptionApproved(Boolean(insp.exceptionApproved));
        setExceptionReason(insp.exceptionReason ?? "");
        setRemarks(insp.remarks ?? "");
        setChecklistItems(
          insp.items.map((item: InspectionChecklistItem) => ({
            id: item.id,
            itemId: item.itemId,
            kind: item.kind,
            itemName: item.itemName,
            expectedQuantity: item.expectedQuantity,
            observedQuantity: item.observedQuantity,
            isMandatory: item.isMandatory,
            conditionStatus: (CONDITION_STATUSES.includes(
              item.conditionStatus as (typeof CONDITION_STATUSES)[number],
            )
              ? item.conditionStatus
              : "Pending") as (typeof CONDITION_STATUSES)[number],
            remarks: item.remarks ?? "",
          })),
        );
      })
      .catch(() => {
        if (active) setError("Failed to load inspection.");
      })
      .finally(() => {
        if (active) setLoadingExisting(false);
      });

    return () => {
      active = false;
    };
  }, [inspectionId, defaultActorName]);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === roomId) ?? null,
    [rooms, roomId],
  );

  const hotelManagerOptions = useMemo(() => {
    const names = new Set<string>();
    for (const assignment of initialServiceAssignments) {
      if (assignment.hotelId === hotelId && assignment.managerName.trim()) {
        names.add(assignment.managerName.trim());
      }
    }
    if (inspectedByName.trim()) {
      names.add(inspectedByName.trim());
    }
    if (names.size === 0 && defaultActorName.trim()) {
      names.add(defaultActorName.trim());
    }
    return Array.from(names);
  }, [initialServiceAssignments, hotelId, inspectedByName, defaultActorName]);

  const createPreviewChecklist = useMemo<EditableChecklistItem[]>(() => {
    if (isEditing || !selectedRoom) return [];
    const categoryKey = selectedRoom.categoryName.trim().toLowerCase();
    return catalog
      .filter(
        (item) =>
          item.isActive &&
          (!item.hotelId || item.hotelId === selectedRoom.hotelId) &&
          item.roomCategories.some((c) => c.trim().toLowerCase() === categoryKey),
      )
      .map((item) => ({
        itemId: item.id,
        kind: item.kind,
        itemName: item.name,
        expectedQuantity: item.expectedQuantity ?? 1,
        observedQuantity: item.expectedQuantity ?? 1,
        isMandatory: item.isMandatory ?? true,
        conditionStatus: "Pending" as const,
        remarks: "",
      }));
  }, [isEditing, selectedRoom, catalog]);

  const displayedChecklist = isEditing ? checklistItems : createPreviewChecklist;

  function updateChecklistItem(
    idx: number,
    patch: Partial<EditableChecklistItem>,
  ) {
    setChecklistItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!hotelId) {
      setError("Select a hotel.");
      return;
    }
    if (!roomId) {
      setError("Select a room.");
      return;
    }

    setSubmitting(true);
    try {
      const url = inspectionId
        ? `/api/room-inspections/${encodeURIComponent(inspectionId)}`
        : "/api/room-inspections";
      const method = inspectionId ? "PATCH" : "POST";

      const payload = inspectionId
        ? {
            inspectionType,
            inspectedByName: inspectedByName.trim() || null,
            overallStatus,
            exceptionApproved,
            exceptionReason: exceptionApproved ? exceptionReason.trim() || null : null,
            remarks: remarks.trim() || null,
            items: checklistItems
              .filter((item) => Boolean(item.id))
              .map((item) => ({
                id: item.id!,
                observedQuantity: item.observedQuantity,
                conditionStatus: item.conditionStatus,
                remarks: item.remarks.trim() || null,
              })),
          }
        : {
            hotelId,
            roomId,
            inspectionType,
            inspectedByName: inspectedByName.trim() || null,
            overallStatus,
            exceptionApproved,
            exceptionReason: exceptionApproved ? exceptionReason.trim() || null : null,
            remarks: remarks.trim() || null,
          };

      const response = await fetch(url, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        error?: { message?: string };
      };
      if (!response.ok || !body.ok) {
        throw new Error(body.error?.message ?? "Failed to save inspection.");
      }

      router.push("/dashboard/room-inspections");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save inspection.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
      <div className="sticky top-16 z-10 -mx-4 -mt-4 flex flex-col gap-3 border-b border-border bg-surface px-4 py-4 sm:-mx-6 sm:-mt-6 sm:px-6">
        <Link
          href="/dashboard/room-inspections"
          className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-on-surface-muted hover:text-primary"
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          <span>Back to Room Inspections</span>
        </Link>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
              {isEditing ? "Edit / Verify Inspection" : "Schedule Room Inspection"}
            </h1>
            <p className="text-sm leading-5 text-on-surface-muted">
              {isEditing
                ? "Verify room assets and amenities and update inspection status."
                : "Schedule a room inspection; category-assigned assets and amenities load automatically."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/room-inspections"
              className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-4 text-[13px] font-medium text-on-surface hover:bg-surface-muted"
            >
              Cancel
            </Link>
            <button
              type="submit"
              form="inspection-form"
              disabled={submitting || loadingExisting}
              className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-4 text-[13px] font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
            >
              {submitting
                ? "Saving..."
                : isEditing
                  ? "Update Inspection"
                  : "Schedule Inspection"}
            </button>
          </div>
        </div>
      </div>

      <form
        id="inspection-form"
        onSubmit={onSubmit}
        className="flex flex-col gap-6 rounded-card border border-border bg-surface-card p-6"
      >
        <section className="flex flex-col gap-4">
          <div className="border-b border-border pb-3">
            <h2 className="text-[18px] leading-6 font-semibold tracking-[-0.2px] text-on-surface">
              Inspection Details
            </h2>
            <p className="mt-0.5 text-xs text-on-surface-muted">
              Select the hotel, room, inspection type, and assigned service manager.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="insp-hotel" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Hotel / Organisation <span className="text-error">*</span>
              </label>
              <FormSelect
                id="insp-hotel"
                value={hotelId}
                disabled={isEditing}
                onChange={(nextHotelId) => {
                  setHotelId(nextHotelId);
                  const firstRoom = rooms.find((r) => r.hotelId === nextHotelId);
                  setRoomId(firstRoom?.id ?? "");
                  if (!isEditing) {
                    setInspectedByName(
                      resolveAutoManagerName(
                        initialServiceAssignments,
                        nextHotelId,
                        firstRoom?.floor,
                        defaultActorName,
                      ),
                    );
                  }
                }}
              >
                <option value="">Select hotel</option>
                {hotels.map((hotel) => (
                  <option key={hotel.id} value={hotel.id}>
                    {hotel.name} ({hotel.code})
                  </option>
                ))}
              </FormSelect>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="insp-room" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Room <span className="text-error">*</span>
              </label>
              <FormSelect
                id="insp-room"
                value={roomId}
                disabled={isEditing}
                onChange={(nextRoomId) => {
                  setRoomId(nextRoomId);
                  if (!isEditing) {
                    const nextRoom = rooms.find((r) => r.id === nextRoomId);
                    setInspectedByName(
                      resolveAutoManagerName(
                        initialServiceAssignments,
                        hotelId,
                        nextRoom?.floor,
                        defaultActorName,
                      ),
                    );
                  }
                }}
              >
                <option value="">
                  {hotelRooms.length === 0 ? "No rooms in this hotel" : "Select room"}
                </option>
                {hotelRooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    Room {room.roomNumber} ({room.categoryName})
                  </option>
                ))}
              </FormSelect>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="insp-type" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Inspection Type <span className="text-error">*</span>
              </label>
              <FormSelect
                id="insp-type"
                value={inspectionType}
                onChange={setInspectionType}
              >
                {(inspectionType && !inspectionTypeOptions.includes(inspectionType)
                  ? [inspectionType, ...inspectionTypeOptions]
                  : inspectionTypeOptions
                ).map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </FormSelect>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="insp-manager" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Service Manager
              </label>
              <FormSelect
                id="insp-manager"
                value={inspectedByName}
                onChange={setInspectedByName}
              >
                {hotelManagerOptions.map((manager) => (
                  <option key={manager} value={manager}>
                    {manager}
                  </option>
                ))}
              </FormSelect>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="insp-status" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Overall Status
              </label>
              <FormSelect
                id="insp-status"
                value={overallStatus}
                onChange={setOverallStatus}
              >
                {OVERALL_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </FormSelect>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="insp-remarks" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Remarks
              </label>
              <input
                id="insp-remarks"
                type="text"
                maxLength={500}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional inspection notes"
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>

            {isEditing &&
            (overallStatus === "Approved" || overallStatus === "Passed") &&
            checklistItems.some(
              (item) =>
                item.isMandatory &&
                item.conditionStatus !== "Verified" &&
                item.conditionStatus !== "Not Applicable",
            ) ? (
              <div className="flex flex-col gap-2 rounded-control border border-warning/40 bg-warning-container/40 p-3 md:col-span-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-on-surface">
                  <input
                    type="checkbox"
                    checked={exceptionApproved}
                    onChange={(e) => setExceptionApproved(e.target.checked)}
                    className="h-4 w-4 rounded border-border text-primary"
                  />
                  <span>Grant Authorised Exception (mandatory items are incomplete)</span>
                </label>
                {exceptionApproved ? (
                  <>
                    <label
                      htmlFor="inspection-exception-reason"
                      className="text-sm font-medium text-on-surface"
                    >
                      Exception Reason <span className="text-error">*</span>
                    </label>
                    <input
                      id="inspection-exception-reason"
                      type="text"
                      maxLength={300}
                      required
                      value={exceptionReason}
                      onChange={(e) => setExceptionReason(e.target.value)}
                      placeholder="Enter authorised exception reason"
                      className="h-9 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
                    />
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <div className="border-b border-border pb-3">
            <h2 className="text-[18px] leading-6 font-semibold tracking-[-0.2px] text-on-surface">
              Category Assets &amp; Amenities Checklist ({displayedChecklist.length})
            </h2>
            <p className="mt-0.5 text-xs text-on-surface-muted">
              Automatically populated from active assets and amenities assigned to{" "}
              {selectedRoom ? `${selectedRoom.categoryName}` : "the selected room's category"}.
            </p>
          </div>

          {displayedChecklist.length === 0 ? (
            <p className="text-sm text-on-surface-muted">
              No active assets or amenities are assigned to this room&apos;s category yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-control border border-border">
              <table className="w-full border-collapse text-left">
                <thead className="border-b border-border bg-surface">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-[13px] font-medium text-on-surface-muted">
                      Item Name
                    </th>
                    <th scope="col" className="px-4 py-3 text-[13px] font-medium text-on-surface-muted">
                      Kind
                    </th>
                    <th scope="col" className="px-4 py-3 text-[13px] font-medium text-on-surface-muted">
                      Qty
                    </th>
                    <th scope="col" className="px-4 py-3 text-[13px] font-medium text-on-surface-muted">
                      Condition
                    </th>
                    {isEditing ? (
                      <th scope="col" className="px-4 py-3 text-[13px] font-medium text-on-surface-muted">
                        Notes
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {displayedChecklist.map((item, idx) => (
                    <tr key={item.id ?? `${item.itemId}-${idx}`}>
                      <td className="px-4 py-3 text-sm font-medium text-on-surface">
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
                      <td className="px-4 py-3 text-xs text-on-surface-muted">
                        <span className="rounded-full bg-surface-muted px-2.5 py-1 text-on-surface">
                          {item.kind}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-on-surface tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            aria-label={`Observed quantity for ${item.itemName}`}
                            value={item.observedQuantity}
                            onChange={(e) =>
                              updateChecklistItem(idx, {
                                observedQuantity: Math.max(
                                  0,
                                  Number.parseInt(e.target.value || "0", 10),
                                ),
                              })
                            }
                            className="h-9 w-20 rounded-control border border-border bg-surface-card px-2.5 text-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
                          />
                        ) : (
                          item.expectedQuantity
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {isEditing ? (
                          <FormSelect
                            value={item.conditionStatus}
                            onChange={(val) =>
                              updateChecklistItem(idx, {
                                conditionStatus: val as (typeof CONDITION_STATUSES)[number],
                                ...(val === "Verified" ? { remarks: "" } : {}),
                              })
                            }
                          >
                            {CONDITION_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </FormSelect>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-warning-container px-2.5 py-1 text-xs text-on-warning-container">
                            {item.conditionStatus}
                          </span>
                        )}
                      </td>
                      {isEditing ? (
                        <td className="px-4 py-3 text-sm">
                          {item.conditionStatus === "Verified" ? (
                            <span className="text-xs text-on-surface-muted">—</span>
                          ) : (
                            <input
                              type="text"
                              maxLength={300}
                              value={item.remarks}
                              onChange={(e) =>
                                updateChecklistItem(idx, { remarks: e.target.value })
                              }
                              placeholder="Optional remarks"
                              className="h-9 w-full min-w-[160px] rounded-control border border-border bg-surface-card px-2.5 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
                            />
                          )}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {error ? (
          <p role="alert" className="rounded-control bg-error-container px-3 py-2 text-xs text-on-error-container">
            {error}
          </p>
        ) : null}
      </form>
    </main>
  );
}

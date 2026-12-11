"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { getErrorMessage, readApiData } from "../user-management-api";

type ServiceManagerActivitySummary = {
  totalInspections: number;
  pendingInspections: number;
  completedInspections: number;
  flaggedIssues: number;
  exceptionsApproved: number;
  completionRate: number;
  roomsReady: number;
  roomsCleaning: number;
  roomsMaintenance: number;
  miscChargesCount: number;
  miscChargesTotal: number;
  lastActivityAt: string | null;
  recentInspections: Array<{
    id: string;
    roomNumber: string;
    inspectionType: string;
    overallStatus: string;
    updatedAt: string;
  }>;
};

type ServiceAssignment = {
  id: string;
  hotelId: string;
  hotelName: string;
  managerName: string;
  role: string;
  floor: string;
  floorRoomCount?: number;
  shift: "morning" | "evening" | "night";
  activeInspections: number | null;
  activitySummary?: ServiceManagerActivitySummary;
  onDuty: boolean;
};

function formatActivityTimestamp(iso: string | null | undefined): string {
  if (!iso) return "No recent activity";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "No recent activity";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(dt);
}

function inspectionStatusBadgeClass(status: string): string {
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

function formatCleanFloor(floor: string): string {
  const trimmed = floor.trim();
  if (trimmed.toLowerCase() === "all floors") return "All Floors";
  const parts = trimmed
    .split(",")
    .map((part) => part.split(/[•·]/)[0]?.replace(/\(\d+\s*rooms?\)/i, "").trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : trimmed;
}

type ServiceManagerAssignmentsClientProps = {
  companyName: string;
  logoUrl: string | null;
  userName?: string | null;
};

const DEFAULT_SHIFT_OPTIONS: Array<{ value: ServiceAssignment["shift"]; label: string }> = [
  { value: "morning", label: "Morning Shift (07:00 – 15:00)" },
  { value: "evening", label: "Evening Shift (15:00 – 23:00)" },
  { value: "night", label: "Night Shift (23:00 – 07:00)" },
];

function isValidShiftValue(val: string): val is ServiceAssignment["shift"] {
  return val === "morning" || val === "evening" || val === "night";
}

function parseShiftDisplay(label: string, fallbackName: string, fallbackHours: string) {
  const match = label.match(/^(.+?)\s*\((.+)\)$/);
  if (match) {
    return { name: match[1].trim(), hours: match[2].trim() };
  }
  return { name: label.trim() || fallbackName, hours: fallbackHours };
}

const SHIFT_META: Record<
  ServiceAssignment["shift"],
  { name: string; hours: string }
> = {
  morning: { name: "Morning", hours: "07:00 – 15:00" },
  evening: { name: "Evening", hours: "15:00 – 23:00" },
  night: { name: "Night", hours: "23:00 – 07:00" },
};

function getInitials(name: string | null | undefined): string {
  const initials = name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return initials || "SA";
}

export function ServiceManagerAssignmentsClient({
  companyName,
  logoUrl,
  userName,
}: ServiceManagerAssignmentsClientProps) {
  const router = useRouter();
  const [assignments, setAssignments] = useState<ServiceAssignment[]>([]);
  const [organizations, setOrganizations] = useState<Array<{ id: string; name: string }>>([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(true);
  const [assignmentsError, setAssignmentsError] = useState("");
  const [search, setSearch] = useState("");
  const [shiftFilter, setShiftFilter] = useState<"all" | ServiceAssignment["shift"]>("all");
  const [shiftOptions, setShiftOptions] = useState<
    Array<{ value: ServiceAssignment["shift"]; label: string }>
  >(DEFAULT_SHIFT_OPTIONS);
  const [statusFilter, setStatusFilter] = useState<"all" | "on" | "off">("all");
  const [hotelFilter, setHotelFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [pendingDutyIds, setPendingDutyIds] = useState<Set<string>>(() => new Set());
  const [activityModalAssignment, setActivityModalAssignment] =
    useState<ServiceAssignment | null>(null);
  const [toast, setToast] = useState<{ message: string; variant: "success" | "error" } | null>(
    null,
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const pageHeaderRef = useRef<HTMLDivElement>(null);
  const [toolbarStickyTop, setToolbarStickyTop] = useState(153);

  useEffect(() => {
    const el = pageHeaderRef.current;
    if (!el) return;
    const syncTop = () => setToolbarStickyTop(64 + el.offsetHeight);
    syncTop();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(syncTop);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function showToast(message: string, variant: "success" | "error" = "success") {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, variant });
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node | null;
      if (notifRef.current && target && !notifRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && target && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener("click", handleOutsideClick);
    return () => document.removeEventListener("click", handleOutsideClick);
  }, []);

  const shiftMetaMap = useMemo(() => {
    const map: Record<ServiceAssignment["shift"], { name: string; hours: string }> = {
      ...SHIFT_META,
    };
    for (const opt of shiftOptions) {
      const fb = SHIFT_META[opt.value];
      map[opt.value] = parseShiftDisplay(opt.label, fb.name, fb.hours);
    }
    return map;
  }, [shiftOptions]);

  const hasActiveFilter =
    search.trim() !== "" ||
    shiftFilter !== "all" ||
    statusFilter !== "all" ||
    hotelFilter !== "all";

  const hotelOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const org of organizations) {
      if (org.id && org.name) {
        map.set(org.id, org.name);
      }
    }
    for (const item of assignments) {
      if (item.hotelId && item.hotelName && !map.has(item.hotelId)) {
        map.set(item.hotelId, item.hotelName);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [organizations, assignments]);

  const selectedOrganisation = useMemo(
    () => (hotelFilter === "all" ? null : hotelOptions.find((h) => h.id === hotelFilter) ?? null),
    [hotelFilter, hotelOptions],
  );

  const selectedOrgHasManagers = useMemo(() => {
    if (!selectedOrganisation) return assignments.length > 0;
    return assignments.some((a) => a.hotelId === selectedOrganisation.id);
  }, [assignments, selectedOrganisation]);

  const visibleAssignments = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return assignments.filter((assignment) => {
      const matchesQuery =
        !query ||
        assignment.managerName.toLocaleLowerCase().includes(query) ||
        assignment.role.toLocaleLowerCase().includes(query) ||
        assignment.hotelName.toLocaleLowerCase().includes(query) ||
        assignment.floor.toLocaleLowerCase().includes(query);
      const matchesShift = shiftFilter === "all" || assignment.shift === shiftFilter;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "on" ? assignment.onDuty : !assignment.onDuty);
      const matchesHotel = hotelFilter === "all" || assignment.hotelId === hotelFilter;
      return matchesQuery && matchesShift && matchesStatus && matchesHotel;
    });
  }, [assignments, search, shiftFilter, statusFilter, hotelFilter]);

  const totalPages = Math.max(1, Math.ceil(visibleAssignments.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedAssignments = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return visibleAssignments.slice(start, start + pageSize);
  }, [visibleAssignments, pageSize, safePage]);

  useEffect(() => {
    let active = true;

    async function loadAssignments() {
      setAssignmentsLoading(true);
      setAssignmentsError("");
      try {
        const response = await fetch("/api/service-assignments", {
          credentials: "same-origin",
        });
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await readApiData<{ assignments: ServiceAssignment[] }>(
          response,
          "Unable to load service assignments.",
        );
        if (!Array.isArray(data.assignments)) {
          throw new Error("Service assignments could not be loaded.");
        }
        if (active) setAssignments(data.assignments);
      } catch (error) {
        if (active) {
          setAssignmentsError(getErrorMessage(error, "Unable to load service assignments."));
        }
      } finally {
        if (active) setAssignmentsLoading(false);
      }
    }

    async function loadOrganizations() {
      try {
        const response = await fetch("/api/hotels?status=active", {
          credentials: "same-origin",
        });
        if (!response.ok) return;
        const data = await readApiData<{ hotels?: Array<{ id: string; name: string }> }>(
          response,
          "Unable to load organisations.",
        );
        if (active && Array.isArray(data.hotels)) {
          const validOrgs = data.hotels
            .filter((h) => typeof h.id === "string" && typeof h.name === "string")
            .map((h) => ({ id: h.id, name: h.name }));
          setOrganizations(validOrgs);
          if (validOrgs.length > 0) {
            const defaultId = pickDefaultVConventionHotelId(validOrgs);
            if (defaultId) {
              setHotelFilter((prev) => (prev === "all" ? defaultId : prev));
            }
          }
        }
      } catch {
        // Keep organisations derived from assignments if hotels fetch fails
      }
    }

    async function loadShiftOptions() {
      try {
        const response = await fetch("/api/dropdown-settings?key=shift_window&activeOnly=true", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = await readApiData<{ options?: Array<{ label?: string; value?: string }> }>(
          response,
          "Unable to load shift options.",
        );
        if (active && Array.isArray(data.options)) {
          const valid = data.options
            .filter(
              (opt): opt is { label: string; value: ServiceAssignment["shift"] } =>
                typeof opt.label === "string" &&
                opt.label.trim().length > 0 &&
                typeof opt.value === "string" &&
                isValidShiftValue(opt.value),
            )
            .map((opt) => ({ value: opt.value, label: opt.label.trim() }));
          if (valid.length > 0) {
            setShiftOptions(valid);
          }
        }
      } catch {
        // Keep default shift options
      }
    }

    void loadAssignments();
    void loadOrganizations();
    void loadShiftOptions();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    try {
      const response = await fetch("/api/auth/sign-out", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) {
        throw new Error("Could not sign out. Please try again.");
      }
      router.replace("/login");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not sign out.", "error");
    }
  }

  async function toggleDuty(assignment: ServiceAssignment) {
    if (pendingDutyIds.has(assignment.id)) return;
    const onDuty = !assignment.onDuty;
    setPendingDutyIds((current) => new Set(current).add(assignment.id));
    try {
      const response = await fetch(
        `/api/service-assignments/${encodeURIComponent(assignment.id)}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ onDuty }),
        },
      );
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const data = await readApiData<{ assignment: ServiceAssignment }>(
        response,
        "Unable to update duty status.",
      );
      setAssignments((current) =>
        current.map((item) => (item.id === assignment.id ? data.assignment : item)),
      );
      showToast(
        `${assignment.managerName} marked as ${onDuty ? "On Duty" : "Off Duty"}.`,
        "success",
      );
    } catch (error) {
      showToast(getErrorMessage(error, "Unable to update duty status."), "error");
    } finally {
      setPendingDutyIds((current) => {
        const next = new Set(current);
        next.delete(assignment.id);
        return next;
      });
    }
  }

  return (
    <>
        <main className="flex-1 p-gutter-md sm:p-gutter-xl flex flex-col gap-gutter-lg sm:gap-gutter-xl">
          <div
            ref={pageHeaderRef}
            className="sm:sticky sm:top-16 z-10 -mx-gutter-md sm:-mx-gutter-xl -mt-gutter-md sm:-mt-gutter-xl border-b border-border bg-surface/95 backdrop-blur-sm px-gutter-md sm:px-gutter-xl py-3.5 sm:py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md lg:gap-gutter-lg"
          >
            <div className="flex flex-col gap-gutter-xs min-w-0">
              <h1 className="font-title text-page-title text-on-surface">
                Service Manager Assignments
              </h1>
              <p className="text-body-md text-on-surface-muted">
                {selectedOrganisation
                  ? `Assign service managers and housekeeping supervisors across ${selectedOrganisation.name} floors and room categories.`
                  : "Assign service managers and housekeeping supervisors across all organisations, floors, and room categories."}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-end self-end lg:self-auto gap-gutter-sm sm:gap-gutter-md w-full sm:w-auto shrink-0">
              <PermissionGate permission="service_manager_assignments.create">
                <Button
                  variant="primary"
                  href="/dashboard/add-service-assignment"
                  className="w-full sm:w-auto"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="w-4 h-4"
                    aria-hidden="true"
                  >
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM19 8v6M22 11h-6" />
                  </svg>
                  <span className="font-label text-label-md">Assign Manager</span>
                </Button>
              </PermissionGate>
            </div>
          </div>

          {assignmentsError ? (
            <div
              role="alert"
              className="rounded-control border border-red-200 border-l-4 border-l-red-600 bg-red-50 px-gutter-lg py-gutter-md text-body-md text-red-900"
            >
              {assignmentsError}
            </div>
          ) : null}

          <section
            aria-label="Service Manager Roster"
            className="bg-surface-card border border-border rounded-card shadow-xs overflow-x-clip"
          >
            <div
              style={{ top: toolbarStickyTop }}
              className="md:sticky z-[9] rounded-t-card bg-surface-card/95 backdrop-blur-sm px-gutter-md py-gutter-md sm:px-gutter-xl sm:py-gutter-lg border-b border-border flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-sm md:gap-gutter-md"
            >
              <div className="relative w-full md:w-72">
                <svg
                  className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.currentTarget.value);
                    setPage(1);
                  }}
                  placeholder="Search manager, role, or floor..."
                  aria-label="Search service managers"
                  className="h-10 pl-9 pr-gutter-md w-full rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-colors"
                />
              </div>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-gutter-sm w-full md:w-auto">
                {hotelOptions.length > 0 ? (
                  <Select
                    aria-label="Filter by organisation"
                    value={hotelFilter}
                    onChange={(event) => {
                      setHotelFilter(event.target.value);
                      setPage(1);
                    }}
                    wrapperClassName="relative flex w-full items-center sm:w-auto"
                    className="w-full sm:w-auto sm:max-w-[260px] truncate"
                  >
                    <option value="all">All Organisations</option>
                    {hotelOptions.map((hotel) => (
                      <option key={hotel.id} value={hotel.id}>
                        {displayHotelName(hotel.name)}
                      </option>
                    ))}
                  </Select>
                ) : null}
                <Select
                  aria-label="Filter by shift"
                  value={shiftFilter}
                  onChange={(event) => {
                    setShiftFilter(event.target.value as "all" | ServiceAssignment["shift"]);
                    setPage(1);
                  }}
                  wrapperClassName="relative flex w-full items-center sm:w-auto"
                  className="w-full sm:w-auto"
                >
                  <option value="all">All Shifts</option>
                  {shiftOptions.map((filter) => (
                    <option key={filter.value} value={filter.value}>
                      {filter.label}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Filter by duty status"
                  value={statusFilter}
                  onChange={(event) => {
                    setStatusFilter(event.target.value as "all" | "on" | "off");
                    setPage(1);
                  }}
                  wrapperClassName="relative flex w-full items-center sm:w-auto"
                  className="w-full sm:w-auto"
                >
                  <option value="all">All Statuses</option>
                  <option value="on">On Duty</option>
                  <option value="off">Off Duty</option>
                </Select>
                {hasActiveFilter ? (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      setSearch("");
                      setShiftFilter("all");
                      setStatusFilter("all");
                      setHotelFilter("all");
                      setPage(1);
                    }}
                  >
                    Reset
                  </Button>
                ) : null}
              </div>
            </div>

            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-border/80">
              {assignmentsLoading ? (
                <div className="px-gutter-md py-10 text-center text-body-md text-on-surface-muted">
                  Loading service assignments...
                </div>
              ) : !assignmentsError && visibleAssignments.length === 0 ? (
                <div className="px-gutter-md py-10 text-center text-body-md text-on-surface-muted">
                  {selectedOrganisation && !selectedOrgHasManagers
                    ? `No service managers are assigned to ${selectedOrganisation.name} yet.`
                    : assignments.length === 0
                      ? "No service assignments yet."
                      : "No service managers match the selected filters."}
                </div>
              ) : (
                paginatedAssignments.map((assignment) => {
                  const shiftInfo = shiftMetaMap[assignment.shift];
                  return (
                    <div key={assignment.id} className="p-gutter-md flex flex-col gap-gutter-md">
                      <div className="flex items-start justify-between gap-gutter-sm">
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-primary-container text-primary ring-1 ring-primary/15 font-label text-label-md shrink-0">
                            {getInitials(assignment.managerName)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-label text-label-md text-on-surface truncate">
                              {assignment.managerName}
                            </p>
                            <p className="text-supporting-sm text-on-surface-muted truncate">
                              {assignment.role}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-supporting text-supporting-sm shrink-0 ${
                            assignment.onDuty
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-surface-muted text-on-surface-muted border-border"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`w-1.5 h-1.5 rounded-full ${
                              assignment.onDuty ? "bg-emerald-500" : "bg-on-surface-muted/50"
                            }`}
                          />
                          {assignment.onDuty ? "On Duty" : "Off Duty"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-gutter-sm rounded-control bg-surface/70 border border-border/70 p-gutter-sm">
                        <div className="col-span-2">
                          <p className="text-supporting-sm text-on-surface-muted">
                            Assigned Floor / Organisation
                          </p>
                          <p className="font-label text-label-md text-on-surface mt-0.5">
                            {formatCleanFloor(assignment.floor)}
                            {typeof assignment.floorRoomCount === "number" ? (
                              <span className="font-body text-supporting-sm text-on-surface-muted font-normal">
                                {" "}
                                ({assignment.floorRoomCount}{" "}
                                {assignment.floorRoomCount === 1 ? "Room" : "Rooms"})
                              </span>
                            ) : null}
                          </p>
                          <p className="text-supporting-sm text-on-surface-muted">
                            {assignment.hotelName}
                          </p>
                        </div>
                        <div>
                          <p className="text-supporting-sm text-on-surface-muted">Shift</p>
                          <p className="font-label text-label-md text-on-surface mt-0.5">
                            {shiftInfo.name}
                          </p>
                          <p className="text-supporting-sm text-on-surface-muted tabular-nums">
                            {shiftInfo.hours}
                          </p>
                        </div>
                        <div>
                          <p className="text-supporting-sm text-on-surface-muted">
                            Active Inspections
                          </p>
                          <div className="mt-1">
                            {assignment.activeInspections === null ||
                            assignment.activeInspections === 0 ? (
                              <span className="text-supporting-sm text-on-surface-muted">None</span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-supporting text-supporting-sm tabular-nums">
                                <span
                                  aria-hidden="true"
                                  className="w-1.5 h-1.5 rounded-full bg-amber-500"
                                />
                                {assignment.activeInspections} pending
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {assignment.activitySummary ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border/80 bg-surface px-3 py-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2 text-on-surface-muted tabular-nums">
                            <span className="font-medium text-on-surface">
                              {assignment.activitySummary.completedInspections}/
                              {assignment.activitySummary.totalInspections} completed (
                              {assignment.activitySummary.completionRate}%)
                            </span>
                            {assignment.activitySummary.flaggedIssues > 0 ? (
                              <span className="rounded-full bg-error-container px-2 py-0.5 text-[11px] font-medium text-on-error-container">
                                {assignment.activitySummary.flaggedIssues} flagged
                              </span>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            onClick={() => setActivityModalAssignment(assignment)}
                            className="font-medium text-primary hover:underline cursor-pointer"
                          >
                            View Summary
                          </button>
                        </div>
                      ) : null}

                      <PermissionGate
                        permission="service_manager_assignments.update"
                        hotelId={assignment.hotelId}
                      >
                        <div className="grid grid-cols-2 gap-gutter-sm">
                          <Button
                            variant="secondary"
                            size="sm"
                            href={`/dashboard/edit-service-assignment?id=${encodeURIComponent(assignment.id)}`}
                            className="w-full"
                          >
                            Edit
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void toggleDuty(assignment)}
                            disabled={pendingDutyIds.has(assignment.id)}
                            className={`w-full ${
                              assignment.onDuty
                                ? "!text-on-error-container hover:!bg-error-container hover:!border-error/40 hover:!text-on-error-container"
                                : "!text-emerald-700 hover:!bg-emerald-50 hover:!border-emerald-300 hover:!text-emerald-800"
                            }`}
                          >
                            {assignment.onDuty ? "Disable" : "Enable"}
                          </Button>
                        </div>
                      </PermissionGate>
                    </div>
                  );
                })
              )}
            </div>

            {/* Tablet & Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface/80 border-b border-border">
                  <tr>
                    <th
                      scope="col"
                      className="py-3.5 px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                    >
                      Service Manager
                    </th>
                    <th
                      scope="col"
                      className="py-3.5 px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                    >
                      Assigned Floor / Organisation
                    </th>
                    <th
                      scope="col"
                      className="py-3.5 px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                    >
                      Shift
                    </th>
                    <th
                      scope="col"
                      className="py-3.5 px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                    >
                      Activity Summary
                    </th>
                    <th
                      scope="col"
                      className="py-3.5 px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                    >
                      Duty Status
                    </th>
                    <th
                      scope="col"
                      className="py-3.5 px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-center"
                    >
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {paginatedAssignments.map((assignment) => {
                    const shiftInfo = shiftMetaMap[assignment.shift];
                    return (
                    <tr
                      key={assignment.id}
                      className="transition-colors duration-150 hover:bg-surface/75"
                    >
                      <td className="py-3.5 px-gutter-lg whitespace-nowrap">
                        <div className="flex items-center gap-gutter-md">
                          <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-primary-container text-primary ring-1 ring-primary/15 font-label text-label-md shrink-0">
                            {getInitials(assignment.managerName)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-label text-label-md text-on-surface leading-snug">
                              {assignment.managerName}
                            </p>
                            <p className="text-supporting-sm text-on-surface-muted leading-snug mt-0.5">
                              {assignment.role}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-gutter-lg whitespace-nowrap">
                        <p className="font-label text-label-md text-on-surface leading-snug">
                          {formatCleanFloor(assignment.floor)}
                          {typeof assignment.floorRoomCount === "number" ? (
                            <span className="font-body text-supporting-sm text-on-surface-muted font-normal">
                              {" "}
                              ({assignment.floorRoomCount}{" "}
                              {assignment.floorRoomCount === 1 ? "Room" : "Rooms"})
                            </span>
                          ) : null}
                        </p>
                        <p className="text-supporting-sm text-on-surface-muted leading-snug mt-0.5">
                          {assignment.hotelName}
                        </p>
                      </td>
                      <td className="py-3.5 px-gutter-lg whitespace-nowrap">
                        <p className="font-label text-label-md text-on-surface leading-snug">
                          {shiftInfo.name}
                        </p>
                        <p className="text-supporting-sm text-on-surface-muted tabular-nums leading-snug mt-0.5">
                          {shiftInfo.hours}
                        </p>
                      </td>
                      <td className="py-3.5 px-gutter-lg whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {assignment.activeInspections === null ||
                            assignment.activeInspections === 0 ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                                {assignment.activitySummary?.completedInspections ?? 0} done
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-supporting text-supporting-sm tabular-nums">
                                <span
                                  aria-hidden="true"
                                  className="w-1.5 h-1.5 rounded-full bg-amber-500"
                                />
                                {assignment.activeInspections} pending
                              </span>
                            )}
                            {assignment.activitySummary &&
                            assignment.activitySummary.completedInspections > 0 &&
                            (assignment.activeInspections ?? 0) > 0 ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums">
                                {assignment.activitySummary.completedInspections} done
                              </span>
                            ) : null}
                            {assignment.activitySummary &&
                            assignment.activitySummary.flaggedIssues > 0 ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-supporting text-supporting-sm tabular-nums">
                                {assignment.activitySummary.flaggedIssues} flagged
                              </span>
                            ) : null}
                          </div>
                          {assignment.activitySummary ? (
                            <p className="text-[11px] text-on-surface-muted tabular-nums">
                              {assignment.activitySummary.completionRate}% rate ·{" "}
                              {formatActivityTimestamp(assignment.activitySummary.lastActivityAt)}
                            </p>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3.5 px-gutter-lg whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-supporting text-supporting-sm ${
                            assignment.onDuty
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-surface-muted text-on-surface-muted border-border"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`w-1.5 h-1.5 rounded-full ${
                              assignment.onDuty ? "bg-emerald-500" : "bg-on-surface-muted/50"
                            }`}
                          />
                          {assignment.onDuty ? "On Duty" : "Off Duty"}
                        </span>
                      </td>
                      <td className="py-3.5 px-gutter-lg text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-gutter-sm">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setActivityModalAssignment(assignment)}
                          >
                            Activity
                          </Button>
                          <PermissionGate
                            permission="service_manager_assignments.update"
                            hotelId={assignment.hotelId}
                          >
                            <>
                              <Button
                                variant="secondary"
                                size="sm"
                                href={`/dashboard/edit-service-assignment?id=${encodeURIComponent(assignment.id)}`}
                              >
                                Edit
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => void toggleDuty(assignment)}
                                disabled={pendingDutyIds.has(assignment.id)}
                                className={`min-w-[72px] ${
                                  assignment.onDuty
                                    ? "!text-on-error-container hover:!bg-error-container hover:!border-error/40 hover:!text-on-error-container"
                                    : "!text-emerald-700 hover:!bg-emerald-50 hover:!border-emerald-300 hover:!text-emerald-800"
                                }`}
                              >
                                {assignment.onDuty ? "Disable" : "Enable"}
                              </Button>
                            </>
                          </PermissionGate>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                  {!assignmentsLoading && !assignmentsError && visibleAssignments.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-gutter-lg py-10 text-center text-body-md text-on-surface-muted"
                      >
                        {selectedOrganisation && !selectedOrgHasManagers
                          ? `No service managers are assigned to ${selectedOrganisation.name} yet.`
                          : assignments.length === 0
                            ? "No service assignments yet."
                            : "No service managers match the selected filters."}
                      </td>
                    </tr>
                  ) : null}
                  {assignmentsLoading ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-gutter-lg py-gutter-xl text-center text-body-md text-on-surface-muted"
                      >
                        Loading service assignments...
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <Pagination
              page={safePage}
              pageSize={pageSize}
              totalItems={visibleAssignments.length}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              itemLabel="assignments"
            />
          </section>
        </main>

      {activityModalAssignment ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="manager-activity-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-lg"
          onClick={() => setActivityModalAssignment(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-card border border-border bg-surface-card shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-container font-label text-label-md text-primary ring-1 ring-primary/15">
                  {getInitials(activityModalAssignment.managerName)}
                </span>
                <div>
                  <h2
                    id="manager-activity-modal-title"
                    className="font-section text-section-heading text-on-surface"
                  >
                    {activityModalAssignment.managerName} — Activity Summary
                  </h2>
                  <p className="text-xs text-on-surface-muted">
                    {activityModalAssignment.role} · {activityModalAssignment.hotelName} ·{" "}
                    {formatCleanFloor(activityModalAssignment.floor)} ·{" "}
                    {shiftMetaMap[activityModalAssignment.shift].name} Shift
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close activity summary"
                onClick={() => setActivityModalAssignment(null)}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            {(() => {
              const summary = activityModalAssignment.activitySummary ?? {
                totalInspections: activityModalAssignment.activeInspections ?? 0,
                pendingInspections: activityModalAssignment.activeInspections ?? 0,
                completedInspections: 0,
                flaggedIssues: 0,
                exceptionsApproved: 0,
                completionRate: 0,
                roomsReady: 0,
                roomsCleaning: 0,
                roomsMaintenance: 0,
                miscChargesCount: 0,
                miscChargesTotal: 0,
                lastActivityAt: null,
                recentInspections: [],
              };

              return (
                <div className="flex flex-col gap-5 overflow-y-auto p-6">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-control border border-border bg-surface p-3.5">
                      <p className="text-xs text-on-surface-muted">Total Inspections</p>
                      <p className="mt-1 text-xl font-semibold text-on-surface tabular-nums">
                        {summary.totalInspections}
                      </p>
                      <p className="mt-0.5 text-[11px] text-on-surface-muted tabular-nums">
                        {summary.completionRate}% completion rate
                      </p>
                    </div>
                    <div className="rounded-control border border-border bg-surface p-3.5">
                      <p className="text-xs text-on-surface-muted">Completed / Pending</p>
                      <p className="mt-1 text-xl font-semibold text-on-surface tabular-nums">
                        {summary.completedInspections}{" "}
                        <span className="text-sm font-normal text-on-surface-muted">
                          / {summary.pendingInspections}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-on-surface-muted tabular-nums">
                        {summary.flaggedIssues} flagged · {summary.exceptionsApproved} exceptions
                      </p>
                    </div>
                    <div className="rounded-control border border-border bg-surface p-3.5">
                      <p className="text-xs text-on-surface-muted">Assigned Floor Rooms</p>
                      <p className="mt-1 text-xl font-semibold text-on-surface tabular-nums">
                        {summary.roomsReady}{" "}
                        <span className="text-sm font-normal text-on-surface-muted">
                          / {activityModalAssignment.floorRoomCount ?? 0} ready
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-on-surface-muted tabular-nums">
                        {summary.roomsCleaning} cleaning · {summary.roomsMaintenance} maint.
                      </p>
                    </div>
                    <div className="rounded-control border border-border bg-surface p-3.5">
                      <p className="text-xs text-on-surface-muted">Incidental Charges</p>
                      <p className="mt-1 text-xl font-semibold text-on-surface tabular-nums">
                        ₹{summary.miscChargesTotal.toLocaleString("en-IN")}
                      </p>
                      <p className="mt-0.5 text-[11px] text-on-surface-muted tabular-nums">
                        {summary.miscChargesCount}{" "}
                        {summary.miscChargesCount === 1 ? "charge" : "charges"} logged
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="mb-2.5 flex items-center justify-between">
                      <h3 className="font-label text-label-md text-on-surface">
                        Recent Inspections
                      </h3>
                      <span className="text-xs text-on-surface-muted">
                        Last activity: {formatActivityTimestamp(summary.lastActivityAt)}
                      </span>
                    </div>
                    {summary.recentInspections.length === 0 ? (
                      <div className="rounded-control border border-border bg-surface px-4 py-6 text-center text-sm text-on-surface-muted">
                        No room inspections recorded for this service manager yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-border rounded-control border border-border bg-surface-card">
                        {summary.recentInspections.map((insp) => (
                          <div
                            key={insp.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="font-medium text-on-surface tabular-nums">
                                Room {insp.roomNumber}
                              </span>
                              <span className="text-xs text-on-surface-muted">
                                {insp.inspectionType}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${inspectionStatusBadgeClass(
                                  insp.overallStatus,
                                )}`}
                              >
                                {insp.overallStatus}
                              </span>
                              <span className="text-xs text-on-surface-muted tabular-nums">
                                {formatActivityTimestamp(insp.updatedAt)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                    <Link
                      href="/dashboard/room-inspections"
                      className="inline-flex h-9 items-center justify-center rounded-control border border-border bg-surface-card px-3.5 text-xs font-medium text-on-surface hover:bg-surface-muted"
                    >
                      Open Room Inspections
                    </Link>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setActivityModalAssignment(null)}
                    >
                      Close
                    </Button>
                  </div>
                </div>
              );
            })()}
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
    </>
  );
}

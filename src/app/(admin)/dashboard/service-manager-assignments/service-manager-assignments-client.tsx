"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";
import { Pagination } from "@/components/ui/pagination";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { getErrorMessage, readApiData } from "../user-management-api";

type ServiceAssignment = {
  id: string;
  hotelId: string;
  hotelName: string;
  managerName: string;
  role: string;
  floor: string;
  shift: "morning" | "evening" | "night";
  activeInspections: number | null;
  onDuty: boolean;
};

type ServiceManagerAssignmentsClientProps = {
  companyName: string;
  logoUrl: string | null;
  userName?: string | null;
};

const SHIFT_FILTERS = [
  { value: "all", label: "All Shifts" },
  { value: "morning", label: "Morning (07:00 – 15:00)" },
  { value: "evening", label: "Evening (15:00 – 23:00)" },
  { value: "night", label: "Night (23:00 – 07:00)" },
] as const;

const SHIFT_LABELS: Record<ServiceAssignment["shift"], string> = {
  morning: "07:00 – 15:00",
  evening: "15:00 – 23:00",
  night: "23:00 – 07:00",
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
  const [assignmentsLoading, setAssignmentsLoading] = useState(true);
  const [assignmentsError, setAssignmentsError] = useState("");
  const [search, setSearch] = useState("");
  const [shiftFilter, setShiftFilter] = useState<(typeof SHIFT_FILTERS)[number]["value"]>("all");
  const [shiftDropdownOpen, setShiftDropdownOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [dutyError, setDutyError] = useState("");
  const [pendingDutyIds, setPendingDutyIds] = useState<Set<string>>(() => new Set());

  const visibleAssignments = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return assignments.filter((assignment) => {
      const matchesName = !query || assignment.managerName.toLocaleLowerCase().includes(query);
      const matchesShift = shiftFilter === "all" || assignment.shift === shiftFilter;
      return matchesName && matchesShift;
    });
  }, [assignments, search, shiftFilter]);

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

    void loadAssignments();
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
      setLogoutError(error instanceof Error ? error.message : "Could not sign out.");
    }
  }

  async function toggleDuty(assignment: ServiceAssignment) {
    if (pendingDutyIds.has(assignment.id)) return;
    const onDuty = !assignment.onDuty;
    setDutyError("");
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
    } catch (error) {
      setDutyError(getErrorMessage(error, "Unable to update duty status."));
    } finally {
      setPendingDutyIds((current) => {
        const next = new Set(current);
        next.delete(assignment.id);
        return next;
      });
    }
  }

  return (
    <div className="min-h-screen flex bg-surface">
      <AdminSidebar
        activeHref="/dashboard/service-manager-assignments"
        companyName={companyName}
        logoUrl={logoUrl}
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-surface-card border-b border-border px-gutter-lg sm:px-gutter-xl flex items-center justify-between sticky top-0 z-20">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setMobileSidebarOpen(true)}
            className="inline-flex items-center justify-center w-10 h-10 rounded-control text-on-surface-muted hover:bg-surface-muted lg:hidden"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="w-5 h-5"
              aria-hidden="true"
            >
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="ml-auto flex items-center gap-gutter-md">
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => {
                  setNotificationsOpen((open) => !open);
                  setProfileOpen(false);
                }}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-control bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="w-5 h-5"
                  aria-hidden="true"
                >
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
                </svg>
                <span className="absolute top-1.5 right-1.5 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-primary text-on-primary text-[10px] font-medium leading-none">
                  4
                </span>
              </button>
              {notificationsOpen ? (
                <div className="absolute right-0 mt-gutter-sm w-64 bg-surface-card border border-border rounded-card shadow-sm z-30 p-gutter-lg">
                  <p className="font-label text-label-md text-on-surface">Notifications</p>
                  <p className="mt-1 text-supporting-sm text-on-surface-muted">4 unread</p>
                </div>
              ) : null}
            </div>
            <div className="relative">
              <button
                type="button"
                aria-label="User profile menu"
                aria-expanded={profileOpen}
                onClick={() => {
                  setProfileOpen((open) => !open);
                  setNotificationsOpen(false);
                }}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary-container text-primary border border-border"
              >
                <span className="font-label text-label-md">{getInitials(userName)}</span>
              </button>
              {profileOpen ? (
                <div className="absolute right-0 mt-gutter-sm w-48 bg-surface-card border border-border rounded-card shadow-sm py-gutter-xs z-30">
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="w-full text-left px-gutter-lg py-gutter-sm text-on-error-container hover:bg-error-container"
                  >
                    Log out
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="flex-1 p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-xl">
          {logoutError ? (
            <p role="alert" className="text-sm text-on-error-container">
              {logoutError}
            </p>
          ) : null}
          {assignmentsError ? (
            <p role="alert" className="text-sm text-on-error-container">
              {assignmentsError}
            </p>
          ) : null}
          {dutyError ? (
            <p role="alert" className="text-sm text-on-error-container">
              {dutyError}
            </p>
          ) : null}
          <div className="sticky top-16 z-10 -mx-gutter-lg sm:-mx-gutter-xl -mt-gutter-lg sm:-mt-gutter-xl border-b border-border bg-surface px-gutter-lg sm:px-gutter-xl py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-title text-page-title text-on-surface">
                Service Manager Assignments
              </h1>
              <p className="text-body-md text-on-surface-muted">
                Assign service managers and housekeeping supervisors across V Convention floors and
                room categories.
              </p>
            </div>
            <PermissionGate permission="service_manager_assignments.create">
              <Link
                href="/dashboard/add-edit-service-assignment?mode=add"
                className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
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
              </Link>
            </PermissionGate>
          </div>

          <section
            aria-label="Service Manager Roster"
            className="bg-surface-card border border-border rounded-card overflow-hidden"
          >
            <div className="p-gutter-lg sm:p-gutter-xl border-b border-border flex flex-wrap items-center justify-between gap-gutter-md">
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.currentTarget.value);
                  setPage(1);
                }}
                placeholder="Search manager name..."
                aria-label="Search service managers"
                className="h-10 pl-gutter-md pr-gutter-md w-full sm:w-56 rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <div className="relative flex w-full items-center sm:w-auto">
                <select
                  aria-label="Filter by shift"
                  aria-expanded={shiftDropdownOpen}
                  value={shiftFilter}
                  onMouseDown={() => setShiftDropdownOpen((prev) => !prev)}
                  onKeyDown={(e) => {
                    if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key)) {
                      setShiftDropdownOpen(true);
                    } else if (e.key === "Escape" || e.key === "Tab") {
                      setShiftDropdownOpen(false);
                    }
                  }}
                  onChange={(event) => {
                    setShiftDropdownOpen(false);
                    setShiftFilter(
                      event.currentTarget.value as (typeof SHIFT_FILTERS)[number]["value"],
                    );
                    setPage(1);
                  }}
                  onBlur={() => setShiftDropdownOpen(false)}
                  style={{ backgroundImage: "none" }}
                  className="appearance-none w-full sm:w-auto h-10 pl-gutter-md pr-8 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
                >
                  {SHIFT_FILTERS.map((filter) => (
                    <option key={filter.value} value={filter.value}>
                      {filter.label}
                    </option>
                  ))}
                </select>
                <svg
                  className={`w-4 h-4 text-on-surface-muted pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 transition-transform duration-state-change ${
                    shiftDropdownOpen ? "rotate-180" : ""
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
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface border-b border-border">
                  <tr>
                    <th
                      scope="col"
                      className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                    >
                      Service Manager
                    </th>
                    <th
                      scope="col"
                      className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                    >
                      Organisation / Assigned Floor
                    </th>
                    <th
                      scope="col"
                      className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                    >
                      Shift Timing
                    </th>
                    <th
                      scope="col"
                      className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                    >
                      Active Inspections
                    </th>
                    <th
                      scope="col"
                      className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                    >
                      Duty Status
                    </th>
                    <th
                      scope="col"
                      className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-right"
                    >
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedAssignments.map((assignment) => (
                    <tr key={assignment.id} className="hover:bg-surface">
                      <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                        <div className="flex items-center gap-gutter-md">
                          <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-primary-container text-primary font-label text-label-md">
                            {getInitials(assignment.managerName)}
                          </span>
                          <div>
                            <p className="font-label text-label-md text-on-surface">
                              {assignment.managerName}
                            </p>
                            <p className="text-supporting-sm text-on-surface-muted">
                              {assignment.role}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                        <p>{assignment.floor}</p>
                        <p className="text-supporting-sm text-on-surface-muted">
                          {assignment.hotelName}
                        </p>
                      </td>
                      <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                        {SHIFT_LABELS[assignment.shift]}
                      </td>
                      <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface tabular-nums whitespace-nowrap">
                        {assignment.activeInspections === null
                          ? "—"
                          : `${assignment.activeInspections} pending`}
                      </td>
                      <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${
                            !assignment.onDuty
                              ? "bg-surface-muted text-on-surface-muted"
                              : "bg-success-container text-on-success-container"
                          }`}
                        >
                          {assignment.onDuty ? "On Duty" : "Off Duty"}
                        </span>
                      </td>
                      <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-gutter-xs">
                          <PermissionGate
                            permission="service_manager_assignments.update"
                            hotelId={assignment.hotelId}
                          >
                            <>
                              <Link
                                href={`/dashboard/add-edit-service-assignment?id=${encodeURIComponent(assignment.id)}`}
                                className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                              >
                                Edit
                              </Link>
                              <button
                                type="button"
                                onClick={() => void toggleDuty(assignment)}
                                disabled={pendingDutyIds.has(assignment.id)}
                                className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-error-container hover:bg-error-container font-supporting text-supporting-sm"
                              >
                                {pendingDutyIds.has(assignment.id)
                                  ? "Saving..."
                                  : assignment.onDuty
                                    ? "Disable"
                                    : "Enable"}
                              </button>
                            </>
                          </PermissionGate>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!assignmentsLoading && !assignmentsError && visibleAssignments.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-gutter-lg py-gutter-xl text-center text-body-md text-on-surface-muted"
                      >
                        {assignments.length === 0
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
            {visibleAssignments.length > 10 ? (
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
            ) : null}
          </section>
        </main>
      </div>
    </div>
  );
}

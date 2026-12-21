"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { setRouteState } from "@/lib/navigation/clean-route-state";
import { EMPLOYEE_FLASH_TOAST_KEY } from "./employee-form-client";
import { getErrorMessage, readApiData } from "../user-management-api";

type EmployeeDto = {
  id: string;
  hotelId: string;
  hotelName: string;
  name: string;
  role: string;
  floor: string;
  rooms: string | null;
  shift: string;
  phone: string | null;
  email: string | null;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
};

type OrganizationOption = {
  id: string;
  name: string;
  totalFloors?: number | null;
};

type RoomOption = {
  id: string;
  hotelId: string;
  roomNumber: string;
  floor: string;
  status: "available" | "reserved" | "occupied" | "cleaning" | "maintenance";
  isActive: boolean;
};

type DropdownOptionItem = {
  value: string;
  label: string;
};

const DEFAULT_ROLE_OPTIONS: DropdownOptionItem[] = [
  { value: "service_manager", label: "Service Manager" },
  { value: "inspector", label: "Inspector" },
  { value: "cleaning_staff", label: "Cleaning Staff" },
];

const DEFAULT_SHIFT_OPTIONS: DropdownOptionItem[] = [
  { value: "morning", label: "Morning Shift (07:00 – 15:00)" },
  { value: "evening", label: "Evening Shift (15:00 – 23:00)" },
  { value: "night", label: "Night Shift (23:00 – 07:00)" },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function parseFloorList(floorValue: string): string[] {
  const trimmed = floorValue.trim();
  if (!trimmed || trimmed.toLowerCase() === "all floors") return [];
  return Array.from(
    new Set(
      trimmed
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part.length > 0 && part.toLowerCase() !== "all floors"),
    ),
  );
}

function parseRoomList(roomsValue: string | null | undefined): string[] {
  const trimmed = (roomsValue ?? "").trim();
  if (!trimmed || trimmed.toLowerCase() === "all rooms") return [];
  return Array.from(
    new Set(
      trimmed
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part.length > 0 && part.toLowerCase() !== "all rooms"),
    ),
  );
}

function parseShiftParts(label: string): { name: string; hours: string | null } {
  const match = label.match(/^(.+?)\s*\((.+)\)$/);
  if (match) {
    return { name: match[1].trim(), hours: match[2].trim() };
  }
  return { name: label.trim(), hours: null };
}

function roleBadgeStyle(roleValue: string): { badge: string; avatar: string } {
  const key = roleValue.toLowerCase();
  if (key.includes("service_manager") || key.includes("manager")) {
    return {
      badge: "bg-indigo-50 text-indigo-700 border border-indigo-200/80",
      avatar: "bg-indigo-100 text-indigo-700",
    };
  }
  if (key.includes("inspector")) {
    return {
      badge: "bg-amber-50 text-amber-800 border border-amber-200/80",
      avatar: "bg-amber-100 text-amber-800",
    };
  }
  if (key.includes("cleaning") || key.includes("housekeeping")) {
    return {
      badge: "bg-emerald-50 text-emerald-700 border border-emerald-200/80",
      avatar: "bg-emerald-100 text-emerald-700",
    };
  }
  return {
    badge: "bg-primary/10 text-primary border border-primary/20",
    avatar: "bg-primary/10 text-primary",
  };
}

function normalizeIndianMobileInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  return digits.slice(0, 10);
}

function formatPhoneDisplay(phone: string): string {
  const digits = normalizeIndianMobileInput(phone);
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return phone;
}

type EmployeeManagementClientProps = {
  initialHotels?: OrganizationOption[];
  initialRooms?: RoomOption[];
};

export function EmployeeManagementClient({
  initialHotels = [],
}: EmployeeManagementClientProps) {
  const router = useRouter();

  const [employees, setEmployees] = useState<EmployeeDto[]>([]);
  const organizations = initialHotels;
  const singleProperty = organizations.length === 1 ? organizations[0] : null;
  const [roleOptions, setRoleOptions] = useState<DropdownOptionItem[]>(DEFAULT_ROLE_OPTIONS);
  const [shiftOptions, setShiftOptions] = useState<DropdownOptionItem[]>(DEFAULT_SHIFT_OPTIONS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [hotelFilter, setHotelFilter] = useState(() => singleProperty?.id ?? "all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [shiftFilter, setShiftFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Inline status toggle state
  const [pendingStatusIds, setPendingStatusIds] = useState<Set<string>>(() => new Set());

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<EmployeeDto | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Toast
  const [toast, setToast] = useState<{ message: string; variant: "success" | "error" } | null>(
    null,
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, variant: "success" | "error" = "success") => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, variant });
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    let flashTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      const flash = window.sessionStorage.getItem(EMPLOYEE_FLASH_TOAST_KEY);
      if (flash) {
        window.sessionStorage.removeItem(EMPLOYEE_FLASH_TOAST_KEY);
        flashTimer = setTimeout(() => {
          showToast(flash, "success");
        }, 0);
      }
    } catch {
      // Ignore storage restrictions
    }
    return () => {
      if (flashTimer) clearTimeout(flashTimer);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [showToast]);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch("/api/employees", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const data = await readApiData<{ employees: EmployeeDto[] }>(
        response,
        "Unable to load employees.",
      );
      setEmployees(Array.isArray(data.employees) ? data.employees : []);
    } catch (error) {
      setLoadError(getErrorMessage(error, "Unable to load employees."));
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;

    async function loadInitialEmployees() {
      try {
        const response = await fetch("/api/employees", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await readApiData<{ employees: EmployeeDto[] }>(
          response,
          "Unable to load employees.",
        );
        if (active) {
          setEmployees(Array.isArray(data.employees) ? data.employees : []);
          setLoadError("");
        }
      } catch (error) {
        if (active) {
          setLoadError(getErrorMessage(error, "Unable to load employees."));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadInitialEmployees();

    async function loadDropdownOptions(
      key: string,
      setter: (items: DropdownOptionItem[]) => void,
    ) {
      try {
        const response = await fetch(
          `/api/dropdown-settings?key=${encodeURIComponent(key)}&activeOnly=true`,
          {
            credentials: "same-origin",
            cache: "no-store",
          },
        );
        if (!response.ok) return;
        const data = await readApiData<{
          options?: Array<{ label?: string; value?: string }>;
        }>(response, "Unable to load dropdown options.");
        if (active && Array.isArray(data.options)) {
          const valid = data.options
            .filter(
              (opt): opt is { label: string; value: string } =>
                typeof opt.label === "string" &&
                opt.label.trim().length > 0 &&
                typeof opt.value === "string" &&
                opt.value.trim().length > 0,
            )
            .map((opt) => ({ value: opt.value.trim(), label: opt.label.trim() }));
          if (valid.length > 0) {
            setter(valid);
          }
        }
      } catch {
        // Keep default options
      }
    }

    void loadDropdownOptions("employee_role", setRoleOptions);
    void loadDropdownOptions("shift_window", setShiftOptions);

    return () => {
      active = false;
    };
  }, [router]);

  // Close delete modal on Escape
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape" && deleteTarget && !isDeleting) {
        setDeleteTarget(null);
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [deleteTarget, isDeleting]);

  const roleLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of roleOptions) {
      map.set(opt.value.toLowerCase(), opt.label);
      map.set(opt.label.toLowerCase(), opt.label);
    }
    return map;
  }, [roleOptions]);

  const shiftLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of shiftOptions) {
      map.set(opt.value.toLowerCase(), opt.label);
      map.set(opt.label.toLowerCase(), opt.label);
    }
    return map;
  }, [shiftOptions]);

  const resolveRoleLabel = useCallback(
    (roleValue: string) => roleLabelMap.get(roleValue.toLowerCase()) ?? roleValue,
    [roleLabelMap],
  );

  const resolveShiftLabel = useCallback(
    (shiftValue: string) => shiftLabelMap.get(shiftValue.toLowerCase()) ?? shiftValue,
    [shiftLabelMap],
  );

  const defaultHotelId = useMemo(
    () => pickDefaultVConventionHotelId(organizations) ?? organizations[0]?.id ?? "",
    [organizations],
  );

  const hotelFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const org of organizations) {
      map.set(org.id, displayHotelName(org.name));
    }
    for (const emp of employees) {
      if (!map.has(emp.hotelId)) {
        map.set(emp.hotelId, displayHotelName(emp.hotelName));
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [organizations, employees]);

  const scopedEmployees = useMemo(
    () =>
      hotelFilter === "all"
        ? employees
        : employees.filter((emp) => emp.hotelId === hotelFilter),
    [employees, hotelFilter],
  );

  const stats = useMemo(() => {
    let activeCount = 0;
    let inactiveCount = 0;
    const roleSet = new Set<string>();
    for (const emp of scopedEmployees) {
      if (emp.status === "active") {
        activeCount += 1;
        roleSet.add(emp.role.toLowerCase());
      } else {
        inactiveCount += 1;
      }
    }
    return {
      total: scopedEmployees.length,
      active: activeCount,
      inactive: inactiveCount,
      rolesCovered: roleSet.size,
    };
  }, [scopedEmployees]);

  const filteredEmployees = useMemo(() => {
    const query = search.trim().toLowerCase();
    return scopedEmployees.filter((emp) => {
      if (roleFilter !== "all" && emp.role !== roleFilter) return false;
      if (shiftFilter !== "all" && emp.shift !== shiftFilter) return false;
      if (statusFilter !== "all" && emp.status !== statusFilter) return false;
      if (query) {
        const roleLabel = resolveRoleLabel(emp.role).toLowerCase();
        const shiftLabel = resolveShiftLabel(emp.shift).toLowerCase();
        const matches =
          emp.name.toLowerCase().includes(query) ||
          roleLabel.includes(query) ||
          emp.floor.toLowerCase().includes(query) ||
          (emp.rooms ?? "").toLowerCase().includes(query) ||
          shiftLabel.includes(query) ||
          (emp.phone ?? "").toLowerCase().includes(query) ||
          (emp.email ?? "").toLowerCase().includes(query);
        if (!matches) return false;
      }
      return true;
    });
  }, [
    scopedEmployees,
    search,
    roleFilter,
    shiftFilter,
    statusFilter,
    resolveRoleLabel,
    resolveShiftLabel,
  ]);

  const hasActiveFilter =
    search.trim() !== "" ||
    (!singleProperty && hotelFilter !== "all") ||
    roleFilter !== "all" ||
    shiftFilter !== "all" ||
    statusFilter !== "all";

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedEmployees = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, safePage, pageSize]);

  function resetFilters() {
    setSearch("");
    setHotelFilter(singleProperty?.id ?? "all");
    setRoleFilter("all");
    setShiftFilter("all");
    setStatusFilter("all");
    setPage(1);
  }

  function openCreatePage() {
    const targetHotelId = hotelFilter !== "all" ? hotelFilter : defaultHotelId;
    setRouteState("employee-management", { hotelId: targetHotelId || undefined });
    router.push("/dashboard/employee-management/create");
  }

  function openEditPage(emp: EmployeeDto) {
    setRouteState("employee-management", { id: emp.id });
    router.push("/dashboard/employee-management/edit");
  }

  async function handleToggleStatus(emp: EmployeeDto) {
    if (pendingStatusIds.has(emp.id)) return;
    const nextStatus = emp.status === "active" ? "inactive" : "active";

    setPendingStatusIds((prev) => new Set(prev).add(emp.id));
    setEmployees((prev) =>
      prev.map((item) => (item.id === emp.id ? { ...item, status: nextStatus } : item)),
    );

    try {
      const response = await fetch(`/api/employees/${encodeURIComponent(emp.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      await readApiData<{ employee: EmployeeDto }>(response, "Unable to update employee status.");
      showToast(
        nextStatus === "active"
          ? `${emp.name} marked Active.`
          : `${emp.name} marked Inactive.`,
      );
    } catch (error) {
      setEmployees((prev) =>
        prev.map((item) => (item.id === emp.id ? { ...item, status: emp.status } : item)),
      );
      showToast(getErrorMessage(error, "Unable to update employee status."), "error");
    } finally {
      setPendingStatusIds((prev) => {
        const next = new Set(prev);
        next.delete(emp.id);
        return next;
      });
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      const response = await fetch(`/api/employees/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      await readApiData<{ deletedId: string }>(response, "Unable to delete employee.");
      setDeleteTarget(null);
      await loadEmployees();
      showToast("Employee removed successfully.");
    } catch (error) {
      showToast(getErrorMessage(error, "Unable to delete employee."), "error");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <main className="flex-1 min-w-0 p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-title text-page-title text-on-surface">Employee Management</h1>
              {singleProperty ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-card px-3 py-0.5 text-supporting-sm font-label text-on-surface-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                  {displayHotelName(singleProperty.name)}
                </span>
              ) : null}
            </div>
            <p className="font-body text-body-md text-on-surface-muted">
              Manage staff roster, role assignments, floor coverage, and shift schedules.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            <PermissionGate permission="dropdown_settings.view">
              <Button
                variant="secondary"
                size="md"
                href="/dashboard/dropdown-settings"
                className="w-full sm:w-auto"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                Manage Roles
              </Button>
            </PermissionGate>

            <PermissionGate permission="employee_management.create">
              <Button
                id="add-employee-btn"
                type="button"
                variant="primary"
                size="md"
                onClick={openCreatePage}
                className="w-full sm:w-auto"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                  <path d="M12 5v14" />
                </svg>
                Add Employee
              </Button>
            </PermissionGate>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <section
          aria-label="Employee summary"
          className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md"
        >
          <div className="rounded-card border border-border bg-surface-card px-gutter-lg py-4 flex items-center justify-between gap-3">
            <div>
              <p className="font-supporting text-supporting-sm text-on-surface-muted">
                Total Staff
              </p>
              <p className="mt-1 font-title text-2xl font-semibold text-on-surface tabular-nums">
                {loading ? "—" : stats.total}
              </p>
            </div>
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary/10 text-primary">
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </span>
          </div>

          <div className="rounded-card border border-border bg-surface-card px-gutter-lg py-4 flex items-center justify-between gap-3">
            <div>
              <p className="font-supporting text-supporting-sm text-on-surface-muted">
                Active Staff
              </p>
              <p className="mt-1 font-title text-2xl font-semibold text-on-surface tabular-nums">
                {loading ? "—" : stats.active}
              </p>
            </div>
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-success-container text-on-success-container">
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </span>
          </div>

          <div className="rounded-card border border-border bg-surface-card px-gutter-lg py-4 flex items-center justify-between gap-3">
            <div>
              <p className="font-supporting text-supporting-sm text-on-surface-muted">
                Inactive Staff
              </p>
              <p className="mt-1 font-title text-2xl font-semibold text-on-surface tabular-nums">
                {loading ? "—" : stats.inactive}
              </p>
            </div>
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-surface-muted text-on-surface-muted">
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="8" x2="16" y1="12" y2="12" />
              </svg>
            </span>
          </div>

          <div className="rounded-card border border-border bg-surface-card px-gutter-lg py-4 flex items-center justify-between gap-3">
            <div>
              <p className="font-supporting text-supporting-sm text-on-surface-muted">
                Roles Active
              </p>
              <p className="mt-1 font-title text-2xl font-semibold text-on-surface tabular-nums">
                {loading ? "—" : `${stats.rolesCovered} / ${roleOptions.length}`}
              </p>
            </div>
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-indigo-50 text-indigo-700">
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
          </div>
        </section>

        {/* Unified Directory Card (Toolbar + Table + Pagination) */}
        <section
          aria-label="Employee directory"
          className="rounded-card border border-border bg-surface-card overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        >
          {/* Integrated Filter Toolbar */}
          <div className="border-b border-border px-gutter-lg py-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex flex-col lg:flex-row lg:items-center gap-gutter-sm">
              {/* Search */}
              <div className="relative flex-1 min-w-[220px]">
                <svg
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-on-surface-muted"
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
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by name, role, floor, phone, or email..."
                  aria-label="Search employees"
                  className="h-10 w-full rounded-control border border-border bg-surface pl-9 pr-3 text-body-md text-on-surface placeholder:text-on-surface-muted focus:bg-surface-card focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              {/* Filter Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:flex-wrap items-center gap-gutter-sm shrink-0">
                {!singleProperty ? (
                  <Select
                    aria-label="Filter by property"
                    value={hotelFilter}
                    onChange={(e) => {
                      setHotelFilter(e.target.value);
                      setPage(1);
                    }}
                    wrapperClassName="relative w-full lg:w-[175px]"
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 pr-8 text-body-md text-on-surface truncate"
                  >
                    <option value="all">All Properties</option>
                    {hotelFilterOptions.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </Select>
                ) : null}

                <Select
                  aria-label="Filter by role"
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setPage(1);
                  }}
                  wrapperClassName="relative w-full lg:w-[165px]"
                  className="h-10 w-full rounded-control border border-border bg-surface-card px-3 pr-8 text-body-md text-on-surface truncate"
                >
                  <option value="all">All Roles</option>
                  {roleOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>

                <Select
                  aria-label="Filter by shift"
                  value={shiftFilter}
                  onChange={(e) => {
                    setShiftFilter(e.target.value);
                    setPage(1);
                  }}
                  wrapperClassName="relative w-full lg:w-[175px]"
                  className="h-10 w-full rounded-control border border-border bg-surface-card px-3 pr-8 text-body-md text-on-surface truncate"
                >
                  <option value="all">All Shifts</option>
                  {shiftOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>

                <Select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as "all" | "active" | "inactive");
                    setPage(1);
                  }}
                  wrapperClassName="relative w-full lg:w-[140px]"
                  className="h-10 w-full rounded-control border border-border bg-surface-card px-3 pr-8 text-body-md text-on-surface"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </Select>
              </div>
            </div>

            {hasActiveFilter ? (
              <div className="flex items-center justify-between pt-2 border-t border-border/70">
                <span className="text-supporting-sm text-on-surface-muted tabular-nums">
                  Showing <strong className="text-on-surface">{filteredEmployees.length}</strong> of{" "}
                  {scopedEmployees.length} employee{scopedEmployees.length === 1 ? "" : "s"}
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                  Reset Filters
                </Button>
              </div>
            ) : null}
          </div>

          {/* Table Content */}
          {loadError ? (
            <div role="alert" className="p-gutter-xl text-center">
              <p className="text-body-md text-on-error-container">{loadError}</p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-3"
                onClick={() => void loadEmployees()}
              >
                Retry
              </Button>
            </div>
          ) : loading ? (
            <div className="divide-y divide-border" aria-busy="true" aria-label="Loading employees">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="px-gutter-lg py-4 flex items-center justify-between gap-4 animate-pulse"
                >
                  <div className="flex items-center gap-3 w-48">
                    <div className="h-9 w-9 rounded-full bg-surface-muted shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-28 rounded bg-surface-muted" />
                      <div className="h-2.5 w-20 rounded bg-surface-muted/70" />
                    </div>
                  </div>
                  <div className="h-6 w-28 rounded-full bg-surface-muted hidden sm:block" />
                  <div className="h-5 w-24 rounded bg-surface-muted hidden md:block" />
                  <div className="h-5 w-32 rounded bg-surface-muted hidden lg:block" />
                  <div className="h-5 w-36 rounded bg-surface-muted hidden xl:block" />
                  <div className="h-6 w-16 rounded-full bg-surface-muted" />
                </div>
              ))}
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="px-gutter-xl py-14 flex flex-col items-center justify-center text-center gap-2.5">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-surface-muted text-on-surface-muted">
                <svg
                  className="h-6 w-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <line x1="19" x2="19" y1="8" y2="14" />
                  <line x1="22" x2="16" y1="11" y2="11" />
                </svg>
              </span>
              <p className="font-label text-base text-on-surface mt-1">
                {hasActiveFilter ? "No matching employees found" : "No employees added yet"}
              </p>
              <p className="text-body-md text-on-surface-muted max-w-md">
                {hasActiveFilter
                  ? "Try clearing or adjusting your search and filter criteria."
                  : "Add your first staff member with their role, assigned floors, shift, and optional contact details."}
              </p>
              <div className="mt-2">
                {hasActiveFilter ? (
                  <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                    Clear Filters
                  </Button>
                ) : (
                  <PermissionGate permission="employee_management.create">
                    <Button type="button" variant="primary" size="md" onClick={openCreatePage}>
                      Add Employee
                    </Button>
                  </PermissionGate>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border bg-surface-muted/50 text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                      <th scope="col" className="whitespace-nowrap py-3.5 pl-6 pr-4">
                        Employee
                      </th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                        Role
                      </th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                        Floor
                      </th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                        Rooms
                      </th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                        Shift
                      </th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                        Contact
                      </th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                        Status
                      </th>
                      <th scope="col" className="whitespace-nowrap py-3.5 pl-4 pr-6 text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-body-md text-on-surface">
                    {paginatedEmployees.map((emp) => {
                      const roleLabel = resolveRoleLabel(emp.role);
                      const roleStyle = roleBadgeStyle(emp.role);
                      const shiftParts = parseShiftParts(resolveShiftLabel(emp.shift));
                      const floorChips = parseFloorList(emp.floor);
                      const isAllFloors = emp.floor.trim().toLowerCase() === "all floors";
                      const roomChips = parseRoomList(emp.rooms);
                      const isAllRooms = (emp.rooms ?? "").trim().toLowerCase() === "all rooms";
                      const isActive = emp.status === "active";
                      const isToggling = pendingStatusIds.has(emp.id);

                      return (
                        <tr
                          key={emp.id}
                          className="group hover:bg-surface/80 transition-colors"
                        >
                          {/* Employee */}
                          <td className="py-3.5 pl-6 pr-4 align-middle">
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-label text-xs font-semibold ${roleStyle.avatar}`}
                              >
                                {getInitials(emp.name)}
                              </span>
                              <div className="min-w-0">
                                <p className="font-label text-label-md text-on-surface truncate">
                                  {emp.name}
                                </p>
                                {!singleProperty && hotelFilterOptions.length > 1 ? (
                                  <p className="text-supporting-sm text-on-surface-muted truncate">
                                    {displayHotelName(emp.hotelName)}
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          </td>

                          {/* Role */}
                          <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${roleStyle.badge}`}
                            >
                              {roleLabel}
                            </span>
                          </td>

                          {/* Floor */}
                          <td className="px-4 py-3.5 align-middle">
                            {isAllFloors ? (
                              <span className="inline-flex items-center whitespace-nowrap rounded-control border border-border bg-surface-muted/60 px-2 py-0.5 text-xs font-medium text-on-surface">
                                All Floors
                              </span>
                            ) : floorChips.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1 max-w-[180px]">
                                {floorChips.slice(0, 3).map((fl) => (
                                  <span
                                    key={fl}
                                    className="inline-flex items-center whitespace-nowrap rounded-control border border-border bg-surface px-2 py-0.5 text-xs text-on-surface"
                                  >
                                    {fl}
                                  </span>
                                ))}
                                {floorChips.length > 3 ? (
                                  <span
                                    title={floorChips.slice(3).join(", ")}
                                    className="inline-flex items-center whitespace-nowrap rounded-control bg-surface-muted px-2 py-0.5 text-xs text-on-surface-muted"
                                  >
                                    +{floorChips.length - 3} more
                                  </span>
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-on-surface">{emp.floor}</span>
                            )}
                          </td>

                          {/* Rooms */}
                          <td className="px-4 py-3.5 align-middle">
                            {isAllRooms ? (
                              <span className="inline-flex items-center whitespace-nowrap rounded-control border border-border bg-surface-muted/60 px-2 py-0.5 text-xs font-medium text-on-surface">
                                All Rooms
                              </span>
                            ) : roomChips.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1 max-w-[160px]">
                                {roomChips.slice(0, 3).map((rm) => (
                                  <span
                                    key={rm}
                                    className="inline-flex items-center whitespace-nowrap rounded-control border border-border bg-surface px-2 py-0.5 text-xs tabular-nums text-on-surface"
                                  >
                                    {rm}
                                  </span>
                                ))}
                                {roomChips.length > 3 ? (
                                  <span
                                    title={roomChips.slice(3).join(", ")}
                                    className="inline-flex items-center whitespace-nowrap rounded-control bg-surface-muted px-2 py-0.5 text-xs text-on-surface-muted"
                                  >
                                    +{roomChips.length - 3} more
                                  </span>
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-xs text-on-surface-muted">—</span>
                            )}
                          </td>

                          {/* Shift */}
                          <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                            <p className="text-sm font-medium text-on-surface">
                              {shiftParts.name}
                            </p>
                            {shiftParts.hours ? (
                              <p className="text-xs text-on-surface-muted tabular-nums">
                                {shiftParts.hours}
                              </p>
                            ) : null}
                          </td>

                          {/* Contact (Phone + Email) */}
                          <td className="px-4 py-3.5 align-middle">
                            {emp.phone || emp.email ? (
                              <div className="flex flex-col gap-0.5 min-w-0 max-w-[200px]">
                                {emp.phone ? (
                                  <span className="inline-flex items-center gap-1.5 text-xs text-on-surface tabular-nums">
                                    <svg
                                      className="h-3.5 w-3.5 shrink-0 text-on-surface-muted"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      aria-hidden="true"
                                    >
                                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                                    </svg>
                                    <span className="truncate">
                                      {formatPhoneDisplay(emp.phone)}
                                    </span>
                                  </span>
                                ) : null}
                                {emp.email ? (
                                  <span
                                    title={emp.email}
                                    className="inline-flex items-center gap-1.5 text-xs text-on-surface-muted"
                                  >
                                    <svg
                                      className="h-3.5 w-3.5 shrink-0 text-on-surface-muted"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      aria-hidden="true"
                                    >
                                      <rect width="20" height="16" x="2" y="4" rx="2" />
                                      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                                    </svg>
                                    <span className="truncate">{emp.email}</span>
                                  </span>
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-xs text-on-surface-muted">—</span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                isActive
                                  ? "bg-success-container text-on-success-container"
                                  : "bg-surface-muted text-on-surface-muted"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isActive ? "bg-emerald-600" : "bg-on-surface-muted/60"
                                }`}
                                aria-hidden="true"
                              />
                              {isActive ? "Active" : "Inactive"}
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 pl-4 pr-6 align-middle whitespace-nowrap text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <PermissionGate permission="employee_management.update">
                                <button
                                  type="button"
                                  disabled={isToggling}
                                  onClick={() => void handleToggleStatus(emp)}
                                  aria-label={`${isActive ? "Deactivate" : "Activate"} ${emp.name}`}
                                  title={isActive ? "Mark Inactive" : "Mark Active"}
                                  className={`inline-flex h-8 items-center rounded-control border px-2.5 text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                                    isActive
                                      ? "border-border bg-surface-card text-on-surface-muted hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
                                      : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                  }`}
                                >
                                  {isToggling
                                    ? "Updating..."
                                    : isActive
                                      ? "Deactivate"
                                      : "Activate"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditPage(emp)}
                                  aria-label={`Edit ${emp.name}`}
                                  title="Edit employee"
                                  className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border bg-surface-card px-2.5 text-xs font-medium text-on-surface hover:border-primary/40 hover:bg-surface-muted transition-colors cursor-pointer"
                                >
                                  <svg
                                    className="h-3.5 w-3.5"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                                    <path d="m15 5 4 4" />
                                  </svg>
                                  Edit
                                </button>
                              </PermissionGate>
                              <PermissionGate permission="employee_management.delete">
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(emp)}
                                  aria-label={`Delete ${emp.name}`}
                                  title="Delete employee"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-control border border-transparent text-on-surface-muted hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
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
                                    <path d="M3 6h18" />
                                    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                                    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                                  </svg>
                                </button>
                              </PermissionGate>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-border bg-surface/40 px-gutter-lg py-3">
                <Pagination
                  page={safePage}
                  pageSize={pageSize}
                  totalItems={filteredEmployees.length}
                  onPageChange={setPage}
                  onPageSizeChange={(nextSize) => {
                    setPageSize(nextSize);
                    setPage(1);
                  }}
                  itemLabel="employees"
                />
              </div>
            </>
          )}
        </section>
      </main>

      {/* Delete Confirmation Modal */}
      {deleteTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-employee-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeleting) {
              setDeleteTarget(null);
            }
          }}
        >
          <div className="w-full max-w-md rounded-card border border-border bg-surface-card p-gutter-xl shadow-2xl flex flex-col gap-gutter-md">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 6h18" />
                  <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                </svg>
              </span>
              <div>
                <h2
                  id="delete-employee-title"
                  className="font-title text-section-title text-on-surface"
                >
                  Delete Employee
                </h2>
                <p className="mt-1 text-body-md text-on-surface-muted">
                  Are you sure you want to remove{" "}
                  <span className="font-label text-on-surface">{deleteTarget.name}</span>? This
                  action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm pt-2">
              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="md"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
              >
                {isDeleting ? "Deleting..." : "Delete"}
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
    </>
  );
}

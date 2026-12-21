"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { MultiSelect } from "@/components/ui/multi-select";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { buildFloorOptions, loadHotelGroundFloor } from "../room-inventory/room-inventory-data";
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

const ROOM_STATUS_META: Record<
  RoomOption["status"] | "inactive",
  { label: string; badgeClassName: string }
> = {
  available: {
    label: "Available",
    badgeClassName: "bg-emerald-50 text-emerald-700 border border-emerald-200/80",
  },
  reserved: {
    label: "Reserved",
    badgeClassName: "bg-indigo-50 text-indigo-700 border border-indigo-200/80",
  },
  occupied: {
    label: "Occupied",
    badgeClassName: "bg-blue-50 text-blue-700 border border-blue-200/80",
  },
  cleaning: {
    label: "Cleaning",
    badgeClassName: "bg-amber-50 text-amber-800 border border-amber-200/80",
  },
  maintenance: {
    label: "Maintenance",
    badgeClassName: "bg-red-50 text-red-700 border border-red-200/80",
  },
  inactive: {
    label: "Inactive",
    badgeClassName: "bg-surface-muted text-on-surface-muted border border-border",
  },
};

type DropdownOptionItem = {
  value: string;
  label: string;
};

type EmployeeFormValues = {
  hotelId: string;
  name: string;
  role: string;
  floor: string;
  rooms: string;
  shift: string;
  phone: string;
  email: string;
  status: "active" | "inactive";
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

const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function normalizeIndianMobileInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  return digits.slice(0, 10);
}

function validatePhoneField(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (!INDIAN_MOBILE_REGEX.test(trimmed)) {
    return "Enter a valid 10-digit mobile number starting with 6-9.";
  }
  return "";
}

function validateEmailField(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (!EMAIL_REGEX.test(trimmed)) {
    return "Enter a valid email address (e.g. name@domain.com).";
  }
  return "";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function normalizeFloorKey(floorValue: string): string {
  return (
    floorValue
      .split(/[•·]/)[0]
      ?.replace(/\(\d+\s*rooms?\)/i, "")
      .trim()
      .toLowerCase() ?? ""
  );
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
  initialRooms = [],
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

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeDto | null>(null);
  const [form, setForm] = useState<EmployeeFormValues>({
    hotelId: "",
    name: "",
    role: "",
    floor: "",
    rooms: "",
    shift: "",
    phone: "",
    email: "",
    status: "active",
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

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
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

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

  // Close modals on Escape
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (deleteTarget && !isDeleting) {
          setDeleteTarget(null);
        } else if (modalOpen && !isSaving) {
          setModalOpen(false);
        }
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [modalOpen, isSaving, deleteTarget, isDeleting]);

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

  const selectedFormOrg = useMemo(
    () => organizations.find((org) => org.id === form.hotelId) ?? null,
    [organizations, form.hotelId],
  );

  const floorOptions = useMemo(() => {
    const base = buildFloorOptions(
      selectedFormOrg?.totalFloors ?? 4,
      loadHotelGroundFloor(selectedFormOrg?.id),
    );
    const existing = parseFloorList(form.floor);
    const extras = existing.filter((fl) => !base.includes(fl));
    return [...extras, ...base];
  }, [selectedFormOrg?.totalFloors, selectedFormOrg?.id, form.floor]);

  const selectedFloors = useMemo(() => {
    if (form.floor.trim().toLowerCase() === "all floors") {
      return floorOptions;
    }
    return parseFloorList(form.floor);
  }, [form.floor, floorOptions]);

  const multiSelectFloorOptions = useMemo(
    () => floorOptions.map((fl) => ({ value: fl, label: fl })),
    [floorOptions],
  );

  const hasFloorSelected = form.floor.trim().length > 0;

  const availableRoomsForForm = useMemo(() => {
    if (!hasFloorSelected) return [];

    const hotelRooms = form.hotelId
      ? initialRooms.filter((r) => r.hotelId === form.hotelId)
      : initialRooms;

    const isAllFloorsSelected = form.floor.trim().toLowerCase() === "all floors";
    const selectedFloorKeys = new Set(
      parseFloorList(form.floor).map((fl) => normalizeFloorKey(fl)),
    );

    const matchingRooms = isAllFloorsSelected
      ? hotelRooms
      : hotelRooms.filter((r) => selectedFloorKeys.has(normalizeFloorKey(r.floor)));

    const byNumber = new Map<
      string,
      { value: string; label: string; badge: string; badgeClassName: string; filterGroup: string }
    >();
    for (const r of matchingRooms) {
      const num = r.roomNumber.trim();
      if (!num || byNumber.has(num)) continue;
      const statusKey: keyof typeof ROOM_STATUS_META = r.isActive ? r.status : "inactive";
      const meta = ROOM_STATUS_META[statusKey];
      byNumber.set(num, {
        value: num,
        label: r.floor ? `Room ${num} (${r.floor})` : `Room ${num}`,
        badge: meta.label,
        badgeClassName: meta.badgeClassName,
        filterGroup: statusKey,
      });
    }

    return Array.from(byNumber.values()).sort((a, b) =>
      a.value.localeCompare(b.value, undefined, { numeric: true }),
    );
  }, [initialRooms, form.hotelId, form.floor, hasFloorSelected]);

  const roomStatusFilterOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const opt of availableRoomsForForm) {
      counts.set(opt.filterGroup, (counts.get(opt.filterGroup) ?? 0) + 1);
    }
    const order: Array<keyof typeof ROOM_STATUS_META> = [
      "available",
      "occupied",
      "reserved",
      "cleaning",
      "maintenance",
      "inactive",
    ];
    return order
      .filter((key) => (counts.get(key) ?? 0) > 0)
      .map((key) => ({
        value: key,
        label: `${ROOM_STATUS_META[key].label} (${counts.get(key)})`,
      }));
  }, [availableRoomsForForm]);

  const selectedRooms = useMemo(() => {
    if (form.rooms.trim().toLowerCase() === "all rooms") {
      return availableRoomsForForm.map((opt) => opt.value);
    }
    return parseRoomList(form.rooms);
  }, [form.rooms, availableRoomsForForm]);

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

  function openCreateModal() {
    const targetHotelId = hotelFilter !== "all" ? hotelFilter : defaultHotelId;
    setEditingEmployee(null);
    setForm({
      hotelId: targetHotelId,
      name: "",
      role: "",
      floor: "",
      rooms: "",
      shift: "",
      phone: "",
      email: "",
      status: "active",
    });
    setFormErrors({});
    setModalOpen(true);
  }

  function openEditModal(emp: EmployeeDto) {
    setEditingEmployee(emp);
    setForm({
      hotelId: emp.hotelId,
      name: emp.name,
      role: emp.role,
      floor: emp.floor,
      rooms: emp.rooms ?? "",
      shift: emp.shift,
      phone: emp.phone ? normalizeIndianMobileInput(emp.phone) : "",
      email: emp.email ?? "",
      status: emp.status,
    });
    setFormErrors({});
    setModalOpen(true);
  }

  function validateForm(values: EmployeeFormValues): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!values.hotelId) errors.hotelId = "Please select a property.";
    if (!values.name.trim()) errors.name = "Employee name is required.";
    if (!values.role.trim()) errors.role = "Role is required.";
    if (!values.floor.trim()) errors.floor = "Floor is required.";
    if (!values.shift.trim()) errors.shift = "Shift is required.";

    const phoneErr = validatePhoneField(values.phone);
    if (phoneErr) errors.phone = phoneErr;

    const emailErr = validateEmailField(values.email);
    if (emailErr) errors.email = emailErr;

    return errors;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    const errors = validateForm(form);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSaving(true);
    try {
      const isEditing = Boolean(editingEmployee);
      const url = isEditing
        ? `/api/employees/${encodeURIComponent(editingEmployee!.id)}`
        : "/api/employees";
      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: form.hotelId,
          name: form.name.trim(),
          role: form.role.trim(),
          floor: form.floor.trim(),
          rooms: form.rooms.trim() || null,
          shift: form.shift.trim(),
          phone: form.phone.trim() || null,
          email: form.email.trim() || null,
          status: form.status,
        }),
      });

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      await readApiData<{ employee: EmployeeDto }>(
        response,
        isEditing ? "Unable to update employee." : "Unable to create employee.",
      );

      setModalOpen(false);
      await loadEmployees();
      showToast(isEditing ? "Employee updated successfully." : "Employee created successfully.");
    } catch (error) {
      showToast(getErrorMessage(error, "Unable to save employee."), "error");
    } finally {
      setIsSaving(false);
    }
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

  // Include current editing role/shift even if deactivated in dropdown settings
  const modalRoleOptions = useMemo(() => {
    if (
      form.role &&
      !roleOptions.some((opt) => opt.value === form.role || opt.label === form.role)
    ) {
      return [{ value: form.role, label: form.role }, ...roleOptions];
    }
    return roleOptions;
  }, [roleOptions, form.role]);

  const modalShiftOptions = useMemo(() => {
    if (
      form.shift &&
      !shiftOptions.some((opt) => opt.value === form.shift || opt.label === form.shift)
    ) {
      return [{ value: form.shift, label: form.shift }, ...shiftOptions];
    }
    return shiftOptions;
  }, [shiftOptions, form.shift]);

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
                onClick={openCreateModal}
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
                    <Button type="button" variant="primary" size="md" onClick={openCreateModal}>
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
                                  onClick={() => openEditModal(emp)}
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

      {/* Add / Edit Employee Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="employee-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSaving) {
              setModalOpen(false);
            }
          }}
        >
          <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-card border border-border bg-surface-card shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-border px-gutter-xl py-4 shrink-0">
              <div>
                <h2
                  id="employee-modal-title"
                  className="font-title text-section-title text-on-surface"
                >
                  {editingEmployee ? "Edit Employee" : "Add Employee"}
                </h2>
                <p className="text-supporting-sm text-on-surface-muted mt-0.5">
                  {editingEmployee
                    ? "Update role, floor coverage, shift, or contact details."
                    : "Create a new staff profile with role, floor, and shift assignment."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isSaving && setModalOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface cursor-pointer"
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

            {/* Modal Form */}
            <form
              onSubmit={handleSubmit}
              className="flex flex-col flex-1 min-h-0"
              noValidate
            >
              <div className="flex-1 overflow-y-auto p-gutter-xl flex flex-col gap-gutter-lg">
                {/* Section 1: Staff Details */}
                <div className="flex flex-col gap-gutter-md">
                  <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                    Staff Details
                  </p>

                  {/* Property / Hotel */}
                  {singleProperty ? (
                    <div className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-on-surface">
                        Property <span className="text-error">*</span>
                      </span>
                      <div
                        id="employee-hotel"
                        className="flex h-10 w-full items-center gap-2 rounded-control border border-border bg-surface-muted/50 px-3 text-body-md text-on-surface"
                      >
                        <span className="h-2 w-2 rounded-full bg-primary shrink-0" aria-hidden="true" />
                        <span className="truncate">{displayHotelName(singleProperty.name)}</span>
                      </div>
                    </div>
                  ) : organizations.length > 1 ? (
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="employee-hotel"
                        className="font-label text-label-md text-on-surface"
                      >
                        Property <span className="text-error">*</span>
                      </label>
                      <Select
                        id="employee-hotel"
                        value={form.hotelId}
                        onChange={(e) => {
                          setForm((prev) => ({
                            ...prev,
                            hotelId: e.target.value,
                            floor: "",
                            rooms: "",
                          }));
                          if (formErrors.hotelId) {
                            setFormErrors((prev) => ({ ...prev, hotelId: "" }));
                          }
                        }}
                        wrapperClassName="relative w-full"
                        className="h-10 w-full rounded-control border border-border bg-surface-card px-3 pr-8 text-body-md text-on-surface"
                      >
                        <option value="">Select property</option>
                        {organizations.map((org) => (
                          <option key={org.id} value={org.id}>
                            {displayHotelName(org.name)}
                          </option>
                        ))}
                      </Select>
                      {formErrors.hotelId ? (
                        <p role="alert" className="text-supporting-sm text-error">
                          {formErrors.hotelId}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Name */}
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="employee-name"
                      className="font-label text-label-md text-on-surface"
                    >
                      Name <span className="text-error">*</span>
                    </label>
                    <input
                      id="employee-name"
                      type="text"
                      value={form.name}
                      onChange={(e) => {
                        const next = e.target.value;
                        setForm((prev) => ({ ...prev, name: next }));
                        if (formErrors.name && next.trim()) {
                          setFormErrors((prev) => ({ ...prev, name: "" }));
                        }
                      }}
                      onBlur={() => {
                        if (!form.name.trim()) {
                          setFormErrors((prev) => ({
                            ...prev,
                            name: "Employee name is required.",
                          }));
                        }
                      }}
                      placeholder="Enter employee full name"
                      maxLength={120}
                      aria-invalid={Boolean(formErrors.name)}
                      className={`h-10 w-full rounded-control border bg-surface-card px-3 text-body-md text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:ring-2 ${
                        formErrors.name
                          ? "border-error focus:border-error focus:ring-error/20"
                          : "border-border focus:border-primary focus:ring-primary/20"
                      }`}
                    />
                    {formErrors.name ? (
                      <p role="alert" className="text-supporting-sm text-error">
                        {formErrors.name}
                      </p>
                    ) : null}
                  </div>

                  {/* Role & Floor */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="employee-role"
                          className="font-label text-label-md text-on-surface"
                        >
                          Role <span className="text-error">*</span>
                        </label>
                        <Link
                          href="/dashboard/dropdown-settings"
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          Manage roles
                        </Link>
                      </div>
                      <Select
                        id="employee-role"
                        value={form.role}
                        onChange={(e) => {
                          setForm((prev) => ({ ...prev, role: e.target.value }));
                          if (formErrors.role && e.target.value) {
                            setFormErrors((prev) => ({ ...prev, role: "" }));
                          }
                        }}
                        wrapperClassName="relative w-full"
                        className="h-10 w-full rounded-control border border-border bg-surface-card px-3 pr-8 text-body-md text-on-surface"
                      >
                        <option value="">Select role</option>
                        {modalRoleOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </Select>
                      {formErrors.role ? (
                        <p role="alert" className="text-supporting-sm text-error">
                          {formErrors.role}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="employee-floor"
                        className="font-label text-label-md text-on-surface"
                      >
                        Floor <span className="text-error">*</span>
                      </label>
                      <MultiSelect
                        id="employee-floor"
                        aria-label="Floor"
                        options={multiSelectFloorOptions}
                        selectedValues={selectedFloors}
                        placeholder="Select floor"
                        allLabel="All Floors"
                        showAllOption
                        onChange={(nextValues) => {
                          const nextFloor =
                            nextValues.length === 0
                              ? ""
                              : floorOptions.length > 0 &&
                                  floorOptions.every((fl) => nextValues.includes(fl))
                                ? "All Floors"
                                : nextValues.join(", ");
                          setForm((prev) => {
                            if (!nextFloor) {
                              return { ...prev, floor: "", rooms: "" };
                            }
                            if (nextFloor === "All Floors") {
                              return { ...prev, floor: nextFloor };
                            }
                            const nextFloorKeys = new Set(
                              nextValues.map((fl) => normalizeFloorKey(fl)),
                            );
                            const validRoomNums = new Set(
                              initialRooms
                                .filter(
                                  (r) =>
                                    (!prev.hotelId || r.hotelId === prev.hotelId) &&
                                    nextFloorKeys.has(normalizeFloorKey(r.floor)),
                                )
                                .map((r) => r.roomNumber.trim()),
                            );
                            const keptRooms =
                              prev.rooms.trim().toLowerCase() === "all rooms"
                                ? []
                                : parseRoomList(prev.rooms).filter((num) =>
                                    validRoomNums.has(num),
                                  );
                            return {
                              ...prev,
                              floor: nextFloor,
                              rooms: keptRooms.join(", "),
                            };
                          });
                          if (formErrors.floor && nextFloor) {
                            setFormErrors((prev) => ({ ...prev, floor: "" }));
                          }
                        }}
                      />
                      {formErrors.floor ? (
                        <p role="alert" className="text-supporting-sm text-error">
                          {formErrors.floor}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* Rooms (Optional) & Shift */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="employee-rooms"
                        className="font-label text-label-md text-on-surface"
                      >
                        Rooms{" "}
                        <span className="text-supporting-sm font-normal text-on-surface-muted">
                          (Optional)
                        </span>
                      </label>
                      <MultiSelect
                        id="employee-rooms"
                        aria-label="Rooms"
                        options={availableRoomsForForm}
                        selectedValues={selectedRooms}
                        placeholder={
                          !hasFloorSelected
                            ? "Select floor first"
                            : availableRoomsForForm.length > 0
                              ? "Select rooms (optional)"
                              : "No rooms on selected floor(s)"
                        }
                        allLabel="All Rooms"
                        showAllOption
                        searchable
                        searchPlaceholder="Search room or status..."
                        filterOptions={roomStatusFilterOptions}
                        disabled={!hasFloorSelected || availableRoomsForForm.length === 0}
                        onChange={(nextValues) => {
                          const nextRooms =
                            nextValues.length === 0
                              ? ""
                              : availableRoomsForForm.length > 0 &&
                                  availableRoomsForForm.every((opt) =>
                                    nextValues.includes(opt.value),
                                  )
                                ? "All Rooms"
                                : nextValues.join(", ");
                          setForm((prev) => ({ ...prev, rooms: nextRooms }));
                        }}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="employee-shift"
                        className="font-label text-label-md text-on-surface"
                      >
                        Shift <span className="text-error">*</span>
                      </label>
                      <Select
                        id="employee-shift"
                        value={form.shift}
                        onChange={(e) => {
                          setForm((prev) => ({ ...prev, shift: e.target.value }));
                          if (formErrors.shift && e.target.value) {
                            setFormErrors((prev) => ({ ...prev, shift: "" }));
                          }
                        }}
                        wrapperClassName="relative w-full"
                        className="h-10 w-full rounded-control border border-border bg-surface-card px-3 pr-8 text-body-md text-on-surface"
                      >
                        <option value="">Select shift</option>
                        {modalShiftOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </Select>
                      {formErrors.shift ? (
                        <p role="alert" className="text-supporting-sm text-error">
                          {formErrors.shift}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* Status (Edit mode) */}
                  {editingEmployee ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                      <div className="flex flex-col gap-1.5">
                        <label
                          htmlFor="employee-status"
                          className="font-label text-label-md text-on-surface"
                        >
                          Status
                        </label>
                        <Select
                          id="employee-status"
                          value={form.status}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              status: e.target.value as "active" | "inactive",
                            }))
                          }
                          wrapperClassName="relative w-full"
                          className="h-10 w-full rounded-control border border-border bg-surface-card px-3 pr-8 text-body-md text-on-surface"
                        >
                          <option value="active">Active</option>
                          <option value="inactive">Inactive</option>
                        </Select>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Section 2: Contact Information */}
                <div className="pt-gutter-md border-t border-border flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                      Contact Information
                    </p>
                    <span className="text-xs text-on-surface-muted">Optional</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="employee-phone"
                        className="font-label text-label-md text-on-surface"
                      >
                        Phone Number
                      </label>
                      <input
                        id="employee-phone"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={form.phone}
                        onChange={(e) => {
                          const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 10);
                          setForm((prev) => ({ ...prev, phone: digitsOnly }));
                          if (formErrors.phone) {
                            setFormErrors((prev) => ({
                              ...prev,
                              phone: validatePhoneField(digitsOnly),
                            }));
                          }
                        }}
                        onBlur={() =>
                          setFormErrors((prev) => ({
                            ...prev,
                            phone: validatePhoneField(form.phone),
                          }))
                        }
                        placeholder="Enter 10-digit mobile number"
                        aria-invalid={Boolean(formErrors.phone)}
                        className={`h-10 w-full rounded-control border bg-surface-card px-3 text-body-md tabular-nums text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:ring-2 ${
                          formErrors.phone
                            ? "border-error focus:border-error focus:ring-error/20"
                            : "border-border focus:border-primary focus:ring-primary/20"
                        }`}
                      />
                      {formErrors.phone ? (
                        <p role="alert" className="text-supporting-sm text-error">
                          {formErrors.phone}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="employee-email"
                        className="font-label text-label-md text-on-surface"
                      >
                        Email
                      </label>
                      <input
                        id="employee-email"
                        type="email"
                        value={form.email}
                        onChange={(e) => {
                          const next = e.target.value;
                          setForm((prev) => ({ ...prev, email: next }));
                          if (formErrors.email) {
                            setFormErrors((prev) => ({
                              ...prev,
                              email: validateEmailField(next),
                            }));
                          }
                        }}
                        onBlur={() =>
                          setFormErrors((prev) => ({
                            ...prev,
                            email: validateEmailField(form.email),
                          }))
                        }
                        placeholder="Enter email address"
                        maxLength={255}
                        aria-invalid={Boolean(formErrors.email)}
                        className={`h-10 w-full rounded-control border bg-surface-card px-3 text-body-md text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:ring-2 ${
                          formErrors.email
                            ? "border-error focus:border-error focus:ring-error/20"
                            : "border-border focus:border-primary focus:ring-primary/20"
                        }`}
                      />
                      {formErrors.email ? (
                        <p role="alert" className="text-supporting-sm text-error">
                          {formErrors.email}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-end gap-gutter-sm border-t border-border bg-surface/50 px-gutter-xl py-3.5 shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={isSaving}
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="md" disabled={isSaving}>
                  {isSaving
                    ? "Saving..."
                    : editingEmployee
                      ? "Save Changes"
                      : "Create Employee"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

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

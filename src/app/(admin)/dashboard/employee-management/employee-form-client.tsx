"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { MultiSelect } from "@/components/ui/multi-select";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { getRouteState } from "@/lib/navigation/clean-route-state";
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
  if (!trimmed) return "Phone number is required.";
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

function normalizeFloorKey(floorValue: string): string {
  return (
    floorValue
      .split(/[•·]/)[0]
      ?.replace(/\(\d+\s*rooms?\)/i, "")
      .trim()
      .toLowerCase() ?? ""
  );
}

function parseFloorList(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseRoomList(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export const EMPLOYEE_FLASH_TOAST_KEY = "vconvention.employeeManagement.flashToast";

export function EmployeeFormClient({
  mode,
  initialHotels,
  initialRooms,
}: {
  mode: "create" | "edit";
  initialHotels: OrganizationOption[];
  initialRooms: RoomOption[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id") ?? "";
  const queryHotelId = searchParams.get("hotelId") ?? "";

  const isEditMode = mode === "edit";

  const [organizations] = useState<OrganizationOption[]>(initialHotels);
  const singleProperty = organizations.length === 1 ? organizations[0] : null;
  const defaultHotelId = useMemo(
    () => pickDefaultVConventionHotelId(organizations) ?? organizations[0]?.id ?? "",
    [organizations],
  );

  const [roleOptions, setRoleOptions] = useState<DropdownOptionItem[]>(DEFAULT_ROLE_OPTIONS);
  const [shiftOptions, setShiftOptions] = useState<DropdownOptionItem[]>(DEFAULT_SHIFT_OPTIONS);

  const [employeeId, setEmployeeId] = useState<string>("");
  const [loadingEmployee, setLoadingEmployee] = useState<boolean>(isEditMode);
  const [loadError, setLoadError] = useState<string>("");

  const [form, setForm] = useState<EmployeeFormValues>(() => ({
    hotelId: queryHotelId || defaultHotelId,
    name: "",
    role: "",
    floor: "",
    rooms: "",
    shift: "",
    phone: "",
    email: "",
    status: "active",
  }));
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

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

  useEffect(() => {
    let active = true;

    async function loadDropdownOptions(
      key: string,
      setter: (items: DropdownOptionItem[]) => void,
    ) {
      try {
        const response = await fetch(
          `/api/dropdown-settings?key=${encodeURIComponent(key)}&activeOnly=true`,
          { credentials: "same-origin", cache: "no-store" },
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
          if (valid.length > 0) setter(valid);
        }
      } catch {
        // Keep defaults
      }
    }

    void loadDropdownOptions("employee_role", setRoleOptions);
    void loadDropdownOptions("shift_window", setShiftOptions);

    if (!isEditMode) {
      const state = getRouteState<{ hotelId?: string }>("employee-management");
      const preferredHotel = queryHotelId || state.hotelId || defaultHotelId;
      let initTimer: ReturnType<typeof setTimeout> | null = null;
      if (preferredHotel && organizations.some((o) => o.id === preferredHotel)) {
        initTimer = setTimeout(() => {
          if (!active) return;
          setForm((prev) => ({ ...prev, hotelId: preferredHotel }));
        }, 0);
      }
      return () => {
        active = false;
        if (initTimer) clearTimeout(initTimer);
      };
    }

    const state = getRouteState<{ id?: string }>("employee-management");
    const targetId = queryId || state.id || "";
    if (!targetId) {
      const missingTimer = setTimeout(() => {
        if (!active) return;
        setLoadError("No employee selected to edit.");
        setLoadingEmployee(false);
      }, 0);
      return () => {
        active = false;
        clearTimeout(missingTimer);
      };
    }

    async function loadEmployee() {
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
          "Unable to load employee details.",
        );
        const matched = (data.employees ?? []).find((e) => e.id === targetId);
        if (!active) return;
        if (!matched) {
          setLoadError("Employee record not found or you do not have access.");
          return;
        }
        setEmployeeId(matched.id);
        setForm({
          hotelId: matched.hotelId,
          name: matched.name,
          role: matched.role,
          floor: matched.floor,
          rooms: matched.rooms ?? "",
          shift: matched.shift,
          phone: matched.phone ? normalizeIndianMobileInput(matched.phone) : "",
          email: matched.email ?? "",
          status: matched.status,
        });
      } catch (err) {
        if (active) {
          setLoadError(getErrorMessage(err, "Unable to load employee details."));
        }
      } finally {
        if (active) setLoadingEmployee(false);
      }
    }

    void loadEmployee();
    return () => {
      active = false;
    };
  }, [defaultHotelId, isEditMode, organizations, queryHotelId, queryId, router]);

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

  const modalRoleOptions = useMemo(() => {
    if (!form.role || roleOptions.some((r) => r.value === form.role)) {
      return roleOptions;
    }
    return [{ value: form.role, label: form.role }, ...roleOptions];
  }, [form.role, roleOptions]);

  const modalShiftOptions = useMemo(() => {
    if (!form.shift || shiftOptions.some((s) => s.value === form.shift)) {
      return shiftOptions;
    }
    return [{ value: form.shift, label: form.shift }, ...shiftOptions];
  }, [form.shift, shiftOptions]);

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
    if (isSaving || loadingEmployee) return;

    const errors = validateForm(form);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSaving(true);
    try {
      const url = isEditMode
        ? `/api/employees/${encodeURIComponent(employeeId)}`
        : "/api/employees";
      const response = await fetch(url, {
        method: isEditMode ? "PUT" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: form.hotelId,
          name: form.name.trim(),
          role: form.role.trim(),
          floor: form.floor.trim(),
          rooms: form.rooms.trim() || null,
          shift: form.shift.trim(),
          phone: form.phone.trim(),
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
        isEditMode ? "Unable to update employee." : "Unable to create employee.",
      );

      const message = isEditMode
        ? "Employee updated successfully."
        : "Employee created successfully.";
      try {
        window.sessionStorage.setItem(EMPLOYEE_FLASH_TOAST_KEY, message);
      } catch {
        // Ignore storage restrictions
      }
      router.replace("/dashboard/employee-management");
    } catch (error) {
      showToast(getErrorMessage(error, "Unable to save employee."), "error");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="flex-1 min-w-0 p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg sm:gap-gutter-xl w-full">
      <div className="sticky top-16 z-10 -mx-gutter-lg -mt-gutter-lg sm:-mx-gutter-xl sm:-mt-gutter-xl flex flex-col gap-gutter-sm border-b border-border bg-surface/95 px-gutter-lg sm:px-gutter-xl py-gutter-md backdrop-blur-sm">
        <button
          type="button"
          onClick={() => router.push("/dashboard/employee-management")}
          className="inline-flex items-center gap-gutter-xs text-on-surface-muted hover:text-primary w-fit cursor-pointer"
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
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          <span className="font-label text-label-md">Back to Employee Management</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs min-w-0">
            <h1 className="font-title text-page-title text-on-surface">
              {isEditMode ? "Edit Employee" : "Add Employee"}
            </h1>
            <p className="font-body text-body-md text-on-surface-muted">
              {isEditMode
                ? "Update role, floor coverage, shift, or contact details."
                : "Create a new staff profile with role, floor, and shift assignment."}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-gutter-sm shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isSaving}
              onClick={() => router.push("/dashboard/employee-management")}
            >
              Cancel
            </Button>
            {!loadError && !loadingEmployee ? (
              <Button
                type="submit"
                form="employee-page-form"
                variant="primary"
                size="md"
                disabled={isSaving}
              >
                {isSaving
                  ? "Saving..."
                  : isEditMode
                    ? "Save Changes"
                    : "Create Employee"}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {loadingEmployee ? (
        <section className="bg-surface-card border border-border rounded-card p-gutter-xl">
          <p className="font-body text-body-md text-on-surface-muted">
            Loading employee details...
          </p>
        </section>
      ) : loadError ? (
        <section
          role="alert"
          className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-md"
        >
          <p className="font-body text-body-md text-error">{loadError}</p>
          <div>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => router.push("/dashboard/employee-management")}
            >
              Return to Employee Management
            </Button>
          </div>
        </section>
      ) : (
        <form
          id="employee-page-form"
          onSubmit={handleSubmit}
          noValidate
          className="bg-surface-card border border-border rounded-card p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-xl w-full"
        >
          <section className="flex flex-col gap-gutter-md">
            <div className="pb-gutter-md border-b border-border">
              <h2 className="font-section text-section-heading text-on-surface">
                Staff Details
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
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

              {isEditMode ? (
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
              ) : null}
            </div>
          </section>

          <section className="pt-gutter-md border-t border-border flex flex-col gap-gutter-md">
            <h2 className="font-section text-section-heading text-on-surface">
              Contact Information
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="employee-phone"
                  className="font-label text-label-md text-on-surface"
                >
                  Phone Number <span className="text-error">*</span>
                </label>
                <input
                  id="employee-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  aria-required="true"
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
          </section>
        </form>
      )}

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

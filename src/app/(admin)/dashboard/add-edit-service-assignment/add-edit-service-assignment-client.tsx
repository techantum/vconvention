"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { MultiSelect } from "@/components/ui/multi-select";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { buildFloorOptions } from "../room-inventory/room-inventory-data";
import { getErrorMessage, readApiData } from "../user-management-api";

type AddEditServiceAssignmentClientProps = {
  assignmentId?: string;
  companyName: string;
  logoUrl: string | null;
  userName?: string | null;
  fixedMode?: "add" | "edit";
};

type OrganizationOption = {
  id: string;
  name: string;
  totalFloors?: number | null;
};

type ServiceAssignment = {
  id: string;
  hotelId: string;
  hotelName: string;
  managerName: string;
  role: string;
  floor: string;
  shift: "morning" | "evening" | "night";
  escalationContact: string | null;
  onDuty: boolean;
};

type ShiftValue = "morning" | "evening" | "night";

type AssignmentFormValues = {
  managerName: string;
  role: string;
  hotelId: string;
  floor: string;
  shift: "" | ShiftValue;
  escalationContact: string;
  onDuty: boolean;
};

const EMPTY_FORM: AssignmentFormValues = {
  managerName: "",
  role: "",
  hotelId: "",
  floor: "",
  shift: "",
  escalationContact: "",
  onDuty: true,
};

const DEFAULT_SHIFT_OPTIONS: Array<{ value: ShiftValue; label: string }> = [
  { value: "morning", label: "Morning Shift (07:00 – 15:00)" },
  { value: "evening", label: "Evening Shift (15:00 – 23:00)" },
  { value: "night", label: "Night Shift (23:00 – 07:00)" },
];

function isValidShiftValue(val: string): val is ShiftValue {
  return val === "morning" || val === "evening" || val === "night";
}

const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

function normalizeIndianMobileInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  return digits.slice(0, 10);
}

function validateIndianMobile(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (!INDIAN_MOBILE_REGEX.test(trimmed)) {
    return "Enter a valid 10-digit Indian mobile number starting with 6-9.";
  }
  return "";
}

function cleanLegacyFloor(floor: string): string {
  const trimmed = floor.trim();
  if (trimmed.toLowerCase() === "all floors") return "All Floors";
  const base = trimmed.split(/[•·]/)[0]?.replace(/\(\d+\s*rooms?\)/i, "").trim();
  return base || trimmed;
}

function parseFloorList(floorValue: string): string[] {
  const trimmed = floorValue.trim();
  if (!trimmed || trimmed.toLowerCase() === "all floors") return [];
  return Array.from(
    new Set(
      trimmed
        .split(",")
        .map((part) => cleanLegacyFloor(part))
        .filter((part) => part.length > 0 && part.toLowerCase() !== "all floors"),
    ),
  );
}

export function AddEditServiceAssignmentClient({
  assignmentId,
  companyName,
  logoUrl,
  userName,
  fixedMode,
}: AddEditServiceAssignmentClientProps) {
  const router = useRouter();
  const [isNew, setIsNew] = useState(
    fixedMode ? fixedMode === "add" : !assignmentId,
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [form, setForm] = useState<AssignmentFormValues>({ ...EMPTY_FORM });
  const [savedAssignment, setSavedAssignment] = useState<ServiceAssignment | null>(null);
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [organizationsLoading, setOrganizationsLoading] = useState(true);
  const [organizationError, setOrganizationError] = useState("");
  const [shiftOptions, setShiftOptions] = useState<Array<{ value: ShiftValue; label: string }>>(
    DEFAULT_SHIFT_OPTIONS,
  );
  const [assignmentLoading, setAssignmentLoading] = useState(Boolean(assignmentId));
  const [assignmentError, setAssignmentError] = useState("");
  const [escalationError, setEscalationError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; variant: "success" | "error" } | null>(
    null,
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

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

  const selectedOrg = useMemo(
    () => organizations.find((org) => org.id === form.hotelId) ?? null,
    [organizations, form.hotelId],
  );

  const floorOptions = useMemo(() => {
    const base = buildFloorOptions(selectedOrg?.totalFloors);
    const existing = parseFloorList(form.floor);
    const extras = existing.filter((fl) => !base.includes(fl));
    return [...extras, ...base];
  }, [selectedOrg?.totalFloors, form.floor]);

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
  const initials =
    userName
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "SA";

  function setFormValue<Key extends keyof AssignmentFormValues>(
    key: Key,
    value: AssignmentFormValues[Key],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const applyAssignment = useCallback((assignment: ServiceAssignment) => {
    setEscalationError("");
    setForm({
      managerName: assignment.managerName,
      role: assignment.role,
      hotelId: assignment.hotelId,
      floor:
        assignment.floor.trim().toLowerCase() === "all floors"
          ? "All Floors"
          : parseFloorList(assignment.floor).join(", "),
      shift: assignment.shift,
      escalationContact: assignment.escalationContact
        ? normalizeIndianMobileInput(assignment.escalationContact)
        : "",
      onDuty: assignment.onDuty,
    });
  }, []);

  function selectAssignmentMode(newMode: boolean) {
    setIsNew(newMode);
    if (newMode) {
      setAssignmentError("");
      setForm({ ...EMPTY_FORM });
      return;
    }
    if (savedAssignment) {
      applyAssignment(savedAssignment);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    if (
      !form.managerName.trim() ||
      !form.role.trim() ||
      !form.hotelId ||
      !form.floor.trim() ||
      !form.shift
    ) {
      showToast("Please fill in all required fields.", "error");
      return;
    }
    const mobileErr = validateIndianMobile(form.escalationContact);
    setEscalationError(mobileErr);
    if (mobileErr) {
      showToast(mobileErr, "error");
      return;
    }

    setIsSaving(true);

    try {
      const response = await fetch(
        isNew
          ? "/api/service-assignments"
          : `/api/service-assignments/${encodeURIComponent(assignmentId ?? "")}`,
        {
          method: isNew ? "POST" : "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId: form.hotelId,
            managerName: form.managerName.trim(),
            role: form.role.trim(),
            floor:
              form.floor.trim().toLowerCase() === "all floors"
                ? "All Floors"
                : parseFloorList(form.floor).join(", "),
            shift: form.shift,
            escalationContact: form.escalationContact.trim() || null,
            onDuty: form.onDuty,
          }),
        },
      );
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      await readApiData<{ assignment: ServiceAssignment }>(
        response,
        "Unable to save the service assignment.",
      );
      router.push("/dashboard/service-manager-assignments");
    } catch (error) {
      showToast(getErrorMessage(error, "Unable to save the service assignment."), "error");
    } finally {
      setIsSaving(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function loadOrganizations() {
      setOrganizationsLoading(true);
      setOrganizationError("");
      try {
        const response = await fetch("/api/hotels?status=active", {
          credentials: "same-origin",
        });
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await readApiData<{ hotels: OrganizationOption[] }>(
          response,
          "Unable to load organisation options.",
        );
        if (!Array.isArray(data.hotels)) {
          throw new Error("Organisation options could not be loaded.");
        }
        if (active) {
          setOrganizations(data.hotels);
        }
      } catch (error) {
        if (active) {
          setOrganizationError(getErrorMessage(error, "Unable to load organisation options."));
        }
      } finally {
        if (active) {
          setOrganizationsLoading(false);
        }
      }
    }

    void loadOrganizations();

    fetch("/api/dropdown-settings?key=shift_window&activeOnly=true", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          body: {
            ok?: boolean;
            data?: { options?: Array<{ label?: string; value?: string }> };
          } | null,
        ) => {
          if (!active || !body?.ok || !Array.isArray(body.data?.options)) return;
          const valid = body.data.options
            .filter(
              (opt): opt is { label: string; value: ShiftValue } =>
                typeof opt.label === "string" &&
                opt.label.trim().length > 0 &&
                typeof opt.value === "string" &&
                isValidShiftValue(opt.value),
            )
            .map((opt) => ({ value: opt.value, label: opt.label.trim() }));
          if (valid.length > 0) {
            setShiftOptions(valid);
          }
        },
      )
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    const id = assignmentId ?? "";
    if (!id) return;

    let active = true;
    async function loadAssignment() {
      setAssignmentLoading(true);
      setAssignmentError("");
      try {
        const response = await fetch(`/api/service-assignments/${encodeURIComponent(id)}`, {
          credentials: "same-origin",
        });
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await readApiData<{ assignment: ServiceAssignment }>(
          response,
          "Unable to load this service assignment.",
        );
        if (active) {
          setSavedAssignment(data.assignment);
          applyAssignment(data.assignment);
        }
      } catch (error) {
        if (active) {
          setAssignmentError(getErrorMessage(error, "Unable to load this service assignment."));
        }
      } finally {
        if (active) {
          setAssignmentLoading(false);
        }
      }
    }

    void loadAssignment();
    return () => {
      active = false;
    };
  }, [applyAssignment, assignmentId, router]);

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

  return (
    <div className="min-h-screen flex bg-surface overflow-x-clip">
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
            className="inline-flex items-center justify-center w-10 h-10 rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface transition-colors cursor-pointer lg:hidden"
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
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  setNotificationsOpen((open) => !open);
                  setProfileOpen(false);
                }}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-control bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface transition-colors cursor-pointer"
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
              </button>
              {notificationsOpen ? (
                <div className="absolute right-0 mt-gutter-sm w-72 bg-surface-card border border-border rounded-card shadow-sm z-30 overflow-hidden">
                  <div className="px-gutter-lg py-gutter-md border-b border-border flex items-center justify-between">
                    <span className="font-label text-label-md text-on-surface">Notifications</span>
                  </div>
                  <div className="px-gutter-lg py-gutter-md text-supporting-sm text-on-surface-muted">
                    No new notifications.
                  </div>
                </div>
              ) : null}
            </div>
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                aria-label="User profile menu"
                aria-expanded={profileOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  setProfileOpen((open) => !open);
                  setNotificationsOpen(false);
                }}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary-container text-primary border border-border hover:opacity-90 transition-opacity cursor-pointer"
              >
                <span className="font-label text-label-md">{initials}</span>
              </button>
              {profileOpen ? (
                <div className="absolute right-0 mt-gutter-sm w-48 bg-surface-card border border-border rounded-card shadow-sm py-gutter-xs z-30">
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="w-full text-left px-gutter-lg py-gutter-sm text-on-error-container hover:bg-error-container transition-colors cursor-pointer"
                  >
                    Log out
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="flex-1 w-full p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-xl">
          <div className="sticky top-16 z-10 -mx-gutter-lg sm:-mx-gutter-xl -mt-gutter-lg sm:-mt-gutter-xl border-b border-border bg-surface/95 backdrop-blur-sm px-gutter-lg sm:px-gutter-xl py-gutter-md flex flex-col gap-gutter-sm">
            <Link
              href="/dashboard/service-manager-assignments"
              prefetch={false}
              className="group inline-flex items-center gap-gutter-xs text-on-surface-muted hover:text-primary transition-colors duration-200 w-fit"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5"
                aria-hidden="true"
              >
                <path d="m12 19-7-7 7-7M5 12h14" />
              </svg>
              <span className="font-label text-label-md">Back to Service Manager Assignments</span>
            </Link>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-title text-page-title text-on-surface">
                  {isNew ? "Add Service Assignment" : "Edit Service Assignment"}
                </h1>
                <p className="text-body-md text-on-surface-muted">
                  {isNew
                    ? "Assign a service manager to an organisation, floor, and shift schedule."
                    : "Update floor responsibility, shift schedule, and duty status."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
                {!fixedMode && savedAssignment ? (
                  <div className="inline-flex items-center p-1 rounded-control bg-surface-muted border border-border">
                    <PermissionGate
                      permission="service_manager_assignments.update"
                      hotelId={form.hotelId}
                    >
                      <button
                        type="button"
                        aria-pressed={!isNew}
                        onClick={() => selectAssignmentMode(false)}
                        className={`px-gutter-md py-1.5 rounded-control font-label text-label-md transition-colors cursor-pointer ${
                          !isNew
                            ? "bg-surface-card text-on-surface border border-border shadow-sm"
                            : "text-on-surface-muted hover:text-on-surface"
                        }`}
                      >
                        <span>{`Edit: ${savedAssignment.managerName}`}</span>
                      </button>
                    </PermissionGate>
                    <button
                      type="button"
                      aria-pressed={isNew}
                      onClick={() => selectAssignmentMode(true)}
                      className={`px-gutter-md py-1.5 rounded-control font-label text-label-md transition-colors cursor-pointer ${
                        isNew
                          ? "bg-surface-card text-on-surface border border-border shadow-sm"
                          : "text-on-surface-muted hover:text-on-surface"
                      }`}
                    >
                      New Assignment
                    </button>
                  </div>
                ) : null}
                <Button variant="secondary" href="/dashboard/service-manager-assignments">
                  Cancel
                </Button>
                <PermissionGate
                  permission={
                    isNew
                      ? "service_manager_assignments.create"
                      : "service_manager_assignments.update"
                  }
                  hotelId={form.hotelId}
                >
                  <Button
                    type="submit"
                    form="add-edit-service-assignment-form"
                    variant="primary"
                    disabled={
                      isSaving ||
                      assignmentLoading ||
                      (Boolean(assignmentError) && !isNew) ||
                      organizationsLoading ||
                      organizations.length === 0
                    }
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      className="w-4 h-4"
                      aria-hidden="true"
                    >
                      <path d="m20 6-11 11-5-5" />
                    </svg>
                    <span>
                      {isSaving
                        ? isNew
                          ? "Saving..."
                          : "Updating..."
                        : isNew
                          ? "Save Assignment"
                          : "Update Assignment"}
                    </span>
                  </Button>
                </PermissionGate>
              </div>
            </div>
          </div>

          {organizationsLoading || (!isNew && assignmentLoading) ? (
            <div
              role="status"
              aria-live="polite"
              className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col items-center justify-center gap-gutter-md min-h-[320px]"
            >
              <span
                aria-hidden="true"
                className="h-8 w-8 rounded-full border-2 border-border border-t-[var(--color-primary)] animate-spin"
              />
              <p className="font-body text-body-md text-on-surface-muted">
                {!isNew ? "Loading service assignment details..." : "Loading form options..."}
              </p>
            </div>
          ) : (
          <form
            id="add-edit-service-assignment-form"
            onSubmit={handleSubmit}
            className="bg-surface-card border border-border rounded-card p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-xl"
          >
            <section className="flex flex-col gap-gutter-lg">
              <div className="pb-gutter-md border-b border-border flex items-center justify-between">
                <div>
                  <h2 className="font-section text-section-heading text-on-surface">
                    Assignment Details
                  </h2>
                  <p className="text-supporting-sm text-on-surface-muted mt-0.5">
                    Floor responsibility and shift schedule.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-supporting text-supporting-sm ${
                    form.onDuty
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-surface-muted text-on-surface-muted border-border"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full ${
                      form.onDuty ? "bg-emerald-500" : "bg-on-surface-muted/50"
                    }`}
                  />
                  {form.onDuty ? "On Duty" : "Off Duty"}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sm-staff" className="font-label text-label-md text-on-surface">
                    Service Manager <span className="text-error">*</span>
                  </label>
                  <input
                    id="sm-staff"
                    type="text"
                    required
                    value={form.managerName}
                    onChange={(event) => setFormValue("managerName", event.currentTarget.value)}
                    placeholder="Enter service manager name"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sm-role" className="font-label text-label-md text-on-surface">
                    Role <span className="text-error">*</span>
                  </label>
                  <input
                    id="sm-role"
                    type="text"
                    required
                    value={form.role}
                    onChange={(event) => setFormValue("role", event.currentTarget.value)}
                    placeholder="Enter role "
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="sm-organisation"
                    className="font-label text-label-md text-on-surface"
                  >
                    Organisation <span className="text-error">*</span>
                  </label>
                  <Select
                    id="sm-organisation"
                    aria-label="Organisation"
                    value={form.hotelId}
                    onChange={(event) => {
                      const nextHotelId = event.target.value;
                      const nextOrg = organizations.find((o) => o.id === nextHotelId);
                      const validFloors = buildFloorOptions(nextOrg?.totalFloors);
                      setForm((current) => {
                        if (current.floor.trim().toLowerCase() === "all floors") {
                          return { ...current, hotelId: nextHotelId, floor: "All Floors" };
                        }
                        const kept = parseFloorList(current.floor).filter((fl) =>
                          validFloors.includes(fl),
                        );
                        return {
                          ...current,
                          hotelId: nextHotelId,
                          floor: kept.join(", "),
                        };
                      });
                    }}
                    disabled={organizationsLoading || organizations.length === 0}
                    wrapperClassName="relative flex w-full items-center"
                    className="w-full disabled:bg-surface-muted disabled:text-on-surface-muted"
                  >
                    <option value="">
                      {organizationsLoading
                        ? "Loading organisations..."
                        : organizations.length === 0
                          ? "No active organisations available"
                          : "Select an organisation"}
                    </option>
                    {organizations.map((organization) => (
                      <option key={organization.id} value={organization.id}>
                        {organization.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sm-zone" className="font-label text-label-md text-on-surface">
                    Assigned Floor <span className="text-error">*</span>
                  </label>
                  <MultiSelect
                    id="sm-zone"
                    aria-label="Assigned Floor"
                    options={multiSelectFloorOptions}
                    selectedValues={selectedFloors}
                    placeholder="Select floor"
                    allLabel="All Floors"
                    showAllOption
                    onChange={(nextValues) => {
                      if (nextValues.length === 0) {
                        setFormValue("floor", "");
                      } else if (
                        floorOptions.length > 0 &&
                        floorOptions.every((fl) => nextValues.includes(fl))
                      ) {
                        setFormValue("floor", "All Floors");
                      } else {
                        setFormValue("floor", nextValues.join(", "));
                      }
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sm-shift" className="font-label text-label-md text-on-surface">
                    Shift Window <span className="text-error">*</span>
                  </label>
                  <Select
                    id="sm-shift"
                    aria-label="Shift Window"
                    value={form.shift}
                    onChange={(event) =>
                      setFormValue(
                        "shift",
                        event.target.value as AssignmentFormValues["shift"],
                      )
                    }
                    wrapperClassName="relative flex w-full items-center"
                    className="w-full"
                  >
                    <option value="">Select shift</option>
                    {shiftOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sm-phone" className="font-label text-label-md text-on-surface">
                    Escalation Contact
                  </label>
                  <input
                    id="sm-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={form.escalationContact}
                    onChange={(event) => {
                      const digitsOnly = event.currentTarget.value.replace(/\D/g, "").slice(0, 10);
                      setFormValue("escalationContact", digitsOnly);
                      if (escalationError) {
                        setEscalationError(validateIndianMobile(digitsOnly));
                      }
                    }}
                    onBlur={() => setEscalationError(validateIndianMobile(form.escalationContact))}
                    placeholder="Enter 10-digit mobile number (starts with 6-9)"
                    aria-invalid={Boolean(escalationError)}
                    className={`h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border font-body text-body-md tabular-nums focus:outline-none focus:ring-2 ${
                      escalationError
                        ? "border-error focus:border-error focus:ring-error/20"
                        : "border-border focus:border-primary focus:ring-primary/20"
                    }`}
                  />
                  {escalationError ? (
                    <p role="alert" className="font-supporting text-supporting-sm text-error">
                      {escalationError}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-gutter-lg pt-gutter-md border-t border-border">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md p-gutter-lg rounded-control bg-surface border border-border">
                <div>
                  <p className="font-label text-label-md text-on-surface">Assignment Duty Status</p>
                  <p className="text-supporting-sm text-on-surface-muted">
                    Disable to mark Off Duty and pause automated inspection routing.
                  </p>
                </div>
                <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.onDuty}
                    onChange={(event) => setFormValue("onDuty", event.currentTarget.checked)}
                    className="w-4 h-4 rounded border-border text-primary focus:ring-primary/30 cursor-pointer"
                  />
                  <span className="font-label text-label-md text-on-surface">
                    {form.onDuty ? "On Duty (Enabled)" : "Off Duty (Disabled)"}
                  </span>
                </label>
              </div>
            </section>

            {assignmentError && !isNew ? (
              <p role="alert" className="text-sm text-on-error-container">
                {assignmentError}
              </p>
            ) : null}
            {organizationError ? (
              <p role="alert" className="text-sm text-on-error-container">
                {organizationError}
              </p>
            ) : null}
          </form>
          )}
        </main>
      </div>

      {toast ? (
        <Toast
          message={toast.message}
          variant={toast.variant}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { getErrorMessage, readApiData } from "../user-management-api";

type AddEditServiceAssignmentClientProps = {
  assignmentId?: string;
  companyName: string;
  logoUrl: string | null;
  userName?: string | null;
};

type OrganizationOption = {
  id: string;
  name: string;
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

type AssignmentFormValues = {
  managerName: string;
  role: string;
  hotelId: string;
  floor: string;
  shift: "morning" | "evening" | "night";
  escalationContact: string;
  onDuty: boolean;
};

const EMPTY_FORM: AssignmentFormValues = {
  managerName: "",
  role: "",
  hotelId: "",
  floor: "4th Floor • Executive Suites (18 Rooms)",
  shift: "morning",
  escalationContact: "",
  onDuty: true,
};

export function AddEditServiceAssignmentClient({
  assignmentId,
  companyName,
  logoUrl,
  userName,
}: AddEditServiceAssignmentClientProps) {
  const router = useRouter();
  const [isNew, setIsNew] = useState(!assignmentId);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [form, setForm] = useState<AssignmentFormValues>({ ...EMPTY_FORM });
  const [savedAssignment, setSavedAssignment] = useState<ServiceAssignment | null>(null);
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [organizationsLoading, setOrganizationsLoading] = useState(true);
  const [organizationError, setOrganizationError] = useState("");
  const [assignmentLoading, setAssignmentLoading] = useState(Boolean(assignmentId));
  const [assignmentError, setAssignmentError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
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
    setForm({
      managerName: assignment.managerName,
      role: assignment.role,
      hotelId: assignment.hotelId,
      floor: assignment.floor,
      shift: assignment.shift,
      escalationContact: assignment.escalationContact ?? "",
      onDuty: assignment.onDuty,
    });
  }, []);

  function selectAssignmentMode(newMode: boolean) {
    setIsNew(newMode);
    setSaveMessage("");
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
    setIsSaving(true);
    setSaveMessage("");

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
            managerName: form.managerName,
            role: form.role,
            floor: form.floor,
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
      setSaveMessage(getErrorMessage(error, "Unable to save the service assignment."));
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
      setSaveMessage(error instanceof Error ? error.message : "Could not sign out.");
    }
  }

  return (
    <div className="min-h-screen flex bg-surface">
      <AdminSidebar
        activeHref="/dashboard/add-edit-service-assignment"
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
            <button
              type="button"
              aria-label="Notifications"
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
            <div className="relative">
              <button
                type="button"
                aria-label="User profile menu"
                onClick={() => setProfileOpen((open) => !open)}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary-container text-primary border border-border"
              >
                <span className="font-label text-label-md">{initials}</span>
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

        <main className="flex-1 p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-xl max-w-5xl">
          <div className="flex flex-col gap-gutter-md">
            <Link
              href="/dashboard/service-manager-assignments"
              className="inline-flex items-center gap-gutter-xs text-on-surface-muted hover:text-primary w-fit"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="w-4 h-4"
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
                  Assign floor supervisors, housekeeping leads, and shift timings at V Convention.
                </p>
              </div>
              <div className="inline-flex items-center p-1 rounded-control bg-surface-muted border border-border self-start">
                <PermissionGate
                  permission="service_manager_assignments.update"
                  hotelId={form.hotelId}
                >
                  <button
                    type="button"
                    aria-pressed={!isNew}
                    onClick={() => selectAssignmentMode(false)}
                    disabled={!savedAssignment}
                    className={`px-gutter-md py-1.5 rounded-control font-label text-label-md ${
                      !isNew
                        ? "bg-surface-card text-on-surface border border-border shadow-sm"
                        : "text-on-surface-muted hover:text-on-surface disabled:cursor-not-allowed disabled:opacity-50"
                    }`}
                  >
                    <span>{`Edit: ${savedAssignment?.managerName ?? "Assignment"}`}</span>
                  </button>
                </PermissionGate>
                <button
                  type="button"
                  aria-pressed={isNew}
                  onClick={() => selectAssignmentMode(true)}
                  className={`px-gutter-md py-1.5 rounded-control font-label text-label-md ${
                    isNew
                      ? "bg-surface-card text-on-surface border border-border shadow-sm"
                      : "text-on-surface-muted hover:text-on-surface"
                  }`}
                >
                  New Assignment
                </button>
              </div>
            </div>
          </div>

          <form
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
                    Zone responsibility and shift schedule.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${
                    form.onDuty
                      ? "bg-success-container text-on-success-container"
                      : "bg-surface-muted text-on-surface-muted"
                  }`}
                >
                  {form.onDuty ? "On Duty" : "Off Duty"}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sm-staff" className="font-label text-label-md text-on-surface">
                    Service Manager
                  </label>
                  <input
                    id="sm-staff"
                    type="text"
                    required
                    value={form.managerName}
                    onChange={(event) => setFormValue("managerName", event.currentTarget.value)}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sm-role" className="font-label text-label-md text-on-surface">
                    Role
                  </label>
                  <input
                    id="sm-role"
                    type="text"
                    required
                    value={form.role}
                    onChange={(event) => setFormValue("role", event.currentTarget.value)}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="sm-organisation"
                    className="font-label text-label-md text-on-surface"
                  >
                    Organisation
                  </label>
                  <select
                    id="sm-organisation"
                    required
                    value={form.hotelId}
                    onChange={(event) => setFormValue("hotelId", event.currentTarget.value)}
                    disabled={organizationsLoading || organizations.length === 0}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-surface-muted"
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
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sm-zone" className="font-label text-label-md text-on-surface">
                    Assigned Wing / Floor
                  </label>
                  <select
                    id="sm-zone"
                    value={form.floor}
                    onChange={(event) => setFormValue("floor", event.currentTarget.value)}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="4th Floor • Executive Suites (18 Rooms)">
                      4th Floor • Executive Suites (18 Rooms)
                    </option>
                    <option value="3rd Floor • Standard Wing (24 Rooms)">
                      3rd Floor • Standard Wing (24 Rooms)
                    </option>
                    <option value="2nd Floor • Deluxe Wing (22 Rooms)">
                      2nd Floor • Deluxe Wing (22 Rooms)
                    </option>
                    <option value="1st Floor • Vididhillu Courtyard (16 Rooms)">
                      1st Floor • Vididhillu Courtyard (16 Rooms)
                    </option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sm-shift" className="font-label text-label-md text-on-surface">
                    Shift Window
                  </label>
                  <select
                    id="sm-shift"
                    value={form.shift}
                    onChange={(event) =>
                      setFormValue(
                        "shift",
                        event.currentTarget.value as AssignmentFormValues["shift"],
                      )
                    }
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="morning">Morning Shift (07:00 – 15:00)</option>
                    <option value="evening">Evening Shift (15:00 – 23:00)</option>
                    <option value="night">Night Shift (23:00 – 07:00)</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sm-phone" className="font-label text-label-md text-on-surface">
                    Escalation Contact
                  </label>
                  <input
                    id="sm-phone"
                    type="tel"
                    value={form.escalationContact}
                    onChange={(event) =>
                      setFormValue("escalationContact", event.currentTarget.value)
                    }
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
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
                    className="w-4 h-4 rounded border-border text-primary focus:ring-primary/30"
                  />
                  <span className="font-label text-label-md text-on-surface">
                    {form.onDuty ? "On Duty (Enabled)" : "Off Duty (Disabled)"}
                  </span>
                </label>
              </div>
            </section>

            {assignmentLoading ? (
              <p role="status" className="text-sm text-on-surface-muted">
                Loading assignment details...
              </p>
            ) : null}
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
            {saveMessage ? (
              <p role="alert" className="text-sm text-on-error-container">
                {saveMessage}
              </p>
            ) : null}

            <footer className="pt-gutter-lg border-t border-border flex items-center justify-end gap-gutter-md">
              <Link
                href="/dashboard/service-manager-assignments"
                className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
              >
                Cancel
              </Link>
              <PermissionGate
                permission={
                  isNew
                    ? "service_manager_assignments.create"
                    : "service_manager_assignments.update"
                }
                hotelId={form.hotelId}
              >
                <button
                  type="submit"
                  disabled={
                    isSaving ||
                    assignmentLoading ||
                    (Boolean(assignmentError) && !isNew) ||
                    organizationsLoading ||
                    organizations.length === 0
                  }
                  className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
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
                  {isSaving ? "Saving..." : "Save Assignment"}
                </button>
              </PermissionGate>
            </footer>
          </form>
        </main>
      </div>
    </div>
  );
}

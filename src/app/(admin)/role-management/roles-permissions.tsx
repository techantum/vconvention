"use client";

import Link from "next/link";
import { useState } from "react";
import { ROLE_PERMISSION_MODULES } from "@/lib/permissions/catalog";
import type { ApiResponse } from "@/types/api";
import type { ManagedRole } from "./role-management-types";

type RolesPermissionsProps = {
  initialRoles: ManagedRole[];
};

type RoleResponse = { role: ManagedRole };

const matrixModules: {
  key: string;
  label: string;
  accessByRoleKey: Record<string, string>;
}[] = [
  {
    ...ROLE_PERMISSION_MODULES[0],
    accessByRoleKey: {
      super_admin: "Full Access",
      booking_manager: "Create & Edit",
      service_manager: "View Only",
      accounts_user: "View Only",
    },
  },
  {
    ...ROLE_PERMISSION_MODULES[1],
    accessByRoleKey: {
      super_admin: "Full Access",
      booking_manager: "View Readiness",
      service_manager: "Full Access",
      accounts_user: "No Access",
    },
  },
  {
    ...ROLE_PERMISSION_MODULES[2],
    accessByRoleKey: {
      super_admin: "Full Access",
      booking_manager: "Collect & Print",
      service_manager: "No Access",
      accounts_user: "Full Access",
    },
  },
];

const systemRoleOrder: Record<string, number> = {
  super_admin: 0,
  booking_manager: 1,
  service_manager: 2,
  accounts_user: 3,
};

const buttonClassName =
  "inline-flex h-8 items-center justify-center rounded-control border border-border bg-surface-card px-3 text-xs leading-4 transition-colors hover:bg-surface-muted disabled:cursor-not-allowed";
const unavailableActionMessage = "No roles are available to manage.";

function summarizeAccess(role: ManagedRole, module: (typeof matrixModules)[number]) {
  if (!role.isActive) return "Inactive";
  return module.accessByRoleKey[role.key] ?? "Not configured";
}

function responseError<T>(result: ApiResponse<T>, fallback: string) {
  return result.ok ? fallback : result.error.message;
}

export function RolesPermissions({ initialRoles }: RolesPermissionsProps) {
  const [roles, setRoles] = useState(initialRoles);
  const [error, setError] = useState<string | null>(null);
  const [pendingRoleId, setPendingRoleId] = useState<string | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState(
    () => initialRoles.find((role) => role.key === "super_admin")?.id ?? initialRoles[0]?.id ?? "",
  );

  const orderedRoles = [...roles].sort((left, right) => {
    const leftOrder = systemRoleOrder[left.key] ?? 4;
    const rightOrder = systemRoleOrder[right.key] ?? 4;
    return leftOrder - rightOrder || left.name.localeCompare(right.name);
  });
  const selectedRole =
    orderedRoles.find((role) => role.id === selectedRoleId) ?? orderedRoles[0] ?? null;

  async function toggleRole(role: ManagedRole) {
    const isActive = !role.isActive;
    const confirmationMessage =
      role.kind === "system" && !isActive
        ? `Deactivate system role ${role.name}? Users assigned to this role will lose access.`
        : `${isActive ? "Activate" : "Deactivate"} ${role.name}?`;
    if (!window.confirm(confirmationMessage)) return;

    setError(null);
    setPendingRoleId(role.id);
    try {
      const response = await fetch(`/api/roles/${encodeURIComponent(role.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive }),
      });
      const result = (await response.json()) as ApiResponse<RoleResponse>;
      if (!response.ok || !result.ok) {
        throw new Error(responseError(result, "Unable to update role."));
      }
      setRoles((current) => current.map((item) => (item.id === role.id ? result.data.role : item)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update role.");
    } finally {
      setPendingRoleId(null);
    }
  }

  return (
    <main className="flex flex-1 flex-col gap-6 p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
            Roles &amp; Permissions
          </h1>
          <p className="text-sm leading-5 text-on-surface-muted">
            Sample access values for the three operational modules.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {orderedRoles.length > 0 ? (
            <label className="flex items-center gap-2 text-sm text-on-surface-muted">
              Actions for
              <select
                value={selectedRole?.id ?? ""}
                onChange={(event) => setSelectedRoleId(event.target.value)}
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                aria-label="Select role for row actions"
              >
                {orderedRoles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <Link
            href="/dashboard/add-edit-role-and-permissions?mode=create"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-control bg-primary px-4 text-[13px] leading-[18px] font-medium text-on-primary transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <svg
              aria-hidden="true"
              className="size-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 3 5.5 5.7v5.5c0 4.1 2.8 7.7 6.5 9.3 3.7-1.6 6.5-5.2 6.5-9.3V5.7L12 3Z"
              />
              <path strokeLinecap="round" d="M12 8v6m-3-3h6" />
            </svg>
            Create Role
          </Link>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-control bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          {error}
        </p>
      ) : null}

      <section
        aria-label="Permission Matrix"
        className="overflow-hidden rounded-card border border-border bg-surface-card"
      >
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                <th
                  scope="col"
                  className="whitespace-nowrap px-4 py-3 text-[13px] leading-[18px] font-medium text-on-surface-muted"
                >
                  Module
                </th>
                {orderedRoles.map((role) => (
                  <th
                    key={role.id}
                    scope="col"
                    className="whitespace-nowrap px-4 py-3 text-[13px] leading-[18px] font-medium text-on-surface-muted"
                  >
                    {role.name}
                  </th>
                ))}
                <th
                  scope="col"
                  className="whitespace-nowrap px-4 py-3 text-right text-[13px] leading-[18px] font-medium text-on-surface-muted"
                >
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {matrixModules.map((module) => (
                <tr key={module.key} className="hover:bg-surface">
                  <th
                    scope="row"
                    className="whitespace-nowrap px-4 py-3 text-left text-[13px] leading-[18px] font-medium text-on-surface"
                  >
                    {module.label}
                  </th>
                  {orderedRoles.map((role) => {
                    const access = summarizeAccess(role, module);
                    const accessClassName =
                      access === "Full Access"
                        ? "text-primary"
                        : access === "No Access" ||
                            access === "Inactive" ||
                            access === "View Only" ||
                            access === "View Readiness" ||
                            access === "Not configured"
                          ? "text-on-surface-muted"
                          : "text-on-surface";
                    return (
                      <td
                        key={role.id}
                        className={`whitespace-nowrap px-4 py-3 text-sm leading-5 ${accessClassName}`}
                      >
                        {access}
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {selectedRole ? (
                      <div className="inline-flex items-center justify-end gap-1">
                        <Link
                          href={`/dashboard/add-edit-role-and-permissions?roleId=${encodeURIComponent(selectedRole.id)}`}
                          title={`Edit ${selectedRole.name}`}
                          aria-label={`Edit ${selectedRole.name}`}
                          className={`${buttonClassName} text-on-surface`}
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          disabled={pendingRoleId !== null}
                          title={`${selectedRole.isActive ? "Disable" : "Enable"} ${selectedRole.name}`}
                          aria-label={`${selectedRole.isActive ? "Disable" : "Enable"} ${selectedRole.name}`}
                          className={`${buttonClassName} disabled:opacity-60 ${
                            selectedRole.isActive
                              ? "text-on-error-container hover:bg-error-container"
                              : "!text-[#FF0000]"
                          }`}
                          onClick={() => void toggleRole(selectedRole)}
                        >
                          {pendingRoleId === selectedRole.id
                            ? "Saving..."
                            : selectedRole.isActive
                              ? "Disable"
                              : "Enable"}
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled
                          title={unavailableActionMessage}
                          aria-label="Edit unavailable. No roles are available to manage."
                          className={`${buttonClassName} text-on-surface`}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled
                          title={unavailableActionMessage}
                          aria-label="Disable unavailable. No roles are available to manage."
                          className={`${buttonClassName} text-on-error-container`}
                        >
                          Disable
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

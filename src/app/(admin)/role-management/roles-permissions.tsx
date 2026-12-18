"use client";

import { useEffect, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { Toast, type ToastVariant } from "@/components/ui/toast";
import { setRouteState } from "@/lib/navigation/clean-route-state";
import type { ApiResponse } from "@/types/api";
import type { ManagedRole } from "./role-management-types";

type RolesPermissionsProps = {
  initialRoles: ManagedRole[];
};

type RoleResponse = { role: ManagedRole };

const systemRoleOrder: Record<string, number> = {
  super_admin: 0,
  booking_manager: 1,
  service_manager: 2,
  accounts_user: 3,
};

function responseError<T>(result: ApiResponse<T>, fallback: string) {
  return result.ok ? fallback : result.error.message;
}

export function RolesPermissions({ initialRoles }: RolesPermissionsProps) {
  const [roles, setRoles] = useState(initialRoles);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; variant: ToastVariant } | null>(null);
  const [pendingRoleId, setPendingRoleId] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const orderedRoles = [...roles].sort((left, right) => {
    const leftOrder = systemRoleOrder[left.key] ?? 4;
    const rightOrder = systemRoleOrder[right.key] ?? 4;
    return leftOrder - rightOrder || left.name.localeCompare(right.name);
  });

  async function toggleRole(role: ManagedRole) {
    if (role.key === "super_admin") return;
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
      setToast({
        message: `${role.name} ${isActive ? "activated" : "deactivated"}.`,
        variant: "success",
      });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Unable to update role.";
      setError(message);
      setToast({ message, variant: "error" });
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
            Review roles and manage their access.
          </p>
        </div>
        <PermissionGate permission="roles.create" hotelId={null}>
          <Button href="/role-management/create" variant="primary" size="md">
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
          </Button>
        </PermissionGate>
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
        aria-label="Roles"
        className="overflow-hidden rounded-card border border-border bg-surface-card"
      >
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                <th
                  scope="col"
                  className="px-4 py-3 text-[13px] leading-[18px] font-medium text-on-surface-muted"
                >
                  Role
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-[13px] leading-[18px] font-medium text-on-surface-muted"
                >
                  Role Assigned
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-[13px] leading-[18px] font-medium text-on-surface-muted"
                >
                  Status
                </th>
                <PermissionGate permission="roles.update" hotelId={null}>
                  <th
                    scope="col"
                    className="px-4 py-3 text-center text-[13px] leading-[18px] font-medium text-on-surface-muted"
                  >
                    Action
                  </th>
                </PermissionGate>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {orderedRoles.length > 0 ? (
                orderedRoles.map((role) => (
                  <tr key={role.id} className="hover:bg-surface">
                    <th
                      scope="row"
                      className="px-4 py-3 text-left text-[13px] leading-[18px] font-medium text-on-surface"
                    >
                      <div>{role.name}</div>
                      {role.description ? (
                        <p className="mt-1 text-xs font-normal text-on-surface-muted">
                          {role.description}
                        </p>
                      ) : null}
                    </th>
                    <td
                      className="whitespace-nowrap px-4 py-3 text-center text-[13px] leading-[18px] tabular-nums text-on-surface"
                      style={{ textAlign: "center" }}
                    >
                      {role.assignedUserCount}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center gap-2">
                        <PermissionGate permission="roles.update" hotelId={null}>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={role.isActive}
                            disabled={pendingRoleId !== null || role.key === "super_admin"}
                            title={
                              role.key === "super_admin"
                                ? "Super Admin is a protected system role."
                                : `${role.isActive ? "Disable" : "Enable"} ${role.name}`
                            }
                            aria-label={`${role.isActive ? "Disable" : "Enable"} ${role.name}`}
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60 ${
                              role.isActive
                                ? "border-primary bg-primary"
                                : "border-border bg-surface-muted"
                            }`}
                            onClick={() => void toggleRole(role)}
                          >
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none inline-block size-5 rounded-full bg-white shadow transition-transform ${
                                role.isActive ? "translate-x-5" : "translate-x-0.5"
                              }`}
                            />
                          </button>
                        </PermissionGate>
                        <span className="text-xs text-on-surface-muted">
                          {pendingRoleId === role.id
                            ? "Saving..."
                            : role.isActive
                              ? "Active"
                              : "Inactive"}
                        </span>
                      </div>
                    </td>
                    <PermissionGate permission="roles.update" hotelId={null}>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {role.key === "super_admin" ? (
                          <Button
                            href="/role-management/edit"
                            variant="secondary"
                            size="sm"
                            onClick={() => setRouteState("role-management", { roleId: role.id })}
                            title={`View ${role.name}`}
                            aria-label={`View ${role.name}`}
                          >
                            View
                          </Button>
                        ) : (
                          <Button
                            href="/role-management/edit"
                            variant="secondary"
                            size="sm"
                            onClick={() => setRouteState("role-management", { roleId: role.id })}
                            title={`Edit ${role.name}`}
                            aria-label={`Edit ${role.name}`}
                          >
                            Edit
                          </Button>
                        )}
                      </td>
                    </PermissionGate>
                  </tr>
                ))
              ) : (
                  <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-sm text-on-surface-muted">
                    No roles are available to manage.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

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

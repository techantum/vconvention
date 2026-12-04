"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ROLE_MODULE_ACTIONS,
  ROLE_PERMISSION_MODULES,
  type PermissionDefinition,
} from "@/lib/permissions/catalog";
import type { ApiResponse } from "@/types/api";
import type { ManagedRole } from "./role-management-types";

type RoleFormProps = {
  initialRole: ManagedRole | null;
  loadError: string | null;
  permissions: PermissionDefinition[];
  roleOptions?: ManagedRole[];
  editorHref?: string;
  backHref?: string;
};

type RoleResponse = { role: ManagedRole };

const fieldClassName =
  "h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface outline-none transition-colors placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20";

const checkboxClassName =
  "size-4 rounded border-border accent-primary focus-visible:ring-2 focus-visible:ring-primary/30";

export function RoleForm({
  initialRole,
  loadError,
  permissions,
  roleOptions = initialRole ? [initialRole] : [],
  editorHref = "/dashboard/add-edit-role-and-permissions",
  backHref = "/dashboard/roles-permissions?view=list",
}: RoleFormProps) {
  const router = useRouter();
  const [name, setName] = useState(initialRole?.name ?? "");
  const [description, setDescription] = useState(initialRole?.description ?? "");
  const [selectedPermissions, setSelectedPermissions] = useState(
    () => new Set(initialRole?.permissions ?? []),
  );
  const [error, setError] = useState<string | null>(loadError);
  const [pending, setPending] = useState(false);

  const disabled = pending || loadError !== null;

  function togglePermission(key: string) {
    setSelectedPermissions((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    try {
      const response = await fetch(
        initialRole ? `/api/roles/${encodeURIComponent(initialRole.id)}` : "/api/roles",
        {
          method: initialRole ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim() || null,
            permissions: [...selectedPermissions],
          }),
        },
      );
      const result = (await response.json()) as ApiResponse<RoleResponse>;
      if (!response.ok || !result.ok) {
        throw new Error(result.ok ? "Unable to save role." : result.error.message);
      }
      router.push(backHref);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save role.");
    } finally {
      setPending(false);
    }
  }

  const activeRoleId = initialRole?.id ?? "";

  return (
    <main className="flex w-full flex-1 flex-col gap-6 p-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex flex-col gap-4">
          <Link
            href={backHref}
            className="w-fit text-xs leading-4 text-on-surface-muted transition-colors hover:text-primary"
          >
            &larr; Back to Roles &amp; Permissions
          </Link>
          <div className="flex flex-col gap-1">
            <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
              Add / Edit Role &amp; Permissions
            </h1>
            <p className="text-sm leading-5 text-on-surface-muted">
              Define role name and granular module permissions (View, Create, Edit, Disable) across
              VCONVENTION.
            </p>
          </div>
        </div>
        <div className="flex w-fit shrink-0 items-center gap-1 rounded-control border border-border bg-surface px-1 py-1">
          <label className="flex h-9 items-center rounded-control border border-border bg-surface-card px-3 shadow-sm">
            <span className="sr-only">Select role to edit</span>
            <select
              value={activeRoleId}
              onChange={(event) => {
                if (event.target.value) {
                  router.push(`${editorHref}?roleId=${encodeURIComponent(event.target.value)}`);
                }
              }}
              disabled={roleOptions.length === 0}
              className="max-w-44 bg-transparent text-sm text-on-surface outline-none disabled:cursor-not-allowed"
              aria-label="Select role to edit"
            >
              {initialRole ? (
                <option value={initialRole.id}>Edit: {initialRole.name}</option>
              ) : (
                <option value="">Edit role</option>
              )}
              {roleOptions
                .filter((role) => role.id !== initialRole?.id)
                .map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
            </select>
          </label>
          <Link
            href={`${editorHref}?mode=create`}
            aria-current={!initialRole ? "page" : undefined}
            className={`inline-flex h-9 items-center justify-center whitespace-nowrap rounded-control px-3 text-sm transition-colors ${
              initialRole
                ? "text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                : "bg-surface-card font-medium text-on-surface shadow-sm"
            }`}
          >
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

      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-6 rounded-card border border-border bg-surface-card p-6"
      >
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h2 className="text-lg leading-6 font-semibold tracking-[-0.2px] text-on-surface">
                Role Identity
              </h2>
              <p className="mt-1 text-xs text-on-surface-muted">
                Role metadata and module access matrix.
              </p>
            </div>
            {initialRole ? (
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  initialRole.isActive
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-surface-muted text-on-surface-muted"
                }`}
              >
                {initialRole.isActive ? "Active" : "Inactive"}
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-on-surface">
              Role Name
              {initialRole ? (
                <select
                  value={initialRole.id}
                  onChange={(event) => {
                    router.push(`${editorHref}?roleId=${encodeURIComponent(event.target.value)}`);
                  }}
                  disabled={disabled}
                  className={fieldClassName}
                  aria-label="Role Name"
                >
                  {roleOptions.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={80}
                  minLength={2}
                  required
                  disabled={disabled}
                  className={fieldClassName}
                />
              )}
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-on-surface">
              Description
              <input
                type="text"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={500}
                disabled={disabled}
                className={fieldClassName}
              />
            </label>
          </div>
        </section>

        <section className="flex flex-col gap-3 border-t border-border pt-4">
          <h2 className="text-lg leading-6 font-semibold tracking-[-0.2px] text-on-surface">
            Module Permissions
          </h2>
          <div className="overflow-x-auto rounded-control border border-border">
            <table className="w-full border-collapse text-left">
              <thead className="border-b border-border bg-surface">
                <tr>
                  <th
                    scope="col"
                    className="px-4 py-3 text-[13px] leading-[18px] font-medium text-on-surface-muted"
                  >
                    Module
                  </th>
                  {ROLE_MODULE_ACTIONS.map((action) => (
                    <th
                      key={action}
                      scope="col"
                      className="px-4 py-3 text-center text-[13px] leading-[18px] font-medium capitalize text-on-surface-muted"
                    >
                      {action === "update" ? "Edit" : action === "delete" ? "Disable" : action}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ROLE_PERMISSION_MODULES.map((module) => (
                  <tr key={module.resource}>
                    <th
                      scope="row"
                      className="whitespace-nowrap px-4 py-3 text-left text-sm leading-5 font-normal text-on-surface"
                    >
                      {module.label}
                    </th>
                    {ROLE_MODULE_ACTIONS.map((action) => {
                      const key = `${module.resource}.${action}`;
                      const exists = permissions.some((permission) => permission.key === key);
                      return (
                        <td key={key} className="px-4 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={selectedPermissions.has(key)}
                            onChange={() => togglePermission(key)}
                            disabled={disabled || !exists}
                            aria-label={`${module.label}: ${actionLabels(action)}`}
                            className={checkboxClassName}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <footer className="flex flex-wrap justify-end gap-3 border-t border-border pt-4">
          <Link
            href={backHref}
            className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-4 text-[13px] leading-[18px] text-on-surface transition-colors hover:bg-surface-muted"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={disabled}
            className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-4 text-[13px] leading-[18px] font-medium text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? "Saving..." : initialRole ? "Save Role" : "Create Role"}
          </button>
        </footer>
      </form>
    </main>
  );
}

function actionLabels(action: (typeof ROLE_MODULE_ACTIONS)[number]) {
  if (action === "update") return "Edit";
  if (action === "delete") return "Disable";
  return action.charAt(0).toUpperCase() + action.slice(1);
}

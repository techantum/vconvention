"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import { ROLE_MODULE_ACTIONS, type PermissionDefinition } from "@/lib/permissions/catalog";
import {
  navigationGroups,
  settingsNavigationGroup,
  standaloneNavigationItems,
} from "@/lib/navigation/role-management-navigation";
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

const permissionGroups = [
  ...navigationGroups.map((group) => ({
    id: group.id,
    label: group.label,
    items: group.items,
    standalone: false,
  })),
  ...standaloneNavigationItems.map((item) => ({
    id: item.resource,
    label: item.label,
    items: [item],
    standalone: true,
  })),
  {
    id: settingsNavigationGroup.id,
    label: settingsNavigationGroup.label,
    items: settingsNavigationGroup.items,
    standalone: false,
  },
];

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
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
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

  function toggleGroupPermissions(resourceKeys: string[], checked: boolean) {
    setSelectedPermissions((current) => {
      const next = new Set(current);
      for (const key of resourceKeys) {
        if (checked) next.add(key);
        else next.delete(key);
      }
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
  const availablePermissionKeys = new Set(permissions.map((permission) => permission.key));

  return (
    <main className="flex w-full flex-1 flex-col gap-6 p-6">
      <div className="sticky top-16 z-10 -mx-6 -mt-6 flex flex-col gap-4 border-b border-border bg-surface/95 px-6 py-3 backdrop-blur-sm xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-col gap-2">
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
        <div className="flex flex-wrap items-center gap-3 xl:shrink-0">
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
          <Link
            href={backHref}
            className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-4 text-[13px] leading-[18px] text-on-surface transition-colors hover:bg-surface-muted"
          >
            Cancel
          </Link>
          <button
            type="submit"
            form="role-form"
            disabled={disabled}
            className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-4 text-[13px] leading-[18px] font-medium text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? "Saving..." : initialRole ? "Save Role" : "Create Role"}
          </button>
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
        id="role-form"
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
              {permissionGroups.map((module) => {
                const isExpanded = expandedGroup === module.id;
                const itemsId = `permission-items-${module.id}`;

                return (
                  <Fragment key={module.id}>
                    <tbody className="divide-y divide-border">
                      <tr className="bg-surface">
                        <th
                          scope="row"
                          className="whitespace-nowrap px-4 py-3 text-left text-sm leading-5 font-semibold text-on-surface"
                        >
                          {module.standalone ? (
                            module.label
                          ) : (
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              aria-controls={itemsId}
                              onClick={() =>
                                setExpandedGroup((current) =>
                                  current === module.id ? null : module.id,
                                )
                              }
                              className="flex items-center gap-2 text-left"
                            >
                              <svg
                                aria-hidden="true"
                                className={`size-4 shrink-0 text-on-surface-muted transition-transform ${
                                  isExpanded ? "rotate-90" : ""
                                }`}
                                fill="none"
                                stroke="currentColor"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="1.8"
                                viewBox="0 0 24 24"
                              >
                                <path d="m9 18 6-6-6-6" />
                              </svg>
                              {module.label}
                            </button>
                          )}
                        </th>
                        {ROLE_MODULE_ACTIONS.map((action) => {
                          const resourceKeys = module.items.map(
                            (item) => `${item.resource}.${action}`,
                          );
                          const selectedCount = resourceKeys.filter((key) =>
                            selectedPermissions.has(key),
                          ).length;
                          const checked = selectedCount === resourceKeys.length;
                          const partiallySelected = selectedCount > 0 && !checked;
                          const available = resourceKeys.every((key) =>
                            availablePermissionKeys.has(key),
                          );
                          return (
                            <td key={`${module.id}.${action}`} className="px-4 py-3 text-center">
                              <input
                                type="checkbox"
                                checked={checked}
                                aria-checked={partiallySelected ? "mixed" : checked}
                                ref={(element) => {
                                  if (element) element.indeterminate = partiallySelected;
                                }}
                                onChange={(event) =>
                                  toggleGroupPermissions(resourceKeys, event.target.checked)
                                }
                                disabled={disabled || !available}
                                aria-label={`${module.label}: ${actionLabels(action)}`}
                                className={checkboxClassName}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    </tbody>
                    {!module.standalone ? (
                      <tbody id={itemsId} hidden={!isExpanded} className="divide-y divide-border">
                        {module.items.map((item) => (
                          <tr key={item.href}>
                            <th
                              scope="row"
                              className="whitespace-nowrap py-3 pr-4 pl-9 text-left text-sm leading-5 font-normal text-on-surface-muted"
                            >
                              {item.label}
                            </th>
                            {ROLE_MODULE_ACTIONS.map((action) => {
                              const key = `${item.resource}.${action}`;
                              return (
                                <td key={key} className="px-4 py-3 text-center">
                                  <input
                                    type="checkbox"
                                    checked={selectedPermissions.has(key)}
                                    onChange={() => togglePermission(key)}
                                    disabled={disabled || !availablePermissionKeys.has(key)}
                                    aria-label={`${item.label}: ${actionLabels(action)}`}
                                    className={checkboxClassName}
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    ) : null}
                  </Fragment>
                );
              })}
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

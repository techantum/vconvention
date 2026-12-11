"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createUserSlugMap } from "@/lib/users/user-slug";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { getErrorMessage, readApiData } from "../user-management-api";

type ManagedUser = {
  id: string;
  name: string;
  email: string;
  status: string;
  lastLoginAt: string | null;
  assignments: {
    roleId: string;
    roleKey: string;
    roleName: string;
    hotelName: string | null;
  }[];
};

type ManagedRole = {
  id: string;
  name: string;
};

function formatLastLogin(lastLoginAt: string | null) {
  if (!lastLoginAt) return "Never";
  const date = new Date(lastLoginAt);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
  }).format(date);
}

function deriveRolesFromUsers(users: ManagedUser[]): ManagedRole[] {
  const map = new Map<string, string>();
  for (const user of users) {
    for (const assignment of user.assignments) {
      if (assignment.roleId && assignment.roleName && !map.has(assignment.roleId)) {
        map.set(assignment.roleId, assignment.roleName);
      }
    }
  }
  return Array.from(map.entries())
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function fetchUsersAndRoles() {
  const [usersResponse, rolesResponse] = await Promise.all([
    fetch("/api/users", { credentials: "same-origin", cache: "no-store" }),
    fetch("/api/roles", { credentials: "same-origin", cache: "no-store" }).catch(() => null),
  ]);

  const userData = await readApiData<{ users: ManagedUser[] }>(
    usersResponse,
    "Unable to load users.",
  );

  let roles: ManagedRole[] = [];
  if (rolesResponse?.ok) {
    try {
      const roleData = await readApiData<{ roles: ManagedRole[] }>(
        rolesResponse,
        "Unable to load roles.",
      );
      roles = roleData.roles;
    } catch {
      roles = deriveRolesFromUsers(userData.users);
    }
  } else {
    roles = deriveRolesFromUsers(userData.users);
  }

  return { users: userData.users, roles };
}

export function AllUsersClient() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [roles, setRoles] = useState<ManagedRole[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const directory = await fetchUsersAndRoles();
      setUsers(directory.users);
      setRoles(directory.roles);
      setLoadFailed(false);
      setNotice("");
    } catch (error) {
      setLoadFailed(true);
      setNotice(getErrorMessage(error, "Unable to load users."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        const directory = await fetchUsersAndRoles();
        if (active) {
          setUsers(directory.users);
          setRoles(directory.roles);
          setLoadFailed(false);
        }
      } catch (error) {
        if (active) {
          setLoadFailed(true);
          setNotice(getErrorMessage(error, "Unable to load users."));
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void initialize();
    return () => {
      active = false;
    };
  }, []);

  const filteredUsers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return users.filter((user) => {
      const matchesSearch = !needle || `${user.name} ${user.email}`.toLowerCase().includes(needle);
      const matchesRole =
        roleFilter === "all" ||
        user.assignments.some((assignment) => assignment.roleId === roleFilter);
      const matchesStatus = statusFilter === "all" || user.status === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [roleFilter, search, statusFilter, users]);
  const userSlugById = useMemo(() => createUserSlugMap(users), [users]);

  async function toggleUserStatus(user: ManagedUser) {
    if (
      user.status === "active" &&
      user.assignments.some((assignment) => assignment.roleKey === "super_admin")
    ) {
      return;
    }
    const nextStatus = user.status === "active" ? "suspended" : "active";
    const action = nextStatus === "active" ? "Enable" : "Disable";
    if (!window.confirm(`${action} ${user.name}?`)) return;

    setPendingUserId(user.id);
    setNotice("");
    try {
      await readApiData<{ user: ManagedUser }>(
        await fetch(`/api/users/${encodeURIComponent(user.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        }),
        "Unable to update account.",
      );
      await load();
    } catch (error) {
      setNotice(getErrorMessage(error, "Unable to update account."));
    } finally {
      setPendingUserId(null);
    }
  }

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] leading-8 font-semibold tracking-tight text-on-surface">
            All Users
          </h1>
          <p className="text-sm text-on-surface-muted">
            Manage V Convention staff accounts, assigned roles, and login status.
          </p>
        </div>
        <PermissionGate permission="users.create">
          <Link
            href="/dashboard/users/create"
            className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            Create User
          </Link>
        </PermissionGate>
      </div>

      {notice ? (
        <p
          role="status"
          className="rounded-control bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          {notice}
        </p>
      ) : null}

      <section
        aria-label="Staff Directory"
        className="overflow-hidden rounded-card border border-border bg-surface-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name or email..."
            aria-label="Search staff users"
            className="h-10 w-64 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter by Role"
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">All Roles</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by Status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-border bg-surface">
              <tr>
                <th
                  scope="col"
                  className="whitespace-nowrap px-4 py-3 text-sm font-medium text-on-surface-muted"
                >
                  User
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-4 py-3 text-sm font-medium text-on-surface-muted"
                >
                  Role
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-4 py-3 text-sm font-medium text-on-surface-muted"
                >
                  Last Login
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-4 py-3 text-sm font-medium text-on-surface-muted"
                >
                  Status
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-4 py-3 text-center text-sm font-medium text-on-surface-muted"
                >
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-on-surface-muted">
                    Loading users...
                  </td>
                </tr>
              ) : loadFailed ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-on-surface-muted">
                    Unable to display users.
                  </td>
                </tr>
              ) : filteredUsers.length ? (
                filteredUsers.map((user) => {
                  const assignment = user.assignments[0];
                  const isSuperAdmin = user.assignments.some(
                    (item) => item.roleKey === "super_admin",
                  );
                  const isEnabled = user.status === "active";
                  return (
                    <tr key={user.id} className="hover:bg-surface">
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="text-sm font-medium text-on-surface">{user.name}</p>
                        <p className="text-xs text-on-surface-muted">{user.email}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-on-surface">
                        {assignment ? assignment.roleName : "No role"}
                        {assignment?.hotelName ? (
                          <span className="block text-on-surface-muted">
                            {assignment.hotelName}
                          </span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-on-surface-muted">
                        {user.lastLoginAt ? (
                          <time dateTime={user.lastLoginAt}>
                            {formatLastLogin(user.lastLoginAt)}
                          </time>
                        ) : (
                          "Never"
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="inline-flex items-center gap-2">
                          <PermissionGate permission="users.update">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isEnabled}
                              aria-label={
                                isSuperAdmin
                                  ? isEnabled
                                    ? "Super Admin account cannot be disabled"
                                    : "Enable Super Admin account"
                                  : `${isEnabled ? "Disable" : "Enable"} ${user.name}`
                              }
                              title={
                                isSuperAdmin
                                  ? isEnabled
                                    ? "Super Admin account cannot be disabled"
                                    : "Enable Super Admin account"
                                  : `${isEnabled ? "Disable" : "Enable"} ${user.name}`
                              }
                              disabled={
                                pendingUserId === user.id || (isSuperAdmin && isEnabled)
                              }
                              onClick={() => void toggleUserStatus(user)}
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60 ${
                                isEnabled
                                  ? "border-primary bg-primary"
                                  : "border-border bg-surface-muted"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                                  isEnabled ? "translate-x-4" : "translate-x-0.5"
                                }`}
                              />
                            </button>
                          </PermissionGate>
                          <span className="text-xs text-on-surface-muted">
                            {isSuperAdmin && isEnabled
                              ? "Protected"
                              : isEnabled
                                ? "Enabled"
                                : isSuperAdmin
                                  ? "Enable Required"
                                  : "Disabled"}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <PermissionGate permission="audit_logs.view">
                            <Link
                              href={`/dashboard/audit-logs?userId=${encodeURIComponent(user.id)}`}
                              className="inline-flex h-8 items-center rounded-control border border-border bg-surface-card px-3 text-xs text-on-surface hover:bg-surface-muted"
                            >
                              Activity
                            </Link>
                          </PermissionGate>
                          <PermissionGate permission="users.update">
                            <Link
                              href={`/dashboard/users/${encodeURIComponent(userSlugById.get(user.id) ?? user.id)}/edit`}
                              className="inline-flex h-8 items-center rounded-control border border-border bg-surface-card px-3 text-xs text-on-surface hover:bg-surface-muted"
                            >
                              Edit
                            </Link>
                          </PermissionGate>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-on-surface-muted">
                    No users match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

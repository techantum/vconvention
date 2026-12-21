"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createUserSlugMap } from "@/lib/users/user-slug";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Toast, type ToastVariant } from "@/components/ui/toast";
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

export function AllUsersClient({ currentUserId }: { currentUserId?: string }) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [roles, setRoles] = useState<ManagedRole[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [notice, setNotice] = useState("");
  const [toast, setToast] = useState<{ message: string; variant: ToastVariant } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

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
  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedUsers = useMemo(
    () => filteredUsers.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredUsers, pageSize, safePage],
  );
  const userSlugById = useMemo(() => createUserSlugMap(users), [users]);

  async function toggleUserStatus(user: ManagedUser) {
    if (user.status === "active" && currentUserId && user.id === currentUserId) {
      return;
    }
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
      setToast({
        message: `${user.name} ${nextStatus === "active" ? "enabled" : "disabled"}.`,
        variant: "success",
      });
    } catch (error) {
      const message = getErrorMessage(error, "Unable to update account.");
      setNotice(message);
      setToast({ message, variant: "error" });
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
            Manage staff accounts, assigned roles, and login status.
          </p>
        </div>
        <PermissionGate permission="users.create">
          <Button href="/dashboard/users/create" variant="primary" size="md">
            Create User
          </Button>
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
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search name or email..."
            aria-label="Search staff users"
            className="h-10 w-64 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
          <div className="flex flex-wrap items-center gap-3">
            <Select
              aria-label="Filter by Role"
              value={roleFilter}
              onChange={(event) => {
                setRoleFilter(event.target.value);
                setPage(1);
              }}
              wrapperClassName="relative inline-flex items-center min-w-[160px]"
              className="w-full"
            >
              <option value="all">All Roles</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by Status"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              wrapperClassName="relative inline-flex items-center min-w-[150px]"
              className="w-full"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="invited">Invited</option>
              <option value="suspended">Suspended</option>
            </Select>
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
                    <div className="flex flex-col items-center gap-3">
                      <span>Unable to display users.</span>
                      <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
                        Retry
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : paginatedUsers.length ? (
                paginatedUsers.map((user) => {
                  const isSuperAdmin = user.assignments.some(
                    (item) => item.roleKey === "super_admin",
                  );
                  const isCurrentUser = Boolean(currentUserId && user.id === currentUserId);
                  const isEnabled = user.status === "active";
                  const isInvited = user.status === "invited";
                  const isToggleDisabled =
                    pendingUserId === user.id ||
                    (isSuperAdmin && isEnabled) ||
                    (isCurrentUser && isEnabled);
                  const toggleLabel = isSuperAdmin
                    ? isEnabled
                      ? "Super Admin account cannot be disabled"
                      : "Enable Super Admin account"
                    : isCurrentUser && isEnabled
                      ? "You cannot disable your own account"
                      : `${isEnabled ? "Disable" : "Enable"} ${user.name}`;
                  return (
                    <tr key={user.id} className="hover:bg-surface">
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="text-sm font-medium text-on-surface">{user.name}</p>
                        <p className="text-xs text-on-surface-muted">{user.email}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-on-surface">
                        {user.assignments.length > 0 ? (
                          <div className="flex flex-col gap-1">
                            {user.assignments.map((assignment, index) => (
                              <div key={`${assignment.roleId}-${assignment.hotelName ?? "global"}-${index}`}>
                                <span>{assignment.roleName}</span>
                                {assignment.roleKey === "super_admin" ? (
                                  <span className="block text-xs text-on-surface-muted">
                                    All Hotels
                                  </span>
                                ) : assignment.hotelName ? (
                                  <span className="block text-xs text-on-surface-muted">
                                    {assignment.hotelName}
                                  </span>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        ) : (
                          "No role"
                        )}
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
                              aria-label={toggleLabel}
                              title={toggleLabel}
                              disabled={isToggleDisabled}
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
                                  : isInvited
                                    ? "Invited"
                                    : "Disabled"}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <PermissionGate permission="audit_logs.view">
                            <Button
                              href={`/dashboard/audit-logs?userId=${encodeURIComponent(user.id)}`}
                              variant="secondary"
                              size="sm"
                            >
                              Activity
                            </Button>
                          </PermissionGate>
                          <PermissionGate permission="users.update">
                            <Button
                              href={`/dashboard/users/${encodeURIComponent(userSlugById.get(user.id) ?? user.id)}/edit`}
                              variant="secondary"
                              size="sm"
                            >
                              Edit
                            </Button>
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

        <Pagination
          page={safePage}
          pageSize={pageSize}
          totalItems={filteredUsers.length}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
          itemLabel="users"
        />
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

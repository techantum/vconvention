"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { getErrorMessage, readApiData } from "../user-management-api";

type RoleOption = {
  id: string;
  name: string;
  isActive: boolean;
  isGlobal: boolean;
};

type HotelOption = {
  id: string;
  name: string;
};

type UserDetails = {
  name: string;
  email: string;
  phone: string | null;
  status: string;
  assignment: {
    roleId: string;
    hotelId: string | null;
  } | null;
};

type Invitation = {
  email: string;
  url: string;
};

type UserFormClientProps = {
  userId: string | null;
};

const fieldClassName =
  "h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
const labelClassName = "text-[13px] leading-[18px] font-medium text-on-surface";

export function UserFormClient({ userId }: UserFormClientProps) {
  const router = useRouter();
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [hotels, setHotels] = useState<HotelOption[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [roleId, setRoleId] = useState("");
  const [hotelId, setHotelId] = useState("");
  const [status, setStatus] = useState("invited");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [invitationCopied, setInvitationCopied] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordNotice, setPasswordNotice] = useState("");
  const [passwordChanged, setPasswordChanged] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadForm() {
      setIsLoading(true);
      setLoadError("");
      try {
        const responses = await Promise.all([
          fetch("/api/roles"),
          fetch("/api/hotels?status=active"),
        ]);
        const [roleData, hotelData] = await Promise.all([
          readApiData<{ roles: RoleOption[] }>(responses[0], "Unable to load role options."),
          readApiData<{ hotels: HotelOption[] }>(
            responses[1],
            "Unable to load organisation options.",
          ),
        ]);
        const activeRoles = roleData.roles.filter((role) => role.isActive);
        if (!activeRoles.length) throw new Error("No active roles are available.");

        let nextRoleId = activeRoles[0].id;
        if (userId) {
          const userResponse = await fetch(`/api/users/${encodeURIComponent(userId)}`);
          const userData = await readApiData<{ user: UserDetails }>(
            userResponse,
            "Unable to load this user.",
          );
          const managedUser = userData.user;
          nextRoleId = managedUser.assignment?.roleId ?? nextRoleId;
          if (active) {
            setName(managedUser.name);
            setEmail(managedUser.email);
            setPhone(managedUser.phone ?? "");
            setStatus(managedUser.status);
            setHotelId(managedUser.assignment?.hotelId ?? "");
          }
        } else if (active) {
          setName("");
          setEmail("");
          setPhone("");
          setStatus("invited");
          setHotelId("");
        }

        if (active) {
          setRoles(activeRoles);
          setHotels(hotelData.hotels);
          setRoleId(nextRoleId);
        }
      } catch (loadFailure) {
        if (active) setLoadError(getErrorMessage(loadFailure, "Unable to load user form."));
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadForm();
    return () => {
      active = false;
    };
  }, [userId]);

  const selectedRole = useMemo(() => roles.find((role) => role.id === roleId), [roleId, roles]);
  const isPendingInvitation = status === "invited";
  const isEnabled = status === "active";
  const statusBadgeClass =
    status === "active"
      ? "bg-success-container text-on-success-container"
      : status === "invited"
        ? "bg-warning-container text-on-warning-container"
        : "bg-error-container text-on-error-container";
  const statusBadgeLabel = userId
    ? status === "active"
      ? "Active"
      : status === "suspended"
        ? "Suspended"
        : "Invitation pending"
    : "Invitation pending";
  const statusHelp = !userId
    ? "The user will activate their account from the invitation link."
    : isPendingInvitation
      ? "Invitation pending"
      : isEnabled
        ? "Enabled (Active)"
        : "Disabled (Suspended)";

  async function submitUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!selectedRole) {
      setError("Choose an active role.");
      return;
    }
    if (!selectedRole.isGlobal && !hotelId) {
      setError("Choose an organisation for this role.");
      return;
    }

    const payload: {
      name: string;
      phone: string | null;
      roleId: string;
      hotelId: string | null;
      email?: string;
      status?: string;
    } = {
      name: name.trim(),
      phone: phone.trim() || null,
      roleId: selectedRole.id,
      hotelId: selectedRole.isGlobal ? null : hotelId,
    };
    if (!userId) payload.email = email.trim();
    else if (!isPendingInvitation) payload.status = status;

    setIsSaving(true);
    try {
      const response = await fetch(
        userId ? `/api/users/${encodeURIComponent(userId)}` : "/api/users",
        {
          method: userId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (userId) {
        await readApiData<{ user: UserDetails }>(response, "Unable to save user.");
        router.push("/dashboard/all-users");
      } else {
        const result = await readApiData<{
          invitationUrl: string;
          user: { email: string };
        }>(response, "Unable to create invitation.");
        setInvitation({ email: result.user.email, url: result.invitationUrl });
        setInvitationCopied(false);
      }
    } catch (saveFailure) {
      setError(getErrorMessage(saveFailure, "Unable to save user."));
    } finally {
      setIsSaving(false);
    }
  }

  async function changePassword() {
    setPasswordNotice("");
    setPasswordChanged(false);
    if (newPassword.length < 12 || newPassword.length > 128) {
      setPasswordNotice("Password must be between 12 and 128 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordNotice("The passwords do not match.");
      return;
    }
    if (!userId) return;

    setIsChangingPassword(true);
    try {
      await readApiData<{ passwordChanged: boolean }>(
        await fetch(`/api/users/${encodeURIComponent(userId)}/password`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: newPassword }),
        }),
        "Unable to change password.",
      );
      setPasswordChanged(true);
      setPasswordNotice("Password changed successfully.");
      setNewPassword("");
      setConfirmPassword("");
    } catch (passwordFailure) {
      setPasswordNotice(getErrorMessage(passwordFailure, "Unable to change password."));
    } finally {
      setIsChangingPassword(false);
    }
  }

  async function copyInvitation() {
    if (!invitation) return;
    try {
      await navigator.clipboard.writeText(invitation.url);
      setInvitationCopied(true);
    } catch (copyFailure) {
      setError(getErrorMessage(copyFailure, "Unable to copy the invitation link."));
    }
  }

  return (
    <main className="flex max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <div className="sticky top-16 z-10 -mx-4 -mt-4 flex flex-col gap-3 border-b border-border bg-surface/95 px-4 py-3 backdrop-blur-sm sm:-mx-6 sm:-mt-6 sm:px-6">
        <Link
          href="/dashboard/all-users"
          className="w-fit text-sm text-on-surface-muted hover:text-primary"
        >
          <svg
            aria-hidden="true"
            className="mr-1 inline size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5m7 7-7-7 7-7" />
          </svg>
          Back to All Users
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <h1 className="text-[26px] leading-8 font-semibold tracking-tight text-on-surface">
              {userId ? "Edit User" : "Invite User"}
            </h1>
            <p className="text-sm text-on-surface-muted">
              Invite staff members, assign their role at V Convention, and manage account access.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <span className="inline-flex items-center rounded-full bg-surface-muted px-3 py-1.5 text-xs text-on-surface-muted">
              {userId ? `Edit: ${name || "User"}` : "Invite User"}
            </span>
            {!invitation ? (
              <>
                <Link
                  href="/dashboard/all-users"
                  className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-4 text-sm text-on-surface hover:bg-surface-muted"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  form="user-form"
                  disabled={isLoading || Boolean(loadError) || isSaving}
                  className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
                >
                  {isSaving ? "Saving..." : userId ? "Save User" : "Create Invitation"}
                </button>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {loadError ? (
        <p
          role="alert"
          className="rounded-control bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          {loadError}
        </p>
      ) : null}
      {error ? (
        <p
          role="status"
          className="rounded-control bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          {error}
        </p>
      ) : null}
      {isLoading ? (
        <p role="status" className="text-sm text-on-surface-muted">
          Loading user details...
        </p>
      ) : null}

      {invitation ? (
        <div className="rounded-control border border-success bg-success-container p-4 text-on-success-container">
          <p className="font-medium">
            Invitation created. Copy this one-time setup link and share it with {invitation.email}.
          </p>
          <input
            readOnly
            value={invitation.url}
            aria-label="Invitation link"
            className="mt-3 h-10 w-full rounded-control border border-border bg-white px-3 text-sm text-on-surface"
          />
          <button
            type="button"
            onClick={() => void copyInvitation()}
            className="mt-3 rounded-control bg-primary px-4 py-2 text-sm font-medium text-on-primary"
          >
            {invitationCopied ? "Copied" : "Copy invitation link"}
          </button>
          <p className="mt-2 text-xs">This link expires in 7 days and can only be used once.</p>
        </div>
      ) : (
        <form
          id="user-form"
          onSubmit={(event) => void submitUser(event)}
          className="flex flex-col gap-6 rounded-card border border-border bg-surface-card p-4 sm:p-6"
        >
          <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-lg leading-6 font-semibold text-on-surface">
                  Staff Account &amp; Role
                </h2>
                <p className="mt-1 text-xs text-on-surface-muted">
                  Credentials and organisation-scoped permissions.
                </p>
              </div>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs ${statusBadgeClass}`}
              >
                {statusBadgeLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="user-name" className={labelClassName}>
                  Full Name
                </label>
                <input
                  id="user-name"
                  type="text"
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className={fieldClassName}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="user-email" className={labelClassName}>
                  Work Email
                </label>
                <input
                  id="user-email"
                  type="email"
                  required
                  readOnly={Boolean(userId)}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={`${fieldClassName} ${userId ? "bg-surface-muted" : ""}`}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="user-role" className={labelClassName}>
                  Assigned Role
                </label>
                <select
                  id="user-role"
                  required
                  value={roleId}
                  onChange={(event) => {
                    setRoleId(event.target.value);
                    setHotelId("");
                  }}
                  className={fieldClassName}
                >
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </select>
              </div>
              {selectedRole && !selectedRole.isGlobal ? (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="user-organisation" className={labelClassName}>
                    Organisation
                  </label>
                  <select
                    id="user-organisation"
                    required
                    value={hotelId}
                    onChange={(event) => setHotelId(event.target.value)}
                    className={fieldClassName}
                  >
                    <option value="">Select an organisation</option>
                    {hotels.map((hotel) => (
                      <option key={hotel.id} value={hotel.id}>
                        {hotel.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="user-phone" className={labelClassName}>
                  Phone Number
                </label>
                <input
                  id="user-phone"
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  className={fieldClassName}
                />
              </div>
            </div>
          </section>

          <section className="border-t border-border pt-4">
            <div className="flex flex-col justify-between gap-3 rounded-control border border-border bg-surface p-4 sm:flex-row sm:items-center">
              <div>
                <p className={labelClassName}>Account Access Status</p>
                <p className="mt-1 text-xs text-on-surface-muted">
                  {isPendingInvitation
                    ? statusHelp
                    : "Disable to immediately revoke dashboard login without deleting audit history."}
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={isEnabled}
                  disabled={!userId || isPendingInvitation}
                  onChange={(event) => setStatus(event.target.checked ? "active" : "suspended")}
                  className="h-4 w-4 rounded border-border text-primary focus:ring-primary/30"
                />
                <span className="text-[13px] leading-[18px] font-medium text-on-surface">
                  {statusHelp}
                </span>
              </label>
            </div>
          </section>

          {userId && !isPendingInvitation ? (
            <section className="flex flex-col gap-4 border-t border-border pt-4">
              <div>
                <h2 className="text-lg leading-6 font-semibold text-on-surface">Change Password</h2>
                <p className="mt-1 text-sm text-on-surface-muted">
                  Set a new password for this user. They will need it the next time they sign in.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="new-password" className={labelClassName}>
                    New Password
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    minLength={12}
                    maxLength={128}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    className={fieldClassName}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="confirm-password" className={labelClassName}>
                    Confirm New Password
                  </label>
                  <input
                    id="confirm-password"
                    type="password"
                    minLength={12}
                    maxLength={128}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    className={fieldClassName}
                  />
                </div>
              </div>
              {passwordNotice ? (
                <p
                  role="status"
                  className={`rounded-control px-4 py-3 text-sm ${
                    passwordChanged
                      ? "bg-success-container text-on-success-container"
                      : "bg-error-container text-on-error-container"
                  }`}
                >
                  {passwordNotice}
                </p>
              ) : null}
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isChangingPassword}
                  onClick={() => void changePassword()}
                  className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
                >
                  {isChangingPassword ? "Changing Password..." : "Change Password"}
                </button>
              </div>
            </section>
          ) : null}

          <footer className="flex justify-end gap-3 border-t border-border pt-4">
            <Link
              href="/dashboard/all-users"
              className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-4 text-sm text-on-surface hover:bg-surface-muted"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isLoading || Boolean(loadError) || isSaving}
              className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
            >
              {isSaving ? "Saving..." : userId ? "Save User" : "Create Invitation"}
            </button>
          </footer>
        </form>
      )}
    </main>
  );
}

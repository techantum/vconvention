"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { getErrorMessage, readApiData } from "../user-management-api";
import { isValidPassword } from "@/lib/validations/management";
import { PhoneInput } from "@/components/ui/phone-input";
import { Select } from "@/components/ui/select";
import { PermissionGate } from "@/components/permissions/permission-gate";
import {
  formatPhoneValue,
  splitPhoneNumber,
  validateNationalMobile,
} from "@/lib/utils/phone";

type RoleOption = {
  id: string;
  key: string;
  name: string;
  isActive: boolean;
  isGlobal: boolean;
  assignedUserCount: number;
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
    roleKey: string;
    hotelId: string | null;
  } | null;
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
  const [phoneCountryCode, setPhoneCountryCode] = useState("+91");
  const [phone, setPhone] = useState("");
  const [roleId, setRoleId] = useState("");
  const [currentAssignedRoleId, setCurrentAssignedRoleId] = useState("");
  const [isSuperAdminAccount, setIsSuperAdminAccount] = useState(false);
  const [hotelId, setHotelId] = useState("");
  const [status, setStatus] = useState("active");
  const [password, setPassword] = useState("");
  const [confirmCreatePassword, setConfirmCreatePassword] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordNotice, setPasswordNotice] = useState("");
  const [passwordChanged, setPasswordChanged] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [nameError, setNameError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [roleError, setRoleError] = useState("");
  const [organisationError, setOrganisationError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");
  const [newPasswordError, setNewPasswordError] = useState("");
  const [confirmNewPasswordError, setConfirmNewPasswordError] = useState("");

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
        let nextCurrentAssignedRoleId = "";
        if (userId) {
          const userResponse = await fetch(`/api/users/${encodeURIComponent(userId)}`);
          const userData = await readApiData<{ user: UserDetails }>(
            userResponse,
            "Unable to load this user.",
          );
          const managedUser = userData.user;
          nextCurrentAssignedRoleId = managedUser.assignment?.roleId ?? "";
          if (active) {
            const splitPhone = splitPhoneNumber(managedUser.phone);
            setName(managedUser.name);
            setEmail(managedUser.email);
            setPhoneCountryCode(splitPhone.countryCode);
            setPhone(splitPhone.nationalNumber);
            setStatus(managedUser.status);
            setHotelId(managedUser.assignment?.hotelId ?? "");
            setIsSuperAdminAccount(managedUser.assignment?.roleKey === "super_admin");
          }
        } else if (active) {
          setName("");
          setEmail("");
          setPhoneCountryCode("+91");
          setPhone("");
          setStatus("active");
          setPassword("");
          setConfirmCreatePassword("");
          setHotelId("");
          setIsSuperAdminAccount(false);
        }

        const assignableRoles = activeRoles.filter(
          (role) =>
            role.key !== "super_admin" ||
            role.assignedUserCount === 0 ||
            role.id === nextCurrentAssignedRoleId,
        );
        if (!assignableRoles.length) {
          throw new Error("No assignable active roles are available.");
        }
        const nextRoleId =
          assignableRoles.find((role) => role.id === nextCurrentAssignedRoleId)?.id ??
          assignableRoles[0].id;

        if (active) {
          setRoles(activeRoles);
          setHotels(hotelData.hotels);
          setRoleId(nextRoleId);
          setCurrentAssignedRoleId(nextCurrentAssignedRoleId);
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
  const isEnabled = status === "active";
  const statusBadgeClass =
    status === "active"
      ? "bg-success-container text-on-success-container"
      : "bg-error-container text-on-error-container";
  const statusBadgeLabel = userId
    ? status === "active"
      ? "Active"
      : "Suspended"
    : "Active";
  const statusHelp = isEnabled ? "Enabled (Active)" : "Disabled (Suspended)";

  async function submitUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNameError("");
    setEmailError("");
    setPhoneError("");
    setRoleError("");
    setOrganisationError("");
    setPasswordError("");
    setConfirmPasswordError("");

    let hasFieldError = false;
    if (!name.trim()) {
      setNameError("Please enter a valid name.");
      hasFieldError = true;
    }
    if (!userId && !email.trim()) {
      setEmailError("Please enter a valid email.");
      hasFieldError = true;
    } else if (!userId && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setEmailError("Please enter a valid email.");
      hasFieldError = true;
    }
    if (!selectedRole) {
      setRoleError("Please select a role.");
      hasFieldError = true;
    }
    if (selectedRole && !selectedRole.isGlobal && !hotelId) {
      setOrganisationError("Please select an organisation.");
      hasFieldError = true;
    }
    const nextPhoneError = validateNationalMobile(phoneCountryCode, phone, {
      invalidMessage: "Please enter a valid mobile number.",
    });
    if (nextPhoneError) {
      setPhoneError(nextPhoneError);
      hasFieldError = true;
    }
    if (!userId) {
      if (!isValidPassword(password)) {
        setPasswordError(
          "Password must be at least 8 characters and include one uppercase letter, one number, one symbol, and no spaces.",
        );
        hasFieldError = true;
      }
      if (password !== confirmCreatePassword) {
        setConfirmPasswordError("The passwords do not match.");
        hasFieldError = true;
      }
    }
    if (hasFieldError || !selectedRole) return;

    const payload: {
      name: string;
      phone: string | null;
      roleId: string;
      hotelId: string | null;
      email?: string;
      password?: string;
      status?: string;
    } = {
      name: name.trim(),
      phone: formatPhoneValue(phoneCountryCode, phone) || null,
      roleId: selectedRole.id,
      hotelId: selectedRole.isGlobal ? null : hotelId,
    };
    if (!userId) {
      payload.email = email.trim();
      payload.password = password;
    } else {
      payload.status = status;
    }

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
        await readApiData<{ user: UserDetails }>(response, "Unable to create user.");
        router.push("/dashboard/all-users");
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
    setNewPasswordError("");
    setConfirmNewPasswordError("");
    if (!isValidPassword(newPassword)) {
      setNewPasswordError(
        "Password must be at least 8 characters and include one uppercase letter, one number, one symbol, and no spaces.",
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setConfirmNewPasswordError("The passwords do not match.");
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

  return (
    <main className="flex w-full flex-1 flex-col gap-6 p-4 sm:p-6">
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
              {userId ? "Edit User" : "Create User"}
            </h1>
            <p className="text-sm text-on-surface-muted">
              Create staff accounts, assign roles at V Convention, and manage account access.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <span className="inline-flex items-center rounded-full bg-surface-muted px-3 py-1.5 text-xs text-on-surface-muted">
              {userId ? `Edit: ${name || "User"}` : "Create User"}
            </span>
            <Link
              href="/dashboard/all-users"
              className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-4 text-sm text-on-surface hover:bg-surface-muted"
            >
              Cancel
            </Link>
            <PermissionGate permission={userId ? "users.update" : "users.create"}>
              <button
                type="submit"
                form="user-form"
                disabled={isLoading || Boolean(loadError) || isSaving}
                className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
              >
                {isSaving ? "Saving..." : userId ? "Save User" : "Create User"}
              </button>
            </PermissionGate>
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

      <form
        id="user-form"
        noValidate
        onSubmit={(event) => void submitUser(event)}
        className="flex w-full flex-col gap-6 rounded-card border border-border bg-surface-card p-4 sm:p-6"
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
                  aria-invalid={Boolean(nameError)}
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setNameError("");
                  }}
                  className={fieldClassName}
                />
                {nameError ? (
                  <p className="text-xs text-red-600">{nameError}</p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="user-email" className={labelClassName}>
                  Work Email
                </label>
                <input
                  id="user-email"
                  type="text"
                  aria-invalid={Boolean(emailError)}
                  readOnly={Boolean(userId)}
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setEmailError("");
                  }}
                  className={`${fieldClassName} ${userId ? "bg-surface-muted" : ""}`}
                />
                {emailError ? (
                  <p className="text-xs text-red-600">{emailError}</p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="user-role" className={labelClassName}>
                  Assigned Role
                </label>
                <Select
                  id="user-role"
                  aria-label="Assigned Role"
                  aria-invalid={Boolean(roleError)}
                  value={roleId}
                  onChange={(event) => {
                    setRoleId(event.target.value);
                    setHotelId("");
                    setRoleError("");
                  }}
                  wrapperClassName="relative w-full"
                  className="w-full"
                >
                  {roles.map((role) => {
                    const superAdminAlreadyAssigned =
                      role.key === "super_admin" &&
                      role.assignedUserCount > 0 &&
                      role.id !== currentAssignedRoleId;
                    return (
                      <option
                        key={role.id}
                        value={role.id}
                        disabled={superAdminAlreadyAssigned}
                      >
                        {role.name}
                        {superAdminAlreadyAssigned ? " (already assigned)" : ""}
                      </option>
                    );
                  })}
                </Select>
                {roleError ? (
                  <p className="text-xs text-red-600">{roleError}</p>
                ) : null}
              </div>
              {selectedRole && !selectedRole.isGlobal ? (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="user-organisation" className={labelClassName}>
                    Organisation
                  </label>
                  <Select
                    id="user-organisation"
                    aria-label="Organisation"
                    aria-invalid={Boolean(organisationError)}
                    value={hotelId}
                    onChange={(event) => {
                      setHotelId(event.target.value);
                      setOrganisationError("");
                    }}
                    wrapperClassName="relative w-full"
                    className="w-full"
                  >
                    <option value="">Select an organisation</option>
                    {hotels.map((hotel) => (
                      <option key={hotel.id} value={hotel.id}>
                        {hotel.name}
                      </option>
                    ))}
                  </Select>
                  {organisationError ? (
                    <p className="text-xs text-red-600">{organisationError}</p>
                  ) : null}
                </div>
              ) : null}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="user-phone" className={labelClassName}>
                  Phone Number
                </label>
                <PhoneInput
                  id="user-phone"
                  countryCode={phoneCountryCode}
                  nationalNumber={phone}
                  hasError={Boolean(phoneError)}
                  onPhoneChange={(nextCode, nextNumber) => {
                    setPhoneCountryCode(nextCode);
                    setPhone(nextNumber);
                    setPhoneError("");
                  }}
                />
                {phoneError ? (
                  <p className="text-xs text-red-600">{phoneError}</p>
                ) : null}
              </div>
              {!userId ? (
                <div className="grid grid-cols-1 gap-4 md:col-span-2 md:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="user-password" className={labelClassName}>
                      Password
                    </label>
                    <input
                      id="user-password"
                      type="password"
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      aria-invalid={Boolean(passwordError)}
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value.replace(/\s/g, ""));
                        setPasswordError("");
                      }}
                      className={fieldClassName}
                    />
                    {passwordError ? (
                      <p className="text-xs text-red-600">{passwordError}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="confirm-user-password" className={labelClassName}>
                      Confirm Password
                    </label>
                    <input
                      id="confirm-user-password"
                      type="password"
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      aria-invalid={Boolean(confirmPasswordError)}
                      value={confirmCreatePassword}
                      onChange={(event) => {
                        setConfirmCreatePassword(event.target.value.replace(/\s/g, ""));
                        setConfirmPasswordError("");
                      }}
                      className={fieldClassName}
                    />
                    {confirmPasswordError ? (
                      <p className="text-xs text-red-600">{confirmPasswordError}</p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          </section>

          <section className="border-t border-border pt-4">
            <div className="flex flex-col justify-between gap-3 rounded-control border border-border bg-surface p-4 sm:flex-row sm:items-center">
              <div>
                <p className={labelClassName}>Account Access Status</p>
                <p className="mt-1 text-xs text-on-surface-muted">
                  {isSuperAdminAccount
                    ? isEnabled
                      ? "The Super Admin account cannot be disabled."
                      : "This Super Admin account must be enabled."
                    : "Disable to immediately revoke dashboard login without deleting audit history."}
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={isEnabled}
                  disabled={!userId || isLoading || (isSuperAdminAccount && isEnabled)}
                  onChange={(event) => setStatus(event.target.checked ? "active" : "suspended")}
                  className="h-4 w-4 rounded border-border text-primary focus:ring-primary/30"
                />
                <span className="text-[13px] leading-[18px] font-medium text-on-surface">
                  {statusHelp}
                </span>
              </label>
            </div>
          </section>

          {userId ? (
            <section className="flex flex-col gap-4 border-t border-border pt-4">
              <div>
                <h2 className="text-lg leading-6 font-semibold text-on-surface">Change Password</h2>
                <p className="mt-1 text-sm text-on-surface-muted">
                  Set an initial password or replace the current one. Setting a password activates
                  legacy pending invitations.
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
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    aria-invalid={Boolean(newPasswordError)}
                    value={newPassword}
                    onChange={(event) => {
                      setNewPassword(event.target.value.replace(/\s/g, ""));
                      setNewPasswordError("");
                    }}
                    className={fieldClassName}
                  />
                  {newPasswordError ? (
                    <p className="text-xs text-red-600">{newPasswordError}</p>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="confirm-password" className={labelClassName}>
                    Confirm New Password
                  </label>
                  <input
                    id="confirm-password"
                    type="password"
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    aria-invalid={Boolean(confirmNewPasswordError)}
                    value={confirmPassword}
                    onChange={(event) =>
                      {
                        setConfirmPassword(event.target.value.replace(/\s/g, ""));
                        setConfirmNewPasswordError("");
                      }
                    }
                    className={fieldClassName}
                  />
                  {confirmNewPasswordError ? (
                    <p className="text-xs text-red-600">{confirmNewPasswordError}</p>
                  ) : null}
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
                  {isChangingPassword ? "Saving Password..." : "Set / Change Password"}
                </button>
              </div>
            </section>
          ) : null}

        </form>
    </main>
  );
}

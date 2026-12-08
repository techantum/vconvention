"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import {
  formatIdNumberInput,
  validateIdNumberForType,
} from "@/lib/validations/guests";
import { SmartSelect, type SmartSelectOption } from "../all-reservations/page-content";

type GuestSegment = "vip" | "corporate" | "repeat" | "regular";
type GuestIdProofType = "aadhaar" | "passport" | "dl";
type GuestStatus = "active" | "disabled";

type GuestDetailDto = {
  id: string;
  guestCode: string;
  fullName: string;
  phone: string;
  email: string;
  segment: GuestSegment;
  segmentLabel: string;
  idProofType: GuestIdProofType;
  idNumber: string;
  kycVerified: boolean;
  kycLabel: string;
  status: GuestStatus;
};

type GuestFieldName =
  | "fullName"
  | "phone"
  | "email"
  | "segment"
  | "idProofType"
  | "idNumber";

const FLASH_TOAST_KEY = "vconvention.guests.flashToast";

const GUEST_TIER_OPTIONS: readonly SmartSelectOption[] = [
  { value: "vip", label: "VIP Repeat Guest" },
  { value: "corporate", label: "Corporate Account" },
  { value: "repeat", label: "Repeat Guest" },
  { value: "regular", label: "Regular" },
];

const ID_PROOF_OPTIONS: readonly SmartSelectOption[] = [
  { value: "aadhaar", label: "Aadhaar Card" },
  { value: "passport", label: "Passport" },
  { value: "dl", label: "Driving License" },
];

class ApiRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    data?: T;
    error?: { message?: string; details?: Array<{ message?: string }> };
  };
  if (!res.ok || !body?.ok || body.data === undefined) {
    let errMsg = body?.error?.message || "Request failed";
    if (Array.isArray(body?.error?.details) && body.error.details.length > 0) {
      errMsg = body.error.details[0]?.message || errMsg;
    }
    throw new ApiRequestError(errMsg, res.status);
  }
  return body.data;
}

function inputClass(hasError: boolean, extra = ""): string {
  return `h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border font-body text-body-md focus:outline-none ${extra} ${hasError
      ? "border-error focus:border-error focus:ring-2 focus:ring-error/20"
      : "border-border focus:border-primary focus:ring-2 focus:ring-primary/20"
    }`;
}

export function AddEditGuestContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id") ?? "";
  const queryMode = (searchParams.get("mode") ?? "").toLowerCase();
  const isAddMode = !queryId || queryMode === "add";

  const [loading, setLoading] = useState(!isAddMode);
  const [guest, setGuest] = useState<GuestDetailDto | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [segment, setSegment] = useState("");
  const [idProofType, setIdProofType] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [loadedMaskedId, setLoadedMaskedId] = useState("");
  const [loadedIdProofType, setLoadedIdProofType] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Partial<Record<GuestFieldName, string>>>({});
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const clearFieldError = useCallback((field: GuestFieldName) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const setFieldError = useCallback((field: GuestFieldName, msg: string | null) => {
    setFieldErrors((prev) => {
      if (!msg) {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      }
      if (prev[field] === msg) return prev;
      return { ...prev, [field]: msg };
    });
  }, []);

  const resetFormForAdd = useCallback(() => {
    setGuest(null);
    setFullName("");
    setPhone("");
    setEmail("");
    setSegment("");
    setIdProofType("");
    setIdNumber("");
    setLoadedMaskedId("");
    setLoadedIdProofType("");
    setFieldErrors({});
    setErrorBanner(null);
    setIsSaving(false);
    setToast(null);
    setLoading(false);
  }, []);

  const loadGuestForEdit = useCallback(
    async (guestId: string) => {
      setLoading(true);
      setIsSaving(false);
      setToast(null);
      setErrorBanner(null);
      try {
        const data = await apiJson<{ guest: GuestDetailDto }>(
          `/api/guests/${encodeURIComponent(guestId)}`,
        );
        const g = data.guest;
        setGuest(g);
        setFullName(g.fullName);
        setPhone(g.phone);
        setEmail(g.email);
        setSegment(g.segment);
        setIdProofType(g.idProofType);
        setIdNumber(g.idNumber ?? "");
        setLoadedIdProofType(g.idProofType);
        setLoadedMaskedId(g.idNumber ?? "");
        setFieldErrors({});
      } catch (err: unknown) {
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setErrorBanner(err instanceof Error ? err.message : "Failed to load guest details.");
      } finally {
        setLoading(false);
      }
    },
    [router],
  );

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (isAddMode) {
        resetFormForAdd();
        return;
      }
      return loadGuestForEdit(queryId);
    });
    return () => {
      active = false;
    };
  }, [isAddMode, loadGuestForEdit, queryId, resetFormForAdd]);

  function validateSingleField(field: GuestFieldName): string | null {
    switch (field) {
      case "fullName": {
        const trimmed = fullName.trim();
        if (!trimmed) return "Full name is required.";
        if (trimmed.length < 2) return "Full name must be at least 2 characters.";
        if (!/^[\p{L}\s.'-]+$/u.test(trimmed)) {
          return "Enter a valid full name using letters and spaces.";
        }
        return null;
      }
      case "phone": {
        const cleaned = phone.trim().replace(/^\+91/, "").replace(/[\s-]/g, "");
        if (!cleaned) return "Mobile number is required.";
        if (!/^\d{10}$/.test(cleaned)) return "Mobile number must be exactly 10 digits.";
        if (!/^[6-9]\d{9}$/.test(cleaned)) {
          return "Mobile number must start with 6, 7, 8, or 9.";
        }
        return null;
      }
      case "email": {
        const trimmed = email.trim();
        if (!trimmed) return "Email address is required.";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
          return "Enter a valid email address (e.g., guest@domain.com).";
        }
        return null;
      }
      case "segment":
        return segment ? null : "Please select a guest tier.";
      case "idProofType":
        return idProofType ? null : "Please select an ID proof type.";
      case "idNumber": {
        const isUnchangedMasked =
          !isAddMode &&
          Boolean(loadedMaskedId) &&
          idProofType === loadedIdProofType &&
          idNumber.trim().toUpperCase() === loadedMaskedId.trim().toUpperCase();
        return validateIdNumberForType(idProofType, idNumber, isUnchangedMasked);
      }
    }
  }

  function idNumberPlaceholder(): string {
    switch (idProofType) {
      case "aadhaar":
        return "e.g. 1234 5678 9012";
      case "dl":
        return "e.g. TS-1420200012345";
      case "passport":
        return "e.g. K1234567";
      default:
        return "Select ID proof type first";
    }
  }

  function handleIdProofTypeChange(nextType: string) {
    if (nextType !== idProofType) {
      setIdProofType(nextType);
      setIdNumber("");
      clearFieldError("idProofType");
      clearFieldError("idNumber");
    }
  }

  function handleFieldBlur(field: GuestFieldName) {
    setFieldError(field, validateSingleField(field));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || (!isAddMode && !guest)) return;

    const fieldsToCheck: GuestFieldName[] = [
      "fullName",
      "phone",
      "email",
      "segment",
      "idProofType",
      "idNumber",
    ];
    const nextErrors: Partial<Record<GuestFieldName, string>> = {};
    for (const f of fieldsToCheck) {
      const msg = validateSingleField(f);
      if (msg) nextErrors[f] = msg;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      showToast("Please fix the highlighted fields.", true);
      return;
    }

    setFieldErrors({});
    setErrorBanner(null);
    setIsSaving(true);
    try {
      const cleanedPhone = phone.trim().replace(/^\+91/, "").replace(/[\s-]/g, "");
      const payload = {
        fullName: fullName.trim(),
        phone: cleanedPhone,
        email: email.trim().toLowerCase(),
        segment,
        idProofType,
        idNumber: idNumber.trim() || null,
      };

      const res = isAddMode
        ? await apiJson<{ guest: GuestDetailDto }>("/api/guests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
        : await apiJson<{ guest: GuestDetailDto }>(
          `/api/guests/${encodeURIComponent(guest!.id)}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
        );

      const successMessage = isAddMode
        ? `Guest ${res.guest.fullName} added successfully.`
        : `Guest ${res.guest.fullName} updated successfully.`;

      try {
        window.sessionStorage.setItem(FLASH_TOAST_KEY, successMessage);
      } catch {
        // Ignore storage errors
      }
      setIsSaving(false);
      setToast(null);
      router.replace("/dashboard/guest-management");
    } catch (err: unknown) {
      setIsSaving(false);
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      const msg = err instanceof Error ? err.message : "Failed to save guest profile.";
      setErrorBanner(msg);
      showToast(msg, true);
    }
  }

  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl w-full">
      <div className="sticky top-16 z-10 -mx-gutter-xl -mt-gutter-xl flex flex-col gap-gutter-sm border-b border-border bg-surface/95 px-gutter-xl py-gutter-md backdrop-blur-sm">
        <button
          type="button"
          onClick={() => router.push("/dashboard/guest-management")}
          className="inline-flex items-center gap-gutter-xs text-on-surface-muted hover:text-primary w-fit cursor-pointer"
        >
          <svg
            className="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          <span data-design-text-token="label-md" className="font-label text-label-md">
            {"Back to Guest Management"}
          </span>
        </button>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1
              data-design-text-token="page-title"
              className="font-title text-page-title text-on-surface"
            >
              {isAddMode ? "Add Guest" : "Edit Guest"}
            </h1>
            <p
              data-design-text-token="body-md"
              className="font-body text-body-md text-on-surface-muted"
            >
              {"Maintain guest KYC details, VIP tier, corporate GSTIN, and booking eligibility."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm lg:shrink-0">
            {!isAddMode ? (
              <div className="inline-flex items-center p-1 rounded-control bg-surface-muted border border-border">
                <PermissionGate permission="guest_management.update">
                  <button
                    type="button"
                    aria-current="page"
                    className="px-gutter-md py-1.5 rounded-control bg-surface-card text-on-surface border border-border shadow-sm font-label text-label-md cursor-pointer"
                  >
                    <span data-design-text-token="label-md">
                      {guest ? `Edit: ${guest.fullName}` : "Edit"}
                    </span>
                  </button>
                </PermissionGate>
                <PermissionGate permission="guest_management.create">
                  <button
                    type="button"
                    onClick={() => router.push("/dashboard/add-edit-guest?mode=add")}
                    className="px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface font-label text-label-md cursor-pointer"
                  >
                    <span data-design-text-token="label-md">{"Add Guest"}</span>
                  </button>
                </PermissionGate>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => router.push("/dashboard/guest-management")}
              className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
            >
              <span data-design-text-token="label-md">{"Cancel"}</span>
            </button>
            <button
              type="submit"
              form="guest-form"
              disabled={loading || (!isAddMode && !guest) || isSaving}
              className={`inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md disabled:opacity-60 cursor-pointer ${isSaving ? "cursor-wait" : ""
                }`}
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
              <span data-design-text-token="label-md">
                {isSaving ? "Saving..." : "Save Guest"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {errorBanner ? (
        <div
          role="alert"
          className="px-gutter-lg py-gutter-md rounded-control border border-error/30 bg-error-container text-on-error-container font-body text-body-md"
        >
          {errorBanner}
        </div>
      ) : null}

      <form
        id="guest-form"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-xl"
      >
        <section className="flex flex-col gap-gutter-lg">
          <div className="pb-gutter-md border-b border-border flex items-center justify-between">
            <div>
              <h2
                data-design-text-token="section-heading"
                className="font-section text-section-heading text-on-surface"
              >
                {"Guest Profile & KYC"}
              </h2>
              <p
                data-design-text-token="supporting-sm"
                className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5"
              >
                {"Verified identity used for fast check-in and GST invoicing."}
              </p>
            </div>
            {!isAddMode && guest ? (
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${guest.status === "disabled"
                    ? "bg-surface-muted text-on-surface-muted"
                    : "bg-success-container text-on-success-container"
                  }`}
              >
                <span data-design-text-token="supporting-sm">
                  {guest.status === "disabled" ? "Disabled" : "Active"}
                </span>
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gst-name"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Full Name"}
              </label>
              <input
                id="gst-name"
                type="text"
                disabled={loading || (!isAddMode && !guest)}
                placeholder="Enter guest full name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  clearFieldError("fullName");
                }}
                onBlur={() => handleFieldBlur("fullName")}
                className={inputClass(Boolean(fieldErrors.fullName))}
              />
              {fieldErrors.fullName ? (
                <p
                  role="alert"
                  className="font-supporting text-supporting-sm text-on-error-container"
                >
                  {fieldErrors.fullName}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gst-phone"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Mobile Number"}
              </label>
              <input
                id="gst-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                disabled={loading || (!isAddMode && !guest)}
                placeholder="Enter 10-digit mobile number (starts with 6-9)"
                value={phone}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 10);
                  setPhone(digitsOnly);
                  clearFieldError("phone");
                }}
                onBlur={() => handleFieldBlur("phone")}
                className={inputClass(Boolean(fieldErrors.phone), "tabular-nums")}
              />
              {fieldErrors.phone ? (
                <p
                  role="alert"
                  className="font-supporting text-supporting-sm text-on-error-container"
                >
                  {fieldErrors.phone}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gst-email"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Email Address"}
              </label>
              <input
                id="gst-email"
                type="email"
                disabled={loading || (!isAddMode && !guest)}
                placeholder="Enter email address (e.g., guest@domain.com)"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError("email");
                }}
                onBlur={() => handleFieldBlur("email")}
                className={inputClass(Boolean(fieldErrors.email))}
              />
              {fieldErrors.email ? (
                <p
                  role="alert"
                  className="font-supporting text-supporting-sm text-on-error-container"
                >
                  {fieldErrors.email}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gst-tier"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Guest Tier"}
              </label>
              <SmartSelect
                id="gst-tier"
                ariaLabel="Guest Tier"
                value={segment}
                options={GUEST_TIER_OPTIONS}
                placeholder="Select guest tier"
                disabled={loading || (!isAddMode && !guest)}
                hasError={Boolean(fieldErrors.segment)}
                onChange={(next) => {
                  setSegment(next);
                  clearFieldError("segment");
                }}
                onBlur={() => handleFieldBlur("segment")}
              />
              {fieldErrors.segment ? (
                <p
                  role="alert"
                  className="font-supporting text-supporting-sm text-on-error-container"
                >
                  {fieldErrors.segment}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gst-idtype"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"ID Proof Type"}
              </label>
              <SmartSelect
                id="gst-idtype"
                ariaLabel="ID Proof Type"
                value={idProofType}
                options={ID_PROOF_OPTIONS}
                placeholder="Select ID proof type"
                disabled={loading || (!isAddMode && !guest)}
                hasError={Boolean(fieldErrors.idProofType)}
                onChange={handleIdProofTypeChange}
                onBlur={() => handleFieldBlur("idProofType")}
              />
              {fieldErrors.idProofType ? (
                <p
                  role="alert"
                  className="font-supporting text-supporting-sm text-on-error-container"
                >
                  {fieldErrors.idProofType}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gst-idnum"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"ID Number (Masked)"}
              </label>
              <input
                id="gst-idnum"
                type="text"
                inputMode={idProofType === "aadhaar" ? "numeric" : "text"}
                maxLength={idProofType === "aadhaar" ? 14 : idProofType === "passport" ? 8 : 20}
                disabled={loading || (!isAddMode && !guest)}
                placeholder={idNumberPlaceholder()}
                value={idNumber}
                onChange={(e) => {
                  const formatted = formatIdNumberInput(idProofType, e.target.value);
                  setIdNumber(formatted);
                  clearFieldError("idNumber");
                }}
                onBlur={() => handleFieldBlur("idNumber")}
                className={inputClass(Boolean(fieldErrors.idNumber), "tabular-nums")}
              />
              {fieldErrors.idNumber ? (
                <p
                  role="alert"
                  className="font-supporting text-supporting-sm text-on-error-container"
                >
                  {fieldErrors.idNumber}
                </p>
              ) : null}
            </div>
          </div>
        </section>
        {/* <footer className="pt-gutter-lg border-t border-border flex items-center justify-end gap-gutter-md">
          <button
            type="button"
            onClick={() => router.push("/dashboard/guest-management")}
            className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
          >
            <span data-design-text-token="label-md">{"Cancel"}</span>
          </button>
          <PermissionGate permission="guest_management.update">
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
            >
              {" "}
              <i data-lucide="check" className="w-4 h-4" aria-hidden="true"></i>{" "}
              <span data-design-text-token="label-md">{"Save Guest"}</span>{" "}
            </button>
          </PermissionGate>
        </footer> */}
      </form>

      {toast ? (
        <div
          id="add-edit-guest-toast"
          role="status"
          aria-live="polite"
          style={
            toast.isError
              ? undefined
              : {
                  backgroundColor: "#DCFCE7",
                  color: "#166534",
                  borderColor: "#86EFAC",
                }
          }
          className={`fixed top-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 px-gutter-lg py-gutter-md rounded-control border shadow-lg font-label text-label-md flex items-center gap-2 ${
            toast.isError
              ? "bg-error-container text-on-error-container border-error/30"
              : ""
          }`}
        >
          {!toast.isError ? (
            <svg
              style={{ color: "#16A34A" }}
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          ) : null}
          <span>{toast.message}</span>
        </div>
      ) : null}
    </main>
  );
}

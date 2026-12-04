"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { COUNTRY_CODES } from "@/lib/constants/country-codes";

export type BrandingData = {
  companyName: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactAddress: string | null;
  primaryButtonColor: string;
  primaryButtonTextColor: string;
  secondaryButtonColor: string;
  secondaryButtonTextColor: string;
  activeStatusColor: string;
  hoverColor: string;
  fontFamily: string;
  paragraphSize: string;
  h1Size: string;
  h2Size: string;
  h3Size: string;
  h4Size: string;
  h5Size: string;
  h6Size: string;
};

type FormValues = {
  companyName: string;
  contactEmail: string;
  countryCode: string;
  contactPhone: string;
  contactAddress: string;
  primaryButtonColor: string;
  primaryButtonTextColor: string;
  secondaryButtonColor: string;
  secondaryButtonTextColor: string;
  activeStatusColor: string;
  hoverColor: string;
  fontFamily: string;
  paragraphSize: string;
  h1Size: string;
  h2Size: string;
  h3Size: string;
  h4Size: string;
  h5Size: string;
  h6Size: string;
};

type ColorFieldKey =
  | "primaryButtonColor"
  | "primaryButtonTextColor"
  | "secondaryButtonColor"
  | "secondaryButtonTextColor"
  | "activeStatusColor"
  | "hoverColor";

const COLOR_CONFIGS: {
  key: ColorFieldKey;
  label: string;
  fallback: string;
  cssVars: string[];
}[] = [
  {
    key: "primaryButtonColor",
    label: "Primary Button Colour",
    fallback: "#4F46E5",
    cssVars: ["--color-primary", "--color-primary-button"],
  },
  {
    key: "primaryButtonTextColor",
    label: "Primary Button Text Colour",
    fallback: "#FFFFFF",
    cssVars: ["--color-primary-button-text"],
  },
  {
    key: "secondaryButtonColor",
    label: "Secondary Button Colour",
    fallback: "#FFFFFF",
    cssVars: ["--color-secondary-button"],
  },
  {
    key: "secondaryButtonTextColor",
    label: "Secondary Button Text Colour",
    fallback: "#0F172A",
    cssVars: ["--color-secondary-button-text"],
  },
  {
    key: "activeStatusColor",
    label: "Active Status Colour",
    fallback: "#10B981",
    cssVars: ["--color-active-status"],
  },
  {
    key: "hoverColor",
    label: "Hover Colour",
    fallback: "#4338CA",
    cssVars: ["--color-hover"],
  },
];

const FONT_FAMILIES = [
  "Inter",
  "Poppins",
  "Roboto",
  "Open Sans",
  "Lato",
  "Montserrat",
  "Nunito",
  "Source Sans 3",
];

type TypographyFieldKey =
  | "paragraphSize"
  | "h1Size"
  | "h2Size"
  | "h3Size"
  | "h4Size"
  | "h5Size"
  | "h6Size";

const TYPOGRAPHY_FIELDS: {
  key: TypographyFieldKey;
  label: string;
  fallback: number;
  min: number;
  max: number;
  cssVar: string;
}[] = [
  { key: "paragraphSize", label: "Paragraph Size", fallback: 14, min: 10, max: 32, cssVar: "--brand-paragraph-size" },
  { key: "h1Size", label: "H1 Size", fallback: 26, min: 16, max: 64, cssVar: "--brand-h1-size" },
  { key: "h2Size", label: "H2 Size", fallback: 22, min: 14, max: 52, cssVar: "--brand-h2-size" },
  { key: "h3Size", label: "H3 Size", fallback: 18, min: 12, max: 44, cssVar: "--brand-h3-size" },
  { key: "h4Size", label: "H4 Size", fallback: 16, min: 12, max: 36, cssVar: "--brand-h4-size" },
  { key: "h5Size", label: "H5 Size", fallback: 14, min: 10, max: 30, cssVar: "--brand-h5-size" },
  { key: "h6Size", label: "H6 Size", fallback: 12, min: 8, max: 24, cssVar: "--brand-h6-size" },
];

function parsePxNumber(raw: string, fallback: number): string {
  const match = raw.trim().match(/^(\d+(?:\.\d+)?)/);
  if (!match) return String(fallback);
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) return String(fallback);
  return String(num);
}

function toPxString(raw: string, fallback: number): string {
  return `${parsePxNumber(raw, fallback)}px`;
}

const NAV_GROUPS = [
  {
    label: "Dashboard",
    items: [{ label: "Overview Dashboard", href: "/dashboard" }],
  },
  {
    label: "Hotel Management",
    items: [
      { label: "Hotels / Organisations", href: "/dashboard/hotels-organisations" },
      { label: "Room Categories", href: "/dashboard/room-categories" },
      { label: "Room Pricing", href: "/dashboard/room-pricing" },
      { label: "Room Inventory", href: "/dashboard/room-inventory" },
      { label: "Room Availability", href: "/dashboard/room-availability" },
      { label: "Room Assets & Amenities", href: "/dashboard/room-assets-amenities" },
      { label: "Service Manager Assignments", href: "/dashboard/service-manager-assignments" },
    ],
  },
  {
    label: "Reservations",
    items: [
      { label: "All Reservations", href: "/dashboard/all-reservations" },
      { label: "Availability Calendar", href: "/dashboard/availability-calendar" },
      { label: "Walk-In Booking", href: "/dashboard/walk-in-booking" },
      { label: "Guest Management", href: "/dashboard/guest-management" },
      { label: "Check-Ins", href: "/dashboard/check-ins" },
      { label: "Checkouts", href: "/dashboard/checkouts" },
      { label: "Stay Extensions", href: "/dashboard/stay-extensions" },
    ],
  },
  {
    label: "Channel Partners / OTA",
    items: [
      { label: "Channel Connections", href: "/dashboard/channel-connections" },
      { label: "OTA Reservations", href: "/dashboard/ota-reservations" },
      { label: "Room & Rate Mapping", href: "/dashboard/room-rate-mapping" },
      { label: "Availability Synchronisation", href: "/dashboard/availability-sync" },
      { label: "Synchronisation Monitor", href: "/dashboard/sync-monitor" },
    ],
  },
  {
    label: "Room Operations",
    items: [
      { label: "Room Inspections", href: "/dashboard/room-inspections" },
      { label: "Asset Checklists", href: "/dashboard/asset-checklists" },
      { label: "Amenity Checklists", href: "/dashboard/amenity-checklists" },
      { label: "Room Readiness", href: "/dashboard/room-readiness" },
      { label: "Miscellaneous Charges", href: "/dashboard/misc-charges" },
    ],
  },
  {
    label: "Payments & Billing",
    items: [
      { label: "Payment Transactions", href: "/dashboard/payment-transactions" },
      { label: "EDC Payments", href: "/dashboard/edc-payments" },
      { label: "Cash Collections", href: "/dashboard/cash-collections" },
      { label: "Invoices", href: "/dashboard/invoices" },
      { label: "Outstanding Payments", href: "/dashboard/outstanding-payments" },
    ],
  },
  {
    label: "Users & Access",
    items: [
      { label: "All Users", href: "/dashboard/all-users" },
      { label: "Roles & Permissions", href: "/dashboard/roles-permissions" },
    ],
  },
  {
    label: "Reports & Analytics",
    items: [
      { label: "Reservation Reports", href: "/dashboard/reservation-reports" },
      { label: "Occupancy Reports", href: "/dashboard/occupancy-reports" },
      { label: "Revenue Reports", href: "/dashboard/revenue-reports" },
      { label: "Payment Reports", href: "/dashboard/payment-reports" },
      { label: "GST Reports", href: "/dashboard/gst-reports" },
      { label: "OTA Reports", href: "/dashboard/ota-reports" },
      { label: "Inspection Reports", href: "/dashboard/inspection-reports" },
    ],
  },
];

const SETTINGS_GROUP = {
  label: "Settings",
  items: [
    { label: "Hotel Settings", href: "/dashboard/hotel-settings" },
    { label: "Payment Configuration", href: "/dashboard/payment-config" },
    { label: "GST Configuration", href: "/dashboard/gst-config" },
    { label: "Invoice Settings", href: "/dashboard/invoice-settings" },
    { label: "Dropdown Settings", href: "/dashboard/dropdown-settings" },
    { label: "Audit Logs", href: "/dashboard/audit-logs" },
  ],
};

function normalizeHex(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let val = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (/^#[0-9A-Fa-f]{3}$/.test(val)) {
    val = `#${val[1]}${val[1]}${val[2]}${val[2]}${val[3]}${val[3]}`;
  }
  return /^#[0-9A-Fa-f]{6}$/.test(val) ? val.toUpperCase() : null;
}

function splitPhone(raw: string | null): { countryCode: string; contactPhone: string } {
  if (!raw) return { countryCode: "+91", contactPhone: "" };
  const compact = raw.replace(/\s+/g, "");
  const sortedCodes = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length);
  for (const item of sortedCodes) {
    if (compact.startsWith(item.code)) {
      const rest = compact.slice(item.code.length).replace(/\D/g, "").slice(0, 10);
      return { countryCode: item.code, contactPhone: rest };
    }
  }
  const match = compact.match(/^(\+\d{1,4})(\d+)$/);
  if (match) {
    return { countryCode: match[1], contactPhone: match[2].slice(0, 10) };
  }
  return { countryCode: "+91", contactPhone: compact.replace(/\D/g, "").slice(0, 10) };
}

function toFormValues(data: BrandingData): FormValues {
  const phone = splitPhone(data.contactPhone);
  return {
    companyName: data.companyName || "VCONVENTION",
    contactEmail: data.contactEmail ?? "",
    countryCode: phone.countryCode,
    contactPhone: phone.contactPhone,
    contactAddress: data.contactAddress ?? "",
    primaryButtonColor: normalizeHex(data.primaryButtonColor) ?? "#4F46E5",
    primaryButtonTextColor: normalizeHex(data.primaryButtonTextColor) ?? "#FFFFFF",
    secondaryButtonColor: normalizeHex(data.secondaryButtonColor) ?? "#FFFFFF",
    secondaryButtonTextColor: normalizeHex(data.secondaryButtonTextColor) ?? "#0F172A",
    activeStatusColor: normalizeHex(data.activeStatusColor) ?? "#10B981",
    hoverColor: normalizeHex(data.hoverColor) ?? "#4338CA",
    fontFamily: data.fontFamily || "Inter",
    paragraphSize: parsePxNumber(data.paragraphSize || "14", 14),
    h1Size: parsePxNumber(data.h1Size || "26", 26),
    h2Size: parsePxNumber(data.h2Size || "22", 22),
    h3Size: parsePxNumber(data.h3Size || "18", 18),
    h4Size: parsePxNumber(data.h4Size || "16", 16),
    h5Size: parsePxNumber(data.h5Size || "14", 14),
    h6Size: parsePxNumber(data.h6Size || "12", 12),
  };
}

function applyCssVars(vars: string[], hex: string) {
  const root = document.documentElement;
  for (const name of vars) {
    root.style.setProperty(name, hex);
  }
}

function applyLiveFavicon(url: string | null) {
  if (!url) return;
  let link =
    (document.getElementById("vconvention-favicon") as HTMLLinkElement | null) ??
    (document.querySelector('link[rel~="icon"]') as HTMLLinkElement | null);
  if (!link) {
    link = document.createElement("link");
    link.id = "vconvention-favicon";
    link.rel = "icon";
    document.head.appendChild(link);
  }
  link.href = url;
}

function formatApiError(body: unknown, fallback: string): string {
  if (!body || typeof body !== "object" || !("error" in body)) return fallback;
  const err = (body as { error?: { message?: string; details?: Array<{ path?: string; message?: string }> } }).error;
  if (err && Array.isArray(err.details) && err.details.length > 0) {
    return err.details
      .map((d) => `${d.path ? `${d.path}: ` : ""}${d.message ?? "Invalid value"}`)
      .join("; ");
  }
  return err?.message || fallback;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validateContactField(
  key: "companyName" | "contactEmail" | "contactPhone",
  rawValue: string,
): string | null {
  const val = rawValue.trim();
  if (key === "companyName") {
    if (!val) return "Company name is required.";
    if (val.length > 120) return "Company name must be 120 characters or fewer.";
    return null;
  }
  if (key === "contactEmail") {
    if (!val) return null;
    return EMAIL_REGEX.test(val) ? null : "Enter a valid email address (e.g., info@example.com).";
  }
  if (key === "contactPhone") {
    if (!val) return null;
    return /^\d{10}$/.test(val) ? null : "Phone number must be exactly 10 digits.";
  }
  return null;
}

function sanitizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 10);
}

const inputClass =
  "h-10 w-full px-3 rounded-control bg-surface-card border border-border text-on-surface text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

const inputErrorClass =
  "h-10 w-full px-3 rounded-control bg-surface-card border border-error text-on-surface text-sm outline-none focus:border-error focus:ring-2 focus:ring-error/20";

export function BrandingClient({ initialBranding }: { initialBranding: BrandingData }) {
  const router = useRouter();
  const [form, setForm] = useState<FormValues>(() => toFormValues(initialBranding));
  const [logoUrl, setLogoUrl] = useState<string | null>(initialBranding.logoUrl);
  const [logoError, setLogoError] = useState(false);
  const [faviconUrl, setFaviconUrl] = useState<string | null>(initialBranding.faviconUrl);
  const [faviconError, setFaviconError] = useState(false);

  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingFavicon, setUploadingFavicon] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof FormValues, string>>>({});
  const [status, setStatus] = useState<{ message: string; ok: boolean } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ Settings: true });
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");

  const logoInputRef = useRef<HTMLInputElement>(null);
  const faviconInputRef = useRef<HTMLInputElement>(null);
  const countryDropdownRef = useRef<HTMLDivElement>(null);
  const countrySearchInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    primaryButtonColor,
    primaryButtonTextColor,
    secondaryButtonColor,
    secondaryButtonTextColor,
    activeStatusColor,
    hoverColor,
  } = form;

  useEffect(() => {
    const values: Record<ColorFieldKey, string> = {
      primaryButtonColor,
      primaryButtonTextColor,
      secondaryButtonColor,
      secondaryButtonTextColor,
      activeStatusColor,
      hoverColor,
    };
    for (const cfg of COLOR_CONFIGS) {
      const hex = normalizeHex(values[cfg.key]) ?? cfg.fallback;
      applyCssVars(cfg.cssVars, hex);
    }
  }, [
    primaryButtonColor,
    primaryButtonTextColor,
    secondaryButtonColor,
    secondaryButtonTextColor,
    activeStatusColor,
    hoverColor,
  ]);

  const {
    fontFamily,
    paragraphSize,
    h1Size,
    h2Size,
    h3Size,
    h4Size,
    h5Size,
    h6Size,
  } = form;

  useEffect(() => {
    const root = document.documentElement;
    const family = fontFamily.includes(" ")
      ? `"${fontFamily}", sans-serif`
      : `${fontFamily}, sans-serif`;
    root.style.setProperty("--brand-font-family", family);

    const fontHref = `https://fonts.googleapis.com/css2?family=${fontFamily.trim().replaceAll(" ", "+")}:wght@400;500;600;700&display=swap`;
    let fontLink = document.getElementById("vconvention-google-font") as HTMLLinkElement | null;
    if (!fontLink) {
      fontLink = document.createElement("link");
      fontLink.id = "vconvention-google-font";
      fontLink.rel = "stylesheet";
      document.head.appendChild(fontLink);
    }
    if (fontLink.href !== fontHref) {
      fontLink.href = fontHref;
    }

    const sizeValues: Record<TypographyFieldKey, string> = {
      paragraphSize,
      h1Size,
      h2Size,
      h3Size,
      h4Size,
      h5Size,
      h6Size,
    };
    for (const field of TYPOGRAPHY_FIELDS) {
      root.style.setProperty(field.cssVar, toPxString(sizeValues[field.key], field.fallback));
    }
  }, [fontFamily, paragraphSize, h1Size, h2Size, h3Size, h4Size, h5Size, h6Size]);

  useEffect(() => {
    applyLiveFavicon(faviconUrl);
  }, [faviconUrl]);

  useEffect(() => {
    if (!countryDropdownOpen) return;
    countrySearchInputRef.current?.focus();
    function handleOutsideClick(event: MouseEvent) {
      if (
        countryDropdownRef.current &&
        !countryDropdownRef.current.contains(event.target as Node)
      ) {
        setCountryDropdownOpen(false);
        setCountrySearch("");
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setCountryDropdownOpen(false);
        setCountrySearch("");
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [countryDropdownOpen]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  function showToast(message: string) {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }

  function updateField<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === "companyName" || key === "contactEmail" || key === "contactPhone") {
      setFieldErrors((prev) => {
        if (!prev[key]) return prev;
        const nextErr = validateContactField(key, value);
        return { ...prev, [key]: nextErr ?? undefined };
      });
    }
  }

  function blurContactField(key: "companyName" | "contactEmail" | "contactPhone") {
    const err = validateContactField(key, form[key]);
    setFieldErrors((prev) => ({ ...prev, [key]: err ?? undefined }));
  }

  function commitColor(key: ColorFieldKey, fallback: string) {
    setForm((prev) => {
      const hex = normalizeHex(prev[key]) ?? fallback;
      return { ...prev, [key]: hex };
    });
  }

  async function handleSave() {
    const nextErrors: Partial<Record<keyof FormValues, string>> = {};
    for (const key of ["companyName", "contactEmail", "contactPhone"] as const) {
      const err = validateContactField(key, form[key]);
      if (err) nextErrors[key] = err;
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setStatus({ message: "Please fix the highlighted validation errors before saving.", ok: false });
      return;
    }

    setFieldErrors({});
    setSaving(true);
    setStatus(null);

    const normalized: FormValues = { ...form };
    for (const cfg of COLOR_CONFIGS) {
      normalized[cfg.key] = normalizeHex(form[cfg.key]) ?? cfg.fallback;
    }
    const { countryCode, contactPhone, ...restNormalized } = normalized;
    const payload: Record<string, string> = {
      ...restNormalized,
      contactPhone: contactPhone.trim() ? `${countryCode}${contactPhone.trim()}` : "",
    };
    for (const field of TYPOGRAPHY_FIELDS) {
      const pxNum = parsePxNumber(form[field.key], field.fallback);
      normalized[field.key] = pxNum;
      payload[field.key] = `${pxNum}px`;
    }
    setForm(normalized);

    try {
      const res = await fetch("/api/branding", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        const details = body?.error?.details;
        if (Array.isArray(details)) {
          const serverFieldErrors: Partial<Record<keyof FormValues, string>> = {};
          for (const d of details) {
            if (d?.path && d?.message) {
              serverFieldErrors[d.path as keyof FormValues] = String(d.message);
            }
          }
          if (Object.keys(serverFieldErrors).length > 0) {
            setFieldErrors(serverFieldErrors);
          }
        }
        throw new Error(formatApiError(body, "Save failed"));
      }
      const updated = body.data.branding as BrandingData;
      setForm(toFormValues(updated));
      setLogoUrl(updated.logoUrl);
      setFaviconUrl(updated.faviconUrl);
      setStatus({ message: "Branding saved.", ok: true });
      showToast("Branding saved");
    } catch (error) {
      setStatus({
        message: error instanceof Error ? error.message : "Save failed",
        ok: false,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleUpload(kind: "logo" | "favicon") {
    const input = kind === "logo" ? logoInputRef.current : faviconInputRef.current;
    const file = input?.files?.[0];
    if (!file) {
      setStatus({
        message: kind === "logo" ? "Choose a logo file first." : "Choose a favicon file first.",
        ok: false,
      });
      return;
    }

    if (kind === "logo") setUploadingLogo(true);
    else setUploadingFavicon(true);
    setStatus(null);

    try {
      const formData = new FormData();
      formData.append(kind, file);
      const res = await fetch(`/api/branding/${kind}`, {
        method: "POST",
        credentials: "same-origin",
        body: formData,
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        throw new Error(formatApiError(body, "Upload failed"));
      }
      const updated = body.data.branding as BrandingData;
      if (kind === "logo") {
        setLogoError(false);
        setLogoUrl(updated.logoUrl);
        setStatus({ message: "Logo uploaded.", ok: true });
        showToast("Logo uploaded");
      } else {
        setFaviconError(false);
        setFaviconUrl(updated.faviconUrl);
        applyLiveFavicon(updated.faviconUrl);
        setStatus({ message: "Favicon uploaded.", ok: true });
        showToast("Favicon uploaded");
      }
      if (input) input.value = "";
    } catch (error) {
      setStatus({
        message: error instanceof Error ? error.message : "Upload failed",
        ok: false,
      });
    } finally {
      if (kind === "logo") setUploadingLogo(false);
      else setUploadingFavicon(false);
    }
  }

  async function handleLogout() {
    try {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  function toggleGroup(label: string) {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  }

  function renderNavGroup(group: { label: string; items: { label: string; href: string }[] }) {
    const isOpen = !!openGroups[group.label];
    return (
      <div key={group.label} className="nav-group" data-open={isOpen ? "true" : "false"}>
        <button
          type="button"
          onClick={() => toggleGroup(group.label)}
          aria-expanded={isOpen}
          className="nav-group-toggle flex w-full items-center justify-between rounded-control px-3 py-2 text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <span className="flex items-center gap-3">
            <span className="h-1.5 w-1.5 rounded-full bg-current opacity-50" aria-hidden="true" />
            <span className="font-label text-label-md text-[13px] font-medium">{group.label}</span>
          </span>
          <svg
            className={`h-4 w-4 text-on-surface-muted transition-transform duration-150 ${isOpen ? "rotate-90" : ""}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
        {isOpen ? (
          <div className="nav-group-items mt-1 flex flex-col gap-1 pl-7">
            {group.items.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="flex items-center rounded-control px-3 py-1.5 text-xs text-on-surface-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface"
              >
                <span className="font-supporting text-supporting-sm">{item.label}</span>
              </a>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-surface text-on-surface antialiased">
      {/* Admin Sidebar */}
      <aside className="flex min-h-screen w-[260px] shrink-0 flex-col border-r border-border bg-surface-card">
        <div className="flex h-16 shrink-0 items-center border-b border-border px-6">
          <Link
            href="/dashboard"
            prefetch={false}
            className="flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            {logoUrl && !logoError ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoUrl}
                  alt={form.companyName}
                  onError={() => setLogoError(true)}
                  className="h-8 w-auto max-w-[160px] object-contain"
                />
                <span className="sr-only">{form.companyName}</span>
              </>
            ) : (
              <span className="font-section text-section-heading text-lg font-semibold tracking-tight text-on-surface">
                {form.companyName || "VCONVENTION"}
              </span>
            )}
          </Link>
        </div>

        <nav aria-label="Main Navigation" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map(renderNavGroup)}

          <Link
            href="/dashboard/branding"
            aria-current="page"
            className="flex w-full items-center gap-3 rounded-control bg-primary-container px-3 py-2 text-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <svg
              className="h-4 w-4 text-primary"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
              <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
              <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
              <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
              <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
            </svg>
            <span className="font-label text-label-md text-[13px] font-medium">Branding</span>
          </Link>

          {renderNavGroup(SETTINGS_GROUP)}
        </nav>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-end gap-3 border-b border-border bg-surface-card px-6">
          <div className="relative">
            <button
              type="button"
              aria-label="Notifications"
              aria-expanded={notificationsOpen}
              onClick={() => {
                setNotificationsOpen((v) => !v);
                setProfileOpen(false);
              }}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-control bg-surface-card text-on-surface-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            >
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-medium text-on-primary"
              >
                4
              </span>
            </button>

            {notificationsOpen ? (
              <div className="absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-card border border-border bg-surface-card shadow-sm">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <span className="text-sm font-medium text-on-surface">Notifications</span>
                  <span className="text-xs text-primary">4 unread</span>
                </div>
                <ul className="divide-y divide-border">
                  <li>
                    <Link
                      href="/dashboard/all-reservations"
                      prefetch={false}
                      className="block px-4 py-3 transition-colors duration-150 hover:bg-surface"
                    >
                      <p className="text-[13px] font-medium text-on-surface">New Booking #VC-9486</p>
                      <p className="mt-0.5 text-xs text-on-surface-muted">
                        Deluxe booked via Booking.com • 4m ago
                      </p>
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/dashboard/payment-transactions"
                      prefetch={false}
                      className="block px-4 py-3 transition-colors duration-150 hover:bg-surface"
                    >
                      <p className="text-[13px] font-medium text-on-surface">UPI Payment Settled</p>
                      <p className="mt-0.5 text-xs text-on-surface-muted">₹18,400 settled • 22m ago</p>
                    </Link>
                  </li>
                </ul>
              </div>
            ) : null}
          </div>

          <div className="relative">
            <button
              type="button"
              aria-label="User profile menu"
              aria-expanded={profileOpen}
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotificationsOpen(false);
              }}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-primary-container text-[13px] font-medium text-primary transition-colors duration-150 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            >
              SA
            </button>

            {profileOpen ? (
              <div className="absolute right-0 z-30 mt-2 w-48 rounded-card border border-border bg-surface-card py-1 shadow-sm">
                <Link
                  href="/dashboard/user-form"
                  prefetch={false}
                  className="flex items-center gap-2 px-4 py-2 text-sm text-on-surface transition-colors duration-150 hover:bg-surface-muted"
                >
                  Edit Profile
                </Link>
                <Link
                  href="/dashboard/hotel-settings"
                  prefetch={false}
                  className="flex items-center gap-2 px-4 py-2 text-sm text-on-surface transition-colors duration-150 hover:bg-surface-muted"
                >
                  Hotel Settings
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-error transition-colors duration-150 hover:bg-error-container/40"
                >
                  Logout
                </button>
              </div>
            ) : null}
          </div>
        </header>

        <main className="flex flex-1 flex-col gap-6 p-6">
          {/* Sticky Page Header */}
          <div className="sticky top-16 z-10 -mx-6 -mt-6 flex flex-col gap-2 border-b border-border bg-surface/95 px-6 py-2.5 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-0.5">
              <h1 className="font-title text-page-title text-xl leading-tight font-semibold tracking-tight text-on-surface">
                Branding
              </h1>
              <p className="font-body text-body-md text-xs leading-snug text-on-surface-muted">
                Upload the company logo and favicon, and configure contact details, colours, and typography for the platform.
              </p>
            </div>
            <button
              id="branding-save"
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-control bg-primary px-3.5 text-on-primary shadow-sm transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
                <path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" />
                <path d="M7 3v4a1 1 0 0 0 1 1h7" />
              </svg>
              <span className="font-label text-label-md text-[13px] font-medium">
                {saving ? "Saving..." : "Save Branding"}
              </span>
            </button>
          </div>

          {status ? (
            <p
              id="branding-status"
              role="status"
              className={`rounded-control px-3 py-2 text-xs font-medium ${
                status.ok
                  ? "bg-success-container text-on-success-container"
                  : "bg-error-container text-on-error-container"
              }`}
            >
              {status.message}
            </p>
          ) : null}

          {/* Logo & Favicon Uploads */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section
              aria-label="Company Logo"
              className="flex flex-col gap-4 rounded-card border border-border bg-surface-card p-6"
            >
              <div>
                <h2 className="font-section text-section-heading text-lg font-semibold text-on-surface">
                  Company Logo
                </h2>
                <p className="mt-1 text-xs text-on-surface-muted">PNG, JPG, WEBP, or SVG up to 2MB.</p>
              </div>
              <div className="flex flex-col items-start gap-6 sm:flex-row">
                <div className="flex h-24 w-40 shrink-0 items-center justify-center overflow-hidden rounded-control border border-border bg-surface-muted p-2">
                  {logoUrl && !logoError ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoUrl}
                      alt="Company logo preview"
                      onError={() => setLogoError(true)}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-on-surface-muted">No logo</span>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <input
                    ref={logoInputRef}
                    id="logo-file"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="block w-full text-sm text-on-surface-muted file:mr-3 file:h-10 file:cursor-pointer file:rounded-control file:border-0 file:bg-primary-container file:px-4 file:text-[13px] file:font-medium file:text-primary"
                  />
                  <button
                    id="logo-upload"
                    type="button"
                    data-component-variant="secondary"
                    disabled={uploadingLogo}
                    onClick={() => handleUpload("logo")}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-control border border-border bg-surface-card px-4 text-on-surface transition-colors duration-150 hover:bg-surface-muted disabled:opacity-60"
                  >
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" x2="12" y1="3" y2="15" />
                    </svg>
                    <span className="text-[13px] font-medium">
                      {uploadingLogo ? "Uploading..." : "Upload Logo"}
                    </span>
                  </button>
                </div>
              </div>
            </section>

            <section
              aria-label="Favicon Logo"
              className="flex flex-col gap-4 rounded-card border border-border bg-surface-card p-6"
            >
              <div>
                <h2 className="font-section text-section-heading text-lg font-semibold text-on-surface">
                  Favicon Logo
                </h2>
                <p className="mt-1 text-xs text-on-surface-muted">
                  ICO, PNG, SVG, WEBP, or JPG up to 1MB (32×32 or 64×64).
                </p>
              </div>
              <div className="flex flex-col items-start gap-6 sm:flex-row">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-control border border-border bg-surface-muted p-2">
                  {faviconUrl && !faviconError ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={faviconUrl}
                      alt="Favicon preview"
                      onError={() => setFaviconError(true)}
                      className="h-12 w-12 object-contain"
                    />
                  ) : (
                    <span className="text-center text-xs text-on-surface-muted">No favicon</span>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <input
                    ref={faviconInputRef}
                    id="favicon-file"
                    type="file"
                    accept="image/x-icon,image/vnd.microsoft.icon,image/png,image/svg+xml,image/webp,image/jpeg,.ico"
                    className="block w-full text-sm text-on-surface-muted file:mr-3 file:h-10 file:cursor-pointer file:rounded-control file:border-0 file:bg-primary-container file:px-4 file:text-[13px] file:font-medium file:text-primary"
                  />
                  <button
                    id="favicon-upload"
                    type="button"
                    data-component-variant="secondary"
                    disabled={uploadingFavicon}
                    onClick={() => handleUpload("favicon")}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-control border border-border bg-surface-card px-4 text-on-surface transition-colors duration-150 hover:bg-surface-muted disabled:opacity-60"
                  >
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" x2="12" y1="3" y2="15" />
                    </svg>
                    <span className="text-[13px] font-medium">
                      {uploadingFavicon ? "Uploading..." : "Upload Favicon"}
                    </span>
                  </button>
                </div>
              </div>
            </section>
          </div>

          <form
            id="branding-form"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSave();
            }}
            className="flex flex-col gap-6"
          >
            {/* Contact Details */}
            <section
              aria-label="Contact Details"
              className="grid grid-cols-1 gap-6 rounded-card border border-border bg-surface-card p-6 md:grid-cols-2"
            >
              <div className="md:col-span-2">
                <h2 className="font-section text-section-heading text-lg font-semibold text-on-surface">
                  Contact Details
                </h2>
              </div>
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <label htmlFor="companyName" className="text-[13px] font-medium text-on-surface">
                  Company Name
                </label>
                <input
                  id="companyName"
                  name="companyName"
                  type="text"
                  required
                  aria-invalid={Boolean(fieldErrors.companyName)}
                  aria-describedby={fieldErrors.companyName ? "companyName-error" : undefined}
                  value={form.companyName}
                  onChange={(e) => updateField("companyName", e.target.value)}
                  onBlur={() => blurContactField("companyName")}
                  className={fieldErrors.companyName ? inputErrorClass : inputClass}
                />
                {fieldErrors.companyName ? (
                  <p id="companyName-error" role="alert" className="text-xs text-error">
                    {fieldErrors.companyName}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="contactEmail" className="text-[13px] font-medium text-on-surface">
                  Email
                </label>
                <input
                  id="contactEmail"
                  name="contactEmail"
                  type="email"
                  autoComplete="email"
                  placeholder="info@example.com"
                  aria-invalid={Boolean(fieldErrors.contactEmail)}
                  aria-describedby={fieldErrors.contactEmail ? "contactEmail-error" : undefined}
                  value={form.contactEmail}
                  onChange={(e) => updateField("contactEmail", e.target.value)}
                  onBlur={() => blurContactField("contactEmail")}
                  className={fieldErrors.contactEmail ? inputErrorClass : inputClass}
                />
                {fieldErrors.contactEmail ? (
                  <p id="contactEmail-error" role="alert" className="text-xs text-error">
                    {fieldErrors.contactEmail}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="contactPhone" className="text-[13px] font-medium text-on-surface">
                  Phone
                </label>
                <div className="flex items-center gap-2">
                  <div ref={countryDropdownRef} className="relative shrink-0">
                    <button
                      id="countryCode"
                      type="button"
                      data-dropdown-trigger="true"
                      aria-label="Country code"
                      aria-haspopup="listbox"
                      aria-expanded={countryDropdownOpen}
                      onClick={() => {
                        setCountryDropdownOpen((open) => {
                          if (open) setCountrySearch("");
                          return !open;
                        });
                      }}
                      className="flex h-10 w-[116px] items-center justify-between gap-2 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface transition-colors duration-150 hover:border-on-surface-muted/50 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                    >
                      <span className="truncate font-medium">
                        {(() => {
                          const match = COUNTRY_CODES.find((c) => c.code === form.countryCode);
                          return match ? `${match.iso} ${match.code}` : form.countryCode;
                        })()}
                      </span>
                      <svg
                        className={`h-4 w-4 shrink-0 text-on-surface-muted transition-transform duration-150 ${
                          countryDropdownOpen ? "rotate-180" : ""
                        }`}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>

                    {countryDropdownOpen ? (
                      <div className="absolute top-full left-0 z-30 mt-1.5 w-64 overflow-hidden rounded-card border border-border bg-surface-card shadow-lg">
                        <div className="border-b border-border p-2">
                          <input
                            ref={countrySearchInputRef}
                            type="text"
                            value={countrySearch}
                            onChange={(e) => setCountrySearch(e.target.value)}
                            placeholder="Search country or code..."
                            aria-label="Search country or dial code"
                            className="h-9 w-full rounded-control border border-border bg-surface px-2.5 text-xs text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                          />
                        </div>
                        <ul
                          role="listbox"
                          aria-label="Select country code"
                          className="max-h-56 overflow-y-auto p-1"
                        >
                          {(() => {
                            const q = countrySearch.trim().toLowerCase();
                            const filtered = q
                              ? COUNTRY_CODES.filter(
                                  (c) =>
                                    c.name.toLowerCase().includes(q) ||
                                    c.iso.toLowerCase().includes(q) ||
                                    c.code.includes(q) ||
                                    c.code.slice(1).includes(q),
                                )
                              : COUNTRY_CODES;
                            if (filtered.length === 0) {
                              return (
                                <li className="px-3 py-2 text-center text-xs text-on-surface-muted">
                                  No matching country
                                </li>
                              );
                            }
                            return filtered.map((c) => {
                              const selected = c.code === form.countryCode;
                              return (
                                <li key={`${c.iso}-${c.code}`} role="option" aria-selected={selected}>
                                  <button
                                    type="button"
                                    data-dropdown-trigger="true"
                                    onClick={() => {
                                      updateField("countryCode", c.code);
                                      setCountryDropdownOpen(false);
                                      setCountrySearch("");
                                    }}
                                    className={`flex w-full items-center justify-between gap-2 rounded-control px-2.5 py-2 text-left text-sm transition-colors duration-150 ${
                                      selected
                                        ? "bg-primary-container font-medium text-primary"
                                        : "text-on-surface hover:bg-surface-muted"
                                    }`}
                                  >
                                    <span className="truncate">
                                      <span className="font-medium">{c.iso}</span>{" "}
                                      <span className="text-on-surface-muted">{c.name}</span>
                                    </span>
                                    <span className="shrink-0 font-medium">{c.code}</span>
                                  </button>
                                </li>
                              );
                            });
                          })()}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                  <input
                    id="contactPhone"
                    name="contactPhone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={10}
                    pattern="^\d{10}$"
                    placeholder="9876543210"
                    aria-invalid={Boolean(fieldErrors.contactPhone)}
                    aria-describedby={fieldErrors.contactPhone ? "contactPhone-error" : undefined}
                    value={form.contactPhone}
                    onChange={(e) => updateField("contactPhone", sanitizePhoneDigits(e.target.value))}
                    onBlur={() => blurContactField("contactPhone")}
                    className={fieldErrors.contactPhone ? inputErrorClass : inputClass}
                  />
                </div>
                {fieldErrors.contactPhone ? (
                  <p id="contactPhone-error" role="alert" className="text-xs text-error">
                    {fieldErrors.contactPhone}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <label htmlFor="contactAddress" className="text-[13px] font-medium text-on-surface">
                  Address
                </label>
                <textarea
                  id="contactAddress"
                  name="contactAddress"
                  rows={3}
                  value={form.contactAddress}
                  onChange={(e) => updateField("contactAddress", e.target.value)}
                  className="w-full rounded-control border border-border bg-surface-card px-3 py-2 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </section>

            {/* Colour Setup */}
            <section
              aria-label="Colour Setup"
              className="grid grid-cols-1 gap-6 rounded-card border border-border bg-surface-card p-6 md:grid-cols-2"
            >
              <div className="md:col-span-2">
                <h2 className="font-section text-section-heading text-lg font-semibold text-on-surface">
                  Colour Setup
                </h2>
              </div>

              {COLOR_CONFIGS.map((cfg) => {
                const pickerHex = (normalizeHex(form[cfg.key]) ?? cfg.fallback).toLowerCase();
                return (
                  <div key={cfg.key} className="flex flex-col gap-1.5">
                    <label htmlFor={cfg.key} className="text-[13px] font-medium text-on-surface">
                      {cfg.label}
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        id={`${cfg.key}Picker`}
                        type="color"
                        aria-label={`Pick ${cfg.label}`}
                        value={pickerHex}
                        onChange={(e) => {
                          const hex = normalizeHex(e.target.value) ?? cfg.fallback;
                          updateField(cfg.key, hex);
                        }}
                        className="vc-color-picker h-10 w-14 shrink-0 rounded-control border border-border bg-surface-card"
                      />
                      <input
                        id={cfg.key}
                        name={cfg.key}
                        type="text"
                        required
                        maxLength={7}
                        placeholder={cfg.fallback}
                        pattern="^#([0-9A-Fa-f]{6})$"
                        value={form[cfg.key]}
                        onChange={(e) => updateField(cfg.key, e.target.value)}
                        onBlur={() => commitColor(cfg.key, cfg.fallback)}
                        className={`${inputClass} uppercase`}
                      />
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Typography */}
            <section
              aria-label="Typography"
              className="grid grid-cols-1 gap-6 rounded-card border border-border bg-surface-card p-6 md:grid-cols-2"
            >
              <div className="md:col-span-2">
                <h2 className="font-section text-section-heading text-lg font-semibold text-on-surface">
                  Typography
                </h2>
              </div>
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <label htmlFor="fontFamily" className="text-[13px] font-medium text-on-surface">
                  Font Family
                </label>
                <select
                  id="fontFamily"
                  name="fontFamily"
                  value={form.fontFamily}
                  onChange={(e) => updateField("fontFamily", e.target.value)}
                  className={inputClass}
                >
                  {FONT_FAMILIES.map((font) => (
                    <option key={font} value={font}>
                      {font}
                    </option>
                  ))}
                </select>
              </div>

              {TYPOGRAPHY_FIELDS.map((field) => {
                const numericVal = Number(parsePxNumber(form[field.key], field.fallback));
                const sliderVal = Math.min(field.max, Math.max(field.min, numericVal));
                return (
                  <div key={field.key} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={field.key} className="text-[13px] font-medium text-on-surface">
                        {field.label}
                      </label>
                      <span className="text-xs font-medium text-on-surface-muted">
                        {numericVal}px
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        id={`${field.key}Slider`}
                        type="range"
                        aria-label={`${field.label} slider`}
                        min={field.min}
                        max={field.max}
                        step={1}
                        value={sliderVal}
                        onChange={(e) => updateField(field.key, e.target.value)}
                        className="h-2 flex-1 cursor-pointer appearance-none rounded-full bg-surface-muted accent-[var(--color-primary-button)]"
                      />
                      <div className="relative flex w-24 shrink-0 items-center">
                        <input
                          id={field.key}
                          name={field.key}
                          type="number"
                          min={field.min}
                          max={field.max}
                          step={1}
                          required
                          placeholder={String(field.fallback)}
                          value={form[field.key]}
                          onChange={(e) => updateField(field.key, e.target.value)}
                          onBlur={() =>
                            updateField(field.key, parsePxNumber(form[field.key], field.fallback))
                          }
                          className={`${inputClass} pr-8`}
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute right-2.5 text-xs font-medium text-on-surface-muted"
                        >
                          px
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          </form>
        </main>
      </div>

      {toast ? (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 rounded-control border border-border bg-on-surface px-4 py-3 text-[13px] font-medium text-surface-card shadow-lg"
        >
          {toast}
        </div>
      ) : null}
    </div>
  );
}

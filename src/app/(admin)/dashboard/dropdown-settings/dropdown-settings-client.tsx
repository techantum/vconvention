"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  INITIAL_DROPDOWN_CATEGORIES,
  slugifyDropdownKey,
  validateCategoryForm,
  validateOptionForm,
  type DropdownCategory,
  type DropdownCategoryFormValues,
  type DropdownOption,
  type DropdownOptionFormValues,
  type DropdownOptionStatus,
} from "./dropdown-settings-data";

type DropdownSettingsClientProps = {
  companyName: string;
  logoUrl: string | null;
  userName?: string | null;
};

type NavGroupKey =
  | "dashboard"
  | "hotel-management"
  | "reservations"
  | "ota"
  | "room-operations"
  | "payments"
  | "users"
  | "reports"
  | "settings";

export function DropdownSettingsClient({
  companyName,
  logoUrl,
  userName,
}: DropdownSettingsClientProps) {
  const router = useRouter();
  const actorName = userName?.trim() || "Super Admin";
  const initials =
    actorName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "SA";

  // Shell state
  const [logoError, setLogoError] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<NavGroupKey, boolean>>({
    dashboard: false,
    "hotel-management": false,
    reservations: false,
    ota: false,
    "room-operations": false,
    payments: false,
    users: false,
    reports: false,
    settings: true,
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Dropdown Settings state
  const [categories, setCategories] = useState<DropdownCategory[]>(
    () => INITIAL_DROPDOWN_CATEGORIES,
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    INITIAL_DROPDOWN_CATEGORIES[0]?.id ?? "",
  );
  const [optionSearch, setOptionSearch] = useState("");
  const [optionStatusFilter, setOptionStatusFilter] = useState<string>("all");

  // Toast
  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Add / Edit Category Modal
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryForm, setCategoryForm] = useState<DropdownCategoryFormValues>({
    name: "",
    key: "",
    module: "Room Inventory",
    description: "",
  });
  const [categoryErrors, setCategoryErrors] = useState<Record<string, string>>({});

  // Add / Edit Option Modal
  const [optionModalOpen, setOptionModalOpen] = useState(false);
  const [editingOptionId, setEditingOptionId] = useState<string | null>(null);
  const [optionForm, setOptionForm] = useState<DropdownOptionFormValues>({
    label: "",
    value: "",
    description: "",
    color: "",
    status: "Active",
  });
  const [optionErrors, setOptionErrors] = useState<Record<string, string>>({});

  // Delete Option confirmation
  const [deleteOptionTarget, setDeleteOptionTarget] = useState<DropdownOption | null>(null);

  function showToast(message: string, isError = false) {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, isError });
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node | null;
      if (notifRef.current && target && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && target && !profileRef.current.contains(target))
        setProfileOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileSidebarOpen(false);
        setCategoryModalOpen(false);
        setOptionModalOpen(false);
        setDeleteOptionTarget(null);
      }
    }
    document.addEventListener("click", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("click", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) ?? categories[0] ?? null,
    [categories, selectedCategoryId],
  );

  const stats = useMemo(() => {
    let totalOptions = 0;
    let activeOptions = 0;
    let inactiveOptions = 0;
    for (const cat of categories) {
      for (const opt of cat.options) {
        totalOptions += 1;
        if (opt.status === "Active") activeOptions += 1;
        else inactiveOptions += 1;
      }
    }
    return {
      totalCategories: categories.length,
      totalOptions,
      activeOptions,
      inactiveOptions,
    };
  }, [categories]);

  const filteredOptions = useMemo(() => {
    if (!selectedCategory) return [];
    const query = optionSearch.trim().toLowerCase();
    return selectedCategory.options
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .filter((opt) => {
        if (
          query &&
          !opt.label.toLowerCase().includes(query) &&
          !opt.value.toLowerCase().includes(query)
        ) {
          return false;
        }
        if (optionStatusFilter !== "all" && opt.status !== optionStatusFilter) {
          return false;
        }
        return true;
      });
  }, [selectedCategory, optionSearch, optionStatusFilter]);

  function toggleNavGroup(key: NavGroupKey) {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleLogout(event: React.MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    fetch("/api/auth/sign-out", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).finally(() => {
      router.replace("/login");
    });
  }

  function openAddCategoryModal() {
    setEditingCategoryId(null);
    setCategoryForm({
      name: "",
      key: "",
      module: "Room Inventory",
      description: "",
    });
    setCategoryErrors({});
    setCategoryModalOpen(true);
  }

  function openEditCategoryModal(category: DropdownCategory) {
    setEditingCategoryId(category.id);
    setCategoryForm({
      name: category.name,
      key: category.key,
      module: category.module,
      description: category.description,
    });
    setCategoryErrors({});
    setCategoryModalOpen(true);
  }

  function handleCategorySubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateCategoryForm(categoryForm, categories, editingCategoryId ?? undefined);
    setCategoryErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const trimmedName = categoryForm.name.trim();
    const resolvedKey = slugifyDropdownKey(categoryForm.key || trimmedName);
    const trimmedModule = categoryForm.module.trim();
    const trimmedDesc = categoryForm.description.trim();

    if (editingCategoryId) {
      setCategories((prev) =>
        prev.map((c) =>
          c.id === editingCategoryId
            ? {
                ...c,
                name: trimmedName,
                key: resolvedKey,
                module: trimmedModule,
                description: trimmedDesc,
              }
            : c,
        ),
      );
      setCategoryModalOpen(false);
      showToast(`Category "${trimmedName}" updated.`);
    } else {
      const newCategory: DropdownCategory = {
        id: `cat-${Date.now()}`,
        name: trimmedName,
        key: resolvedKey,
        module: trimmedModule,
        description: trimmedDesc,
        options: [],
      };
      setCategories((prev) => [...prev, newCategory]);
      setSelectedCategoryId(newCategory.id);
      setCategoryModalOpen(false);
      showToast(`Dropdown category "${trimmedName}" created.`);
    }
  }

  function openAddOptionModal() {
    setEditingOptionId(null);
    setOptionForm({
      label: "",
      value: "",
      description: "",
      color: "",
      status: "Active",
    });
    setOptionErrors({});
    setOptionModalOpen(true);
  }

  function openEditOptionModal(option: DropdownOption) {
    setEditingOptionId(option.id);
    setOptionForm({
      label: option.label,
      value: option.value,
      description: option.description,
      color: option.color ?? "",
      status: option.status,
    });
    setOptionErrors({});
    setOptionModalOpen(true);
  }

  function handleOptionSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCategory) return;

    const errors = validateOptionForm(
      optionForm,
      selectedCategory.options,
      editingOptionId ?? undefined,
    );
    setOptionErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const trimmedLabel = optionForm.label.trim();
    const resolvedValue = optionForm.value.trim() || slugifyDropdownKey(trimmedLabel);
    const trimmedDesc = optionForm.description.trim();
    const trimmedColor = optionForm.color?.trim() || undefined;

    setCategories((prev) =>
      prev.map((cat) => {
        if (cat.id !== selectedCategory.id) return cat;
        if (editingOptionId) {
          return {
            ...cat,
            options: cat.options.map((opt) =>
              opt.id === editingOptionId
                ? {
                    ...opt,
                    label: trimmedLabel,
                    value: resolvedValue,
                    description: trimmedDesc,
                    color: trimmedColor,
                    status: optionForm.status,
                  }
                : opt,
            ),
          };
        }
        const nextOrder =
          cat.options.reduce((max, o) => Math.max(max, o.sortOrder), 0) + 1;
        const newOpt: DropdownOption = {
          id: `opt-${Date.now()}`,
          label: trimmedLabel,
          value: resolvedValue,
          description: trimmedDesc,
          color: trimmedColor,
          status: optionForm.status,
          sortOrder: nextOrder,
        };
        return {
          ...cat,
          options: [...cat.options, newOpt],
        };
      }),
    );

    setOptionModalOpen(false);
    showToast(
      editingOptionId
        ? `Option "${trimmedLabel}" updated.`
        : `Option "${trimmedLabel}" added to ${selectedCategory.name}.`,
    );
  }

  function handleToggleOptionStatus(option: DropdownOption) {
    if (!selectedCategory) return;
    const nextStatus: DropdownOptionStatus =
      option.status === "Active" ? "Inactive" : "Active";

    setCategories((prev) =>
      prev.map((cat) =>
        cat.id === selectedCategory.id
          ? {
              ...cat,
              options: cat.options.map((o) =>
                o.id === option.id ? { ...o, status: nextStatus } : o,
              ),
            }
          : cat,
      ),
    );
    showToast(
      `Option "${option.label}" ${nextStatus === "Active" ? "enabled" : "disabled"}.`,
    );
  }

  function handleMoveOption(optionId: string, direction: "up" | "down") {
    if (!selectedCategory) return;
    const sorted = selectedCategory.options
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = sorted.findIndex((o) => o.id === optionId);
    if (idx < 0) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sorted.length) return;

    const current = sorted[idx];
    const target = sorted[swapIdx];
    const currentOrder = current.sortOrder;
    const targetOrder = target.sortOrder;

    setCategories((prev) =>
      prev.map((cat) =>
        cat.id === selectedCategory.id
          ? {
              ...cat,
              options: cat.options.map((o) => {
                if (o.id === current.id) return { ...o, sortOrder: targetOrder };
                if (o.id === target.id) return { ...o, sortOrder: currentOrder };
                return o;
              }),
            }
          : cat,
      ),
    );
  }

  function handleConfirmDeleteOption() {
    if (!selectedCategory || !deleteOptionTarget) return;
    const label = deleteOptionTarget.label;
    setCategories((prev) =>
      prev.map((cat) =>
        cat.id === selectedCategory.id
          ? {
              ...cat,
              options: cat.options.filter((o) => o.id !== deleteOptionTarget.id),
            }
          : cat,
      ),
    );
    setDeleteOptionTarget(null);
    showToast(`Option "${label}" removed.`);
  }

  return (
    <div className="min-h-screen flex bg-surface overflow-x-hidden">
      {mobileSidebarOpen ? (
        <div
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-on-surface/40 lg:hidden"
        />
      ) : null}

      {/* Fixed Left Sidebar (260px) — preserves original VCONVENTION Stitch layout */}
      <aside
        id="app-sidebar"
        className={`fixed inset-y-0 left-0 z-40 w-[260px] shrink-0 bg-surface-card border-r border-border min-h-screen flex flex-col transform transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-gutter-xl flex items-center justify-between border-b border-border shrink-0">
          <Link
            href="/dashboard"
            prefetch={false}
            className="flex items-center gap-gutter-sm rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            {logoUrl && !logoError ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoUrl}
                  alt={companyName || "VCONVENTION"}
                  onError={() => setLogoError(true)}
                  className="h-8 w-auto max-w-[160px] object-contain"
                />
                <span className="sr-only">{companyName || "VCONVENTION"}</span>
              </>
            ) : (
              <span
                data-design-text-token="section-heading"
                className="font-section text-section-heading tracking-tight text-on-surface"
              >
                {companyName || "VCONVENTION"}
              </span>
            )}
          </Link>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileSidebarOpen(false)}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        <nav
          aria-label="Main Navigation"
          className="flex-1 overflow-y-auto px-gutter-md py-gutter-lg flex flex-col gap-gutter-xs"
        >
          {/* Dashboard */}
          <div className="nav-group" data-open={openGroups.dashboard ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("dashboard")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.dashboard}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width="7" height="9" x="3" y="3" rx="1" />
                  <rect width="7" height="5" x="14" y="3" rx="1" />
                  <rect width="7" height="9" x="14" y="12" rx="1" />
                  <rect width="7" height="5" x="3" y="16" rx="1" />
                </svg>
                <span className="font-label text-label-md">Dashboard</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.dashboard ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.dashboard ? "" : "hidden"}`}>
              <Link href="/dashboard" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Overview Dashboard</span>
              </Link>
            </div>
          </div>

          {/* Hotel Management */}
          <div className="nav-group" data-open={openGroups["hotel-management"] ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("hotel-management")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups["hotel-management"]}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
                  <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
                  <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
                  <path d="M10 6h4" />
                  <path d="M10 10h4" />
                  <path d="M10 14h4" />
                  <path d="M10 18h4" />
                </svg>
                <span className="font-label text-label-md">Hotel Management</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups["hotel-management"] ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups["hotel-management"] ? "" : "hidden"}`}>
              <Link href="/dashboard/hotels-organisations" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Hotels / Organisations</span>
              </Link>
              <Link href="/dashboard/room-categories" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Room Categories</span>
              </Link>
              <Link href="/dashboard/room-pricing" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Room Pricing</span>
              </Link>
              <Link href="/dashboard/room-inventory" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Room Inventory</span>
              </Link>
              <Link href="/dashboard/room-availability" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Room Availability</span>
              </Link>
              <Link href="/dashboard/room-assets-amenities" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Room Assets &amp; Amenities</span>
              </Link>
              <Link href="/dashboard/service-manager-assignments" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Service Manager Assignments</span>
              </Link>
            </div>
          </div>

          {/* Reservations */}
          <div className="nav-group" data-open={openGroups.reservations ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("reservations")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.reservations}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M8 2v4" />
                  <path d="M16 2v4" />
                  <rect width="18" height="18" x="3" y="4" rx="2" />
                  <path d="M3 10h18" />
                </svg>
                <span className="font-label text-label-md">Reservations</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.reservations ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.reservations ? "" : "hidden"}`}>
              <Link href="/dashboard/all-reservations" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">All Reservations</span>
              </Link>
              <Link href="/dashboard/availability-calendar" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Availability Calendar</span>
              </Link>
              <Link href="/dashboard/walk-in-booking" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Walk-In Booking</span>
              </Link>
              <Link href="/dashboard/guest-management" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Guest Management</span>
              </Link>
              <Link href="/dashboard/check-ins" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Check-Ins</span>
              </Link>
              <Link href="/dashboard/checkouts" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Checkouts</span>
              </Link>
              <Link href="/dashboard/stay-extensions" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Stay Extensions</span>
              </Link>
            </div>
          </div>

          {/* Channel Partners / OTA */}
          <div className="nav-group" data-open={openGroups.ota ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("ota")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.ota}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
                  <path d="M2 12h20" />
                </svg>
                <span className="font-label text-label-md">Channel Partners / OTA</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.ota ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.ota ? "" : "hidden"}`}>
              <Link href="/dashboard/channel-connections" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Channel Connections</span>
              </Link>
              <Link href="/dashboard/ota-reservations" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">OTA Reservations</span>
              </Link>
              <Link href="/dashboard/room-rate-mapping" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Room &amp; Rate Mapping</span>
              </Link>
              <Link href="/dashboard/availability-sync" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Availability Synchronisation</span>
              </Link>
              <Link href="/dashboard/sync-monitor" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Synchronisation Monitor</span>
              </Link>
            </div>
          </div>

          {/* Room Operations */}
          <div className="nav-group" data-open={openGroups["room-operations"] ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("room-operations")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups["room-operations"]}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
                  <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                  <path d="m9 14 2 2 4-4" />
                </svg>
                <span className="font-label text-label-md">Room Operations</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups["room-operations"] ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups["room-operations"] ? "" : "hidden"}`}>
              <Link href="/dashboard/room-inspections" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Room Inspections</span>
              </Link>
              <Link href="/dashboard/asset-checklists" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Asset Checklists</span>
              </Link>
              <Link href="/dashboard/amenity-checklists" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Amenity Checklists</span>
              </Link>
              <Link href="/dashboard/room-readiness" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Room Readiness</span>
              </Link>
              <Link href="/dashboard/misc-charges" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Miscellaneous Charges</span>
              </Link>
            </div>
          </div>

          {/* Payments & Billing */}
          <div className="nav-group" data-open={openGroups.payments ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("payments")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.payments}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width="20" height="14" x="2" y="5" rx="2" />
                  <line x1="2" x2="22" y1="10" y2="10" />
                </svg>
                <span className="font-label text-label-md">Payments &amp; Billing</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.payments ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.payments ? "" : "hidden"}`}>
              <Link href="/dashboard/payment-transactions" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Payment Transactions</span>
              </Link>
              <Link href="/dashboard/edc-payments" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">EDC Payments</span>
              </Link>
              <Link href="/dashboard/cash-collections" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Cash Collections</span>
              </Link>
              <Link href="/dashboard/invoices" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Invoices</span>
              </Link>
              <Link href="/dashboard/outstanding-payments" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Outstanding Payments</span>
              </Link>
            </div>
          </div>

          {/* Users & Access */}
          <div className="nav-group" data-open={openGroups.users ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("users")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.users}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
                <span className="font-label text-label-md">Users &amp; Access</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.users ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.users ? "" : "hidden"}`}>
              <Link href="/dashboard/all-users" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">All Users</span>
              </Link>
              <Link href="/dashboard/roles-permissions" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Roles &amp; Permissions</span>
              </Link>
            </div>
          </div>

          {/* Reports & Analytics */}
          <div className="nav-group" data-open={openGroups.reports ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("reports")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.reports}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 3v18h18" />
                  <path d="M18 17V9" />
                  <path d="M13 17V5" />
                  <path d="M8 17v-3" />
                </svg>
                <span className="font-label text-label-md">Reports &amp; Analytics</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.reports ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.reports ? "" : "hidden"}`}>
              <Link href="/dashboard/reservation-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Reservation Reports</span>
              </Link>
              <Link href="/dashboard/occupancy-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Occupancy Reports</span>
              </Link>
              <Link href="/dashboard/revenue-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Revenue Reports</span>
              </Link>
              <Link href="/dashboard/payment-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Payment Reports</span>
              </Link>
              <Link href="/dashboard/gst-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">GST Reports</span>
              </Link>
              <Link href="/dashboard/ota-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">OTA Reports</span>
              </Link>
              <Link href="/dashboard/inspection-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Inspection Reports</span>
              </Link>
            </div>
          </div>

          {/* Branding */}
          <Link
            href="/dashboard/branding"
            prefetch={false}
            className="w-full flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
          >
            <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
              <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
              <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
              <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
              <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
            </svg>
            <span className="font-label text-label-md">Branding</span>
          </Link>

          {/* Settings (Expanded & Active) */}
          <div className="nav-group" data-open={openGroups.settings ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("settings")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.settings}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <span className="font-label text-label-md">Settings</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.settings ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.settings ? "" : "hidden"}`}>
              <Link href="/dashboard/hotel-settings" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Hotel Settings</span>
              </Link>
              <Link href="/dashboard/payment-config" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Payment Configuration</span>
              </Link>
              <Link href="/dashboard/gst-config" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">GST Configuration</span>
              </Link>
              <Link href="/dashboard/invoice-settings" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Invoice Settings</span>
              </Link>
              <Link
                href="/dashboard/dropdown-settings"
                prefetch={false}
                aria-current="page"
                className="flex items-center px-gutter-md py-gutter-sm rounded-control bg-primary-container text-primary"
              >
                <span className="font-label text-label-md">Dropdown Settings</span>
              </Link>
              <Link href="/dashboard/audit-logs" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Audit Logs</span>
              </Link>
            </div>
          </div>
        </nav>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="h-16 bg-surface-card border-b border-border px-gutter-xl flex items-center justify-between lg:justify-end gap-gutter-md sticky top-0 z-20">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setMobileSidebarOpen(true)}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-control bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="4" x2="20" y1="12" y2="12" />
              <line x1="4" x2="20" y1="6" y2="6" />
              <line x1="4" x2="20" y1="18" y2="18" />
            </svg>
          </button>

          <div className="flex items-center gap-gutter-md">
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  setProfileOpen(false);
                  setNotifOpen((v) => !v);
                }}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-control bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                <span aria-hidden="true" className="absolute top-1.5 right-1.5 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-primary text-on-primary font-supporting text-[10px] font-medium leading-none">
                  4
                </span>
              </button>
              {notifOpen ? (
                <div className="absolute right-0 mt-gutter-sm w-80 bg-surface-card border border-border rounded-card shadow-sm z-30 overflow-hidden">
                  <div className="px-gutter-lg py-gutter-md border-b border-border flex items-center justify-between">
                    <span className="font-body text-card-title text-on-surface">Notifications</span>
                    <span className="font-supporting text-supporting-sm text-primary">4 unread</span>
                  </div>
                  <div className="px-gutter-lg py-gutter-md font-supporting text-supporting-sm text-on-surface-muted">
                    System configuration updates appear here.
                  </div>
                </div>
              ) : null}
            </div>

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                aria-label="User profile menu"
                aria-expanded={profileOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  setNotifOpen(false);
                  setProfileOpen((v) => !v);
                }}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary-container text-primary border border-border"
              >
                <span className="font-label text-label-md">{initials}</span>
              </button>
              {profileOpen ? (
                <div className="absolute right-0 mt-gutter-sm w-48 bg-surface-card border border-border rounded-card shadow-sm py-gutter-xs z-30">
                  <a
                    href="#edit-profile"
                    onClick={(e) => {
                      e.preventDefault();
                      setProfileOpen(false);
                    }}
                    className="flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm text-on-surface hover:bg-surface-muted"
                  >
                    <span className="font-body text-body-md">Edit Profile</span>
                  </a>
                  <div className="my-gutter-xs border-t border-border" />
                  <a
                    href="#logout"
                    onClick={handleLogout}
                    className="flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm text-on-error-container hover:bg-error-container"
                  >
                    <span className="font-body text-body-md">Logout</span>
                  </a>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
          {/* Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h1 data-design-text-token="page-title" className="font-title text-page-title text-on-surface">
                Dropdown Settings
              </h1>
              <p data-design-text-token="body-md" className="font-body text-body-md text-on-surface-muted">
                Configure reusable dropdown categories and selectable options across V Convention modules.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddCategoryModal}
              className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14" />
                <path d="M12 5v14" />
              </svg>
              <span className="font-label text-label-md">Add Category</span>
            </button>
          </div>

          {/* Summary KPI Cards */}
          <section
            aria-label="Dropdown Settings Summary"
            className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-lg"
          >
            <div className="bg-surface-card border border-border rounded-card p-gutter-lg flex flex-col gap-gutter-xs">
              <span className="font-supporting text-supporting-sm text-on-surface-muted">
                Dropdown Categories
              </span>
              <span className="font-kpi text-kpi-value text-on-surface tabular-nums">
                {stats.totalCategories}
              </span>
            </div>
            <div className="bg-surface-card border border-border rounded-card p-gutter-lg flex flex-col gap-gutter-xs">
              <span className="font-supporting text-supporting-sm text-on-surface-muted">
                Total Options
              </span>
              <span className="font-kpi text-kpi-value text-primary tabular-nums">
                {stats.totalOptions}
              </span>
            </div>
            <div className="bg-surface-card border border-border rounded-card p-gutter-lg flex flex-col gap-gutter-xs">
              <span className="font-supporting text-supporting-sm text-on-surface-muted">
                Active Options
              </span>
              <span className="font-kpi text-kpi-value text-on-success-container tabular-nums">
                {stats.activeOptions}
              </span>
            </div>
            <div className="bg-surface-card border border-border rounded-card p-gutter-lg flex flex-col gap-gutter-xs">
              <span className="font-supporting text-supporting-sm text-on-surface-muted">
                Inactive Options
              </span>
              <span className="font-kpi text-kpi-value text-on-surface-muted tabular-nums">
                {stats.inactiveOptions}
              </span>
            </div>
          </section>

          {/* Master-Detail Split Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
            {/* Left: Categories List */}
            <section
              aria-label="Dropdown Categories"
              className="lg:col-span-4 bg-surface-card border border-border rounded-card overflow-hidden"
            >
              <div className="px-gutter-xl py-gutter-lg border-b border-border">
                <h2 className="font-section text-section-heading text-on-surface">
                  Categories
                </h2>
                <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                  Select a dropdown category to manage its options.
                </p>
              </div>
              <div className="divide-y divide-border">
                {categories.map((cat) => {
                  const isSelected = selectedCategory?.id === cat.id;
                  const activeCount = cat.options.filter((o) => o.status === "Active").length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategoryId(cat.id);
                        setOptionSearch("");
                        setOptionStatusFilter("all");
                      }}
                      className={`w-full text-left px-gutter-xl py-gutter-md flex items-start justify-between gap-gutter-md transition-colors duration-state-change ${
                        isSelected
                          ? "bg-primary-container/60"
                          : "bg-surface-card hover:bg-surface"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-gutter-sm">
                          <span
                            className={`font-label text-label-md truncate ${
                              isSelected ? "text-primary" : "text-on-surface"
                            }`}
                          >
                            {cat.name}
                          </span>
                        </div>
                        <span className="font-supporting text-supporting-sm text-on-surface-muted block mt-0.5">
                          {cat.module} • <code className="text-xs">{cat.key}</code>
                        </span>
                      </div>
                      <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full bg-surface-muted text-on-surface-muted font-supporting text-supporting-sm tabular-nums">
                        {activeCount}/{cat.options.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Right: Selected Category Options */}
            <section
              aria-label="Category Options"
              className="lg:col-span-8 bg-surface-card border border-border rounded-card overflow-hidden"
            >
              {selectedCategory ? (
                <>
                  <div className="p-gutter-xl border-b border-border flex flex-wrap items-start justify-between gap-gutter-md">
                    <div>
                      <div className="flex items-center gap-gutter-sm">
                        <h2 className="font-section text-section-heading text-on-surface">
                          {selectedCategory.name}
                        </h2>
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-primary-container text-primary font-supporting text-supporting-sm">
                          {selectedCategory.module}
                        </span>
                      </div>
                      <p className="font-body text-body-md text-on-surface-muted mt-1">
                        {selectedCategory.description || "Manage selectable values for this dropdown."}
                      </p>
                    </div>
                    <div className="flex items-center gap-gutter-sm">
                      <button
                        type="button"
                        onClick={() => openEditCategoryModal(selectedCategory)}
                        className="h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                      >
                        Edit Category
                      </button>
                      <button
                        type="button"
                        onClick={openAddOptionModal}
                        className="inline-flex items-center gap-gutter-xs h-9 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                      >
                        <span>+ Add Option</span>
                      </button>
                    </div>
                  </div>

                  {/* Toolbar */}
                  <div className="px-gutter-xl py-gutter-md border-b border-border flex flex-wrap items-center justify-between gap-gutter-md bg-surface/50">
                    <div className="relative">
                      <svg
                        className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <circle cx="11" cy="11" r="8" />
                        <path d="m21 21-4.3-4.3" />
                      </svg>
                      <input
                        type="search"
                        value={optionSearch}
                        onChange={(e) => setOptionSearch(e.target.value)}
                        placeholder="Search options..."
                        aria-label="Search options"
                        className="h-9 pl-9 pr-gutter-md w-56 rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                    <select
                      aria-label="Filter options by status"
                      value={optionStatusFilter}
                      onChange={(e) => setOptionStatusFilter(e.target.value)}
                      className="h-9 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                    >
                      <option value="all">All Statuses</option>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>

                  {/* Options Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-surface border-b border-border">
                        <tr>
                          <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                            Order
                          </th>
                          <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                            Option Label
                          </th>
                          <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                            Value Key
                          </th>
                          <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                            Status
                          </th>
                          <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-right">
                            Action
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filteredOptions.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                            >
                              No options found in this category.
                            </td>
                          </tr>
                        ) : (
                          filteredOptions.map((opt, idx) => (
                            <tr key={opt.id} className="hover:bg-surface">
                              <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    aria-label={`Move ${opt.label} up`}
                                    disabled={idx === 0}
                                    onClick={() => handleMoveOption(opt.id, "up")}
                                    className="w-7 h-7 inline-flex items-center justify-center rounded-control border border-border bg-surface-card text-on-surface-muted hover:text-on-surface hover:bg-surface-muted disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    ↑
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Move ${opt.label} down`}
                                    disabled={idx === filteredOptions.length - 1}
                                    onClick={() => handleMoveOption(opt.id, "down")}
                                    className="w-7 h-7 inline-flex items-center justify-center rounded-control border border-border bg-surface-card text-on-surface-muted hover:text-on-surface hover:bg-surface-muted disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    ↓
                                  </button>
                                </div>
                              </td>
                              <td className="py-gutter-md px-gutter-lg">
                                <div className="flex items-center gap-gutter-sm">
                                  {opt.color ? (
                                    <span
                                      aria-hidden="true"
                                      title={opt.color}
                                      style={{ backgroundColor: opt.color }}
                                      className="w-3 h-3 rounded-full shrink-0 border border-border"
                                    />
                                  ) : null}
                                  <span className="font-label text-label-md text-on-surface">
                                    {opt.label}
                                  </span>
                                </div>
                                {opt.description ? (
                                  <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                                    {opt.description}
                                  </span>
                                ) : null}
                              </td>
                              <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                                <code className="px-2 py-0.5 rounded bg-surface-muted text-on-surface font-supporting text-supporting-sm">
                                  {opt.value}
                                </code>
                              </td>
                              <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${
                                    opt.status === "Active"
                                      ? "bg-success-container text-on-success-container"
                                      : "bg-surface-muted text-on-surface-muted"
                                  }`}
                                >
                                  {opt.status}
                                </span>
                              </td>
                              <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-gutter-xs">
                                  <button
                                    type="button"
                                    onClick={() => openEditOptionModal(opt)}
                                    className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleOptionStatus(opt)}
                                    className={`h-8 px-gutter-md rounded-control border border-border bg-surface-card font-supporting text-supporting-sm ${
                                      opt.status === "Active"
                                        ? "text-on-warning-container hover:bg-warning-container"
                                        : "text-on-success-container hover:bg-success-container"
                                    }`}
                                  >
                                    {opt.status === "Active" ? "Disable" : "Enable"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteOptionTarget(opt)}
                                    className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-error-container hover:bg-error-container font-supporting text-supporting-sm"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : null}
            </section>
          </div>
        </main>
      </div>

      {/* Add / Edit Category Modal */}
      {categoryModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="category-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-lg"
          onClick={() => setCategoryModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-surface-card border border-border rounded-card shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-gutter-xl py-gutter-lg border-b border-border flex items-center justify-between">
              <h2 id="category-modal-title" className="font-section text-section-heading text-on-surface">
                {editingCategoryId ? "Edit Dropdown Category" : "Add Dropdown Category"}
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setCategoryModalOpen(false)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCategorySubmit} noValidate className="p-gutter-xl flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="cat-name" className="font-label text-label-md text-on-surface">
                  Category Name <span className="text-error">*</span>
                </label>
                <input
                  id="cat-name"
                  type="text"
                  value={categoryForm.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setCategoryForm((f) => ({
                      ...f,
                      name,
                      key: editingCategoryId ? f.key : slugifyDropdownKey(name),
                    }));
                  }}
                  placeholder="e.g. Housekeeping Priorities"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
                {categoryErrors.name ? (
                  <span className="font-supporting text-supporting-sm text-error">
                    {categoryErrors.name}
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cat-key" className="font-label text-label-md text-on-surface">
                    Category Key <span className="text-error">*</span>
                  </label>
                  <input
                    id="cat-key"
                    type="text"
                    value={categoryForm.key}
                    onChange={(e) =>
                      setCategoryForm((f) => ({ ...f, key: e.target.value }))
                    }
                    placeholder="e.g. housekeeping_priorities"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  {categoryErrors.key ? (
                    <span className="font-supporting text-supporting-sm text-error">
                      {categoryErrors.key}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cat-module" className="font-label text-label-md text-on-surface">
                    Module <span className="text-error">*</span>
                  </label>
                  <select
                    id="cat-module"
                    value={categoryForm.module}
                    onChange={(e) =>
                      setCategoryForm((f) => ({ ...f, module: e.target.value }))
                    }
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="Room Inventory">Room Inventory</option>
                    <option value="Room Categories">Room Categories</option>
                    <option value="Reservations">Reservations</option>
                    <option value="Room Operations">Room Operations</option>
                    <option value="Payments & Billing">Payments &amp; Billing</option>
                    <option value="General Settings">General Settings</option>
                  </select>
                  {categoryErrors.module ? (
                    <span className="font-supporting text-supporting-sm text-error">
                      {categoryErrors.module}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="cat-desc" className="font-label text-label-md text-on-surface">
                  Description
                </label>
                <textarea
                  id="cat-desc"
                  rows={2}
                  value={categoryForm.description}
                  onChange={(e) =>
                    setCategoryForm((f) => ({ ...f, description: e.target.value }))
                  }
                  placeholder="Describe where this dropdown is used..."
                  className="p-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="pt-gutter-md border-t border-border flex items-center justify-end gap-gutter-md">
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(false)}
                  className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                >
                  {editingCategoryId ? "Save Category" : "Create Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Add / Edit Option Modal */}
      {optionModalOpen && selectedCategory ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="option-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-lg"
          onClick={() => setOptionModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-surface-card border border-border rounded-card shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-gutter-xl py-gutter-lg border-b border-border flex items-center justify-between">
              <div>
                <h2 id="option-modal-title" className="font-section text-section-heading text-on-surface">
                  {editingOptionId ? "Edit Dropdown Option" : "Add Dropdown Option"}
                </h2>
                <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                  Category: {selectedCategory.name}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setOptionModalOpen(false)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleOptionSubmit} noValidate className="p-gutter-xl flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="opt-label" className="font-label text-label-md text-on-surface">
                  Option Label <span className="text-error">*</span>
                </label>
                <input
                  id="opt-label"
                  type="text"
                  value={optionForm.label}
                  onChange={(e) => {
                    const label = e.target.value;
                    setOptionForm((f) => ({
                      ...f,
                      label,
                      value: editingOptionId ? f.value : slugifyDropdownKey(label),
                    }));
                  }}
                  placeholder="e.g. 5th Floor"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
                {optionErrors.label ? (
                  <span className="font-supporting text-supporting-sm text-error">
                    {optionErrors.label}
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="opt-value" className="font-label text-label-md text-on-surface">
                    Value Key <span className="text-error">*</span>
                  </label>
                  <input
                    id="opt-value"
                    type="text"
                    value={optionForm.value}
                    onChange={(e) =>
                      setOptionForm((f) => ({ ...f, value: e.target.value }))
                    }
                    placeholder="e.g. 5th_floor"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  {optionErrors.value ? (
                    <span className="font-supporting text-supporting-sm text-error">
                      {optionErrors.value}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="opt-status" className="font-label text-label-md text-on-surface">
                    Status
                  </label>
                  <select
                    id="opt-status"
                    value={optionForm.status}
                    onChange={(e) =>
                      setOptionForm((f) => ({
                        ...f,
                        status: e.target.value as DropdownOptionStatus,
                      }))
                    }
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="opt-color-hex" className="font-label text-label-md text-on-surface">
                  Color (Optional)
                </label>
                <div className="flex items-center gap-gutter-sm">
                  <input
                    id="opt-color-picker"
                    type="color"
                    aria-label="Pick option color"
                    value={
                      optionForm.color && /^#[0-9a-fA-F]{6}$/.test(optionForm.color)
                        ? optionForm.color
                        : "#4F46E5"
                    }
                    onChange={(e) =>
                      setOptionForm((f) => ({ ...f, color: e.target.value.toUpperCase() }))
                    }
                    className="vc-color-picker h-10 w-12 shrink-0 rounded-control border border-border bg-surface-card cursor-pointer"
                  />
                  <input
                    id="opt-color-hex"
                    type="text"
                    value={optionForm.color ?? ""}
                    onChange={(e) =>
                      setOptionForm((f) => ({ ...f, color: e.target.value }))
                    }
                    placeholder="e.g. #10B981 (leave blank for none)"
                    className="flex-1 h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  {optionForm.color ? (
                    <button
                      type="button"
                      onClick={() => setOptionForm((f) => ({ ...f, color: "" }))}
                      className="h-10 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface-muted hover:text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="opt-desc" className="font-label text-label-md text-on-surface">
                  Description (Optional)
                </label>
                <input
                  id="opt-desc"
                  type="text"
                  value={optionForm.description}
                  onChange={(e) =>
                    setOptionForm((f) => ({ ...f, description: e.target.value }))
                  }
                  placeholder="Short description for administrators..."
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="pt-gutter-md border-t border-border flex items-center justify-end gap-gutter-md">
                <button
                  type="button"
                  onClick={() => setOptionModalOpen(false)}
                  className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                >
                  {editingOptionId ? "Save Option" : "Add Option"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Delete Option Confirmation Modal */}
      {deleteOptionTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-option-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-lg"
          onClick={() => setDeleteOptionTarget(null)}
        >
          <div
            className="w-full max-w-md bg-surface-card border border-border rounded-card shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-gutter-xl py-gutter-lg border-b border-border">
              <h2 id="delete-option-title" className="font-section text-section-heading text-on-surface">
                Delete Option
              </h2>
              <p className="font-body text-body-md text-on-surface-muted mt-1">
                Are you sure you want to remove{" "}
                <span className="font-medium text-on-surface">{deleteOptionTarget.label}</span> from{" "}
                <span className="font-medium text-on-surface">{selectedCategory?.name}</span>?
              </p>
            </div>
            <div className="px-gutter-xl py-gutter-md flex items-center justify-end gap-gutter-md">
              <button
                type="button"
                onClick={() => setDeleteOptionTarget(null)}
                className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteOption}
                className="h-10 px-gutter-lg rounded-control bg-error text-on-primary hover:opacity-90 font-label text-label-md"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Toast */}
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-50 px-gutter-lg py-gutter-md rounded-control border shadow-md font-label text-label-md ${
            toast.isError
              ? "bg-error-container text-on-error-container border-error/30"
              : "bg-success-container text-on-success-container border-success/30"
          }`}
        >
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}

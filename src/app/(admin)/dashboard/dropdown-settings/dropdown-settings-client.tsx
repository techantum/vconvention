"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Select } from "@/components/ui/select";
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

type DropdownUsageTarget = {
  label: string;
  href: string;
};

const DROPDOWN_USAGE_MAP: Record<string, readonly DropdownUsageTarget[]> = {
  item_type: [
    { label: "Room Assets & Amenities", href: "/dashboard/room-assets-amenities" },
    { label: "Add / Edit Asset & Amenity", href: "/dashboard/add-edit-asset-and-amenity" },
  ],
  inspection_type: [
    { label: "Room Inspections", href: "/dashboard/room-inspections" },
    { label: "Schedule / Edit Inspection", href: "/dashboard/schedule-edit-inspection" },
  ],
  bedding_configuration: [
    { label: "Room Categories", href: "/dashboard/room-categories" },
    { label: "Add / Edit Room Category", href: "/dashboard/add-edit-room-category" },
  ],
  default_meal_plan: [
    { label: "Room Pricing", href: "/dashboard/room-pricing" },
    { label: "Add / Edit Rate Plan", href: "/dashboard/add-edit-rate-plan" },
  ],
  shift_window: [
    { label: "Service Manager Assignments", href: "/dashboard/service-manager-assignments" },
    { label: "Add / Edit Service Assignment", href: "/dashboard/add-edit-service-assignment" },
  ],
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
    itemType: "",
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
    let active = true;
    fetch("/api/dropdown-settings", { credentials: "same-origin", cache: "no-store" })
      .then((res) => res.json())
      .then((body: { ok?: boolean; data?: { categories?: DropdownCategory[] } }) => {
        if (active && body.ok && Array.isArray(body.data?.categories) && body.data.categories.length > 0) {
          setCategories(body.data.categories);
          setSelectedCategoryId(body.data.categories[0].id);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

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
      itemType: "",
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
      itemType: option.itemType ?? "",
      description: option.description,
      color: option.color ?? "",
      status: option.status,
    });
    setOptionErrors({});
    setOptionModalOpen(true);
  }

  async function handleOptionSubmit(event: React.FormEvent<HTMLFormElement>) {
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

    try {
      if (editingOptionId) {
        const res = await fetch(`/api/dropdown-settings/options/${encodeURIComponent(editingOptionId)}`, {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            label: trimmedLabel,
            value: resolvedValue,
            ...(optionForm.itemType ? { itemType: optionForm.itemType } : {}),
            status: optionForm.status,
          }),
        });
        const body = (await res.json()) as {
          ok?: boolean;
          data?: { option?: DropdownOption };
          error?: { message?: string };
        };
        if (!res.ok || !body.ok || !body.data?.option) {
          throw new Error(body.error?.message ?? "Failed to update option.");
        }
        const saved = body.data.option;
        setCategories((prev) =>
          prev.map((cat) =>
            cat.id !== selectedCategory.id
              ? cat
              : {
                  ...cat,
                  options: cat.options.map((opt) =>
                    opt.id === editingOptionId
                      ? { ...saved, description: trimmedDesc, color: trimmedColor }
                      : opt,
                  ),
                },
          ),
        );
      } else {
        const nextOrder =
          selectedCategory.options.reduce((max, o) => Math.max(max, o.sortOrder), 0) + 1;
        const res = await fetch("/api/dropdown-settings", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            groupId: selectedCategory.id,
            label: trimmedLabel,
            value: resolvedValue,
            ...(optionForm.itemType ? { itemType: optionForm.itemType } : {}),
            status: optionForm.status,
            sortOrder: nextOrder,
          }),
        });
        const body = (await res.json()) as {
          ok?: boolean;
          data?: { option?: DropdownOption };
          error?: { message?: string };
        };
        if (!res.ok || !body.ok || !body.data?.option) {
          throw new Error(body.error?.message ?? "Failed to add option.");
        }
        const created = { ...body.data.option, description: trimmedDesc, color: trimmedColor };
        setCategories((prev) =>
          prev.map((cat) =>
            cat.id !== selectedCategory.id ? cat : { ...cat, options: [...cat.options, created] },
          ),
        );
      }

      setOptionModalOpen(false);
      showToast(
        editingOptionId
          ? `Option "${trimmedLabel}" updated.`
          : `Option "${trimmedLabel}" added to ${selectedCategory.name}.`,
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Failed to save option.", true);
    }
  }

  async function handleToggleOptionStatus(option: DropdownOption) {
    if (!selectedCategory) return;
    const nextStatus: DropdownOptionStatus =
      option.status === "Active" ? "Inactive" : "Active";

    try {
      const res = await fetch(`/api/dropdown-settings/options/${encodeURIComponent(option.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !body.ok) {
        throw new Error(body.error?.message ?? "Failed to update option status.");
      }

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
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Failed to update option status.", true);
    }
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

  async function handleConfirmDeleteOption() {
    if (!selectedCategory || !deleteOptionTarget) return;
    const label = deleteOptionTarget.label;
    const targetId = deleteOptionTarget.id;
    try {
      const res = await fetch(`/api/dropdown-settings/options/${encodeURIComponent(targetId)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const body = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !body.ok) {
        throw new Error(body.error?.message ?? "Failed to remove option.");
      }

      setCategories((prev) =>
        prev.map((cat) =>
          cat.id === selectedCategory.id
            ? {
                ...cat,
                options: cat.options.filter((o) => o.id !== targetId),
              }
            : cat,
        ),
      );
      setDeleteOptionTarget(null);
      showToast(`Option "${label}" removed.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Failed to remove option.", true);
    }
  }

  return (
    <div className="min-h-screen flex bg-surface overflow-x-clip">
      

      {/* Fixed Left Sidebar (260px) — preserves original VCONVENTION Stitch layout */}
      <AdminSidebar activeHref="/dashboard/dropdown-settings" companyName={companyName} logoUrl={logoUrl} mobileOpen={mobileSidebarOpen} onMobileClose={() => setMobileSidebarOpen(false)} />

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
          </div>

          {/* Category Tabs + Full-Width Table */}
          <div className="flex flex-col gap-gutter-lg">
            {/* Category Tabs */}
            <div
              role="tablist"
              aria-label="Dropdown Categories"
              className="flex flex-wrap items-center gap-gutter-sm border-b border-border pb-gutter-md"
            >
              {categories.map((cat) => {
                const isSelected = selectedCategory?.id === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      setSelectedCategoryId(cat.id);
                      setOptionSearch("");
                      setOptionStatusFilter("all");
                    }}
                    className={`inline-flex items-center h-10 px-gutter-lg rounded-control border text-[13px] font-medium transition-colors duration-state-change ${
                      isSelected
                        ? "bg-primary text-on-primary border-primary"
                        : "bg-surface-card text-on-surface border-border hover:bg-surface-muted"
                    }`}
                  >
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Selected Category Options (Full Width) */}
            <section
              aria-label="Category Options"
              className="w-full bg-surface-card border border-border rounded-card overflow-hidden"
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
                      {(DROPDOWN_USAGE_MAP[selectedCategory.key]?.length ?? 0) > 0 ? (
                        <div className="mt-2.5 flex flex-wrap items-center gap-gutter-xs">
                          <span className="font-supporting text-supporting-sm text-on-surface-muted">
                            Used in:
                          </span>
                          {DROPDOWN_USAGE_MAP[selectedCategory.key].map((usage) => (
                            <Link
                              key={usage.href}
                              href={usage.href}
                              prefetch={false}
                              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-0.5 font-supporting text-supporting-sm text-on-surface hover:border-primary/40 hover:text-primary transition-colors"
                            >
                              <span>{usage.label}</span>
                              <svg
                                className="w-3 h-3 opacity-70"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M7 17 17 7" />
                                <path d="M7 7h10v10" />
                              </svg>
                            </Link>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-gutter-sm">
                      <PermissionGate permission="dropdown_settings.create">
                        <button
                          type="button"
                          onClick={openAddOptionModal}
                          className="inline-flex items-center gap-gutter-xs h-9 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                        >
                          <span>+ Add Option</span>
                        </button>
                      </PermissionGate>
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
                    <Select
                      aria-label="Filter options by status"
                      value={optionStatusFilter}
                      onChange={(e) => setOptionStatusFilter(e.target.value)}
                      className="h-9 pl-3 pr-9"
                      iconClassName="w-4 h-4 right-3"
                    >
                      <option value="all">All Statuses</option>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </Select>
                  </div>

                  {/* Options Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-surface border-b border-border">
                        <tr>
                          <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                            {selectedCategory.key === "item_type"
                              ? "Item Type"
                              : selectedCategory.key === "bedding_configuration"
                                ? "Bedding Type"
                                : selectedCategory.key === "default_meal_plan"
                                  ? "Meal Plan"
                                  : selectedCategory.key === "shift_window"
                                    ? "Shift Window"
                                    : selectedCategory.name}
                          </th>
                          {selectedCategory.key === "item_type" ? (
                            <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                              Value Key
                            </th>
                          ) : null}
                          <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                            Status
                          </th>
                          <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-center">
                            Action
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filteredOptions.length === 0 ? (
                          <tr>
                            <td
                              colSpan={selectedCategory.key === "item_type" ? 4 : 3}
                              className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                            >
                              No options found in this category.
                            </td>
                          </tr>
                        ) : (
                          filteredOptions.map((opt) => (
                            <tr key={opt.id} className="hover:bg-surface">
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
                              {selectedCategory.key === "item_type" ? (
                                <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                                  <code className="px-2 py-0.5 rounded bg-surface-muted text-on-surface font-supporting text-supporting-sm">
                                    {opt.itemType ||
                                      (opt.value === "asset"
                                        ? "Asset"
                                        : opt.value === "amenity"
                                          ? "Amenity"
                                          : opt.value)}
                                  </code>
                                </td>
                              ) : null}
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
                              <td className="py-gutter-md px-gutter-lg text-center whitespace-nowrap">
                                <div className="inline-flex items-center justify-center gap-gutter-xs">
                                  <PermissionGate permission="dropdown_settings.update">
                                    <button
                                      type="button"
                                      onClick={() => openEditOptionModal(opt)}
                                      className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                                    >
                                      Edit
                                    </button>
                                  </PermissionGate>
                                  <PermissionGate permission="dropdown_settings.update">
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
                                  </PermissionGate>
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
                <PermissionGate
                  permission={editingCategoryId ? "dropdown_settings.update" : "dropdown_settings.create"}
                >
                  <button
                    type="submit"
                    className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                  >
                    {editingCategoryId ? "Save Category" : "Create Category"}
                  </button>
                </PermissionGate>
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
              {selectedCategory.key === "item_type" ? (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="opt-item-type" className="font-label text-label-md text-on-surface">
                    Value Key
                  </label>
                  <select
                    id="opt-item-type"
                    value={optionForm.itemType ?? ""}
                    onChange={(e) =>
                      setOptionForm((f) => ({ ...f, itemType: e.target.value }))
                    }
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Select type</option>
                    <option value="Asset">Asset</option>
                    <option value="Amenity">Amenity</option>
                  </select>
                </div>
              ) : null}

              <div className="flex flex-col gap-1.5">
                <label htmlFor="opt-label" className="font-label text-label-md text-on-surface">
                  {selectedCategory.key === "item_type"
                    ? "Item Type"
                    : selectedCategory.key === "bedding_configuration"
                      ? "Bedding Type"
                      : selectedCategory.key === "default_meal_plan"
                        ? "Meal Plan"
                        : selectedCategory.key === "shift_window"
                          ? "Shift Window"
                          : selectedCategory.name}{" "}
                  <span className="text-error">*</span>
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
                      value: slugifyDropdownKey(label),
                    }));
                  }}
                  placeholder={
                    selectedCategory.key === "bedding_configuration"
                      ? "Enter bedding type"
                      : selectedCategory.key === "default_meal_plan"
                        ? "Enter meal plan"
                        : selectedCategory.key === "inspection_type"
                          ? "Enter inspection type"
                          : selectedCategory.key === "shift_window"
                            ? "Enter shift window (e.g., Morning Shift (07:00 – 15:00))"
                            : "Enter item type"
                  }
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
                {optionErrors.label ? (
                  <span className="font-supporting text-supporting-sm text-error">
                    {optionErrors.label}
                  </span>
                ) : null}
              </div>

              <div className="pt-gutter-md border-t border-border flex items-center justify-end gap-gutter-md">
                <button
                  type="button"
                  onClick={() => setOptionModalOpen(false)}
                  className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                >
                  Cancel
                </button>
                <PermissionGate
                  permission={editingOptionId ? "dropdown_settings.update" : "dropdown_settings.create"}
                >
                  <button
                    type="submit"
                    className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                  >
                    {editingOptionId ? "Save Option" : "Add Option"}
                  </button>
                </PermissionGate>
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

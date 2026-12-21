"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { setRouteState } from "@/lib/navigation/clean-route-state";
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
    { label: "Create Asset & Amenity", href: "/dashboard/room-assets-amenities/create" },
  ],
  inspection_type: [
    { label: "Room Inspections", href: "/dashboard/room-inspections" },
    { label: "Schedule Inspection", href: "/dashboard/room-inspections/create" },
  ],
  bedding_configuration: [
    { label: "Room Categories", href: "/dashboard/room-categories" },
    { label: "Create Room Category", href: "/dashboard/room-categories/create" },
  ],
  default_meal_plan: [
    { label: "Room Pricing", href: "/dashboard/room-pricing" },
    { label: "Create Rate Plan", href: "/dashboard/room-pricing/create" },
  ],
  shift_window: [
    { label: "Service Manager Assignments", href: "/dashboard/service-manager-assignments" },
    { label: "Add Service Assignment", href: "/dashboard/add-service-assignment" },
    { label: "Employee Management", href: "/dashboard/employee-management" },
  ],
  id_proof_type: [
    { label: "Walk-In Booking", href: "/dashboard/walk-in-booking" },
  ],
  employee_role: [
    { label: "Employee Management", href: "/dashboard/employee-management" },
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

  async function handleCategorySubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateCategoryForm(categoryForm, categories, editingCategoryId ?? undefined);
    setCategoryErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const trimmedName = categoryForm.name.trim();
    const resolvedKey = slugifyDropdownKey(categoryForm.key || trimmedName);
    const trimmedModule = categoryForm.module.trim();
    const trimmedDesc = categoryForm.description.trim();

    try {
      if (editingCategoryId) {
        const res = await fetch(
          `/api/dropdown-settings/groups/${encodeURIComponent(editingCategoryId)}`,
          {
            method: "PATCH",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: trimmedName,
              key: resolvedKey,
              module: trimmedModule,
              description: trimmedDesc || null,
            }),
          },
        );
        const body = (await res.json().catch(() => null)) as {
          ok?: boolean;
          data?: { category?: Omit<DropdownCategory, "options"> };
          error?: { message?: string };
        } | null;
        if (!res.ok || !body?.ok || !body.data?.category) {
          throw new Error(body?.error?.message ?? "Failed to update category.");
        }
        const saved = body.data.category;
        setCategories((prev) =>
          prev.map((c) =>
            c.id === editingCategoryId
              ? {
                  ...c,
                  name: saved.name,
                  key: saved.key,
                  module: trimmedModule || saved.module,
                  description: saved.description,
                }
              : c,
          ),
        );
        setCategoryModalOpen(false);
        showToast(`Category "${saved.name}" updated.`);
      } else {
        const res = await fetch("/api/dropdown-settings/groups", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: trimmedName,
            key: resolvedKey,
            module: trimmedModule,
            description: trimmedDesc || null,
          }),
        });
        const body = (await res.json().catch(() => null)) as {
          ok?: boolean;
          data?: { category?: DropdownCategory };
          error?: { message?: string };
        } | null;
        if (!res.ok || !body?.ok || !body.data?.category) {
          throw new Error(body?.error?.message ?? "Failed to create category.");
        }
        const saved = body.data.category;
        setCategories((prev) => [...prev, saved]);
        setSelectedCategoryId(saved.id);
        setCategoryModalOpen(false);
        showToast(`Dropdown category "${saved.name}" created.`);
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Unable to save dropdown category.",
        true,
      );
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
    <>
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
                        <Button
                          href="/dashboard/dropdown-settings/create"
                          onClick={() =>
                            setRouteState("dropdown-settings", {
                              categoryId: selectedCategory?.id,
                            })
                          }
                          variant="primary"
                          size="sm"
                          className="h-9 px-gutter-md font-label text-label-md cursor-pointer"
                        >
                          <span>+ Add Option</span>
                        </Button>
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
                                    <Button
                                      href="/dashboard/dropdown-settings/edit"
                                      onClick={() =>
                                        setRouteState("dropdown-settings", {
                                          categoryId: selectedCategory.id,
                                          optionId: opt.id,
                                        })
                                      }
                                      variant="secondary"
                                      size="sm"
                                      className="cursor-pointer"
                                    >
                                      Edit
                                    </Button>
                                  </PermissionGate>
                                  <PermissionGate permission="dropdown_settings.update">
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="sm"
                                      onClick={() => handleToggleOptionStatus(opt)}
                                      className={
                                        opt.status === "Active"
                                          ? "text-on-warning-container hover:bg-warning-container"
                                          : "text-on-success-container hover:bg-success-container"
                                      }
                                    >
                                      {opt.status === "Active" ? "Disable" : "Enable"}
                                    </Button>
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
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setDeleteOptionTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="md"
                onClick={handleConfirmDeleteOption}
              >
                Delete
              </Button>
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
    </>
  );
}

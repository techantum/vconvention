"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { getRouteState } from "@/lib/navigation/clean-route-state";
import {
  slugifyDropdownKey,
  validateOptionForm,
  type DropdownCategory,
  type DropdownOptionFormValues,
} from "./dropdown-settings-data";

function OptionFormContent({ mode }: { mode: "create" | "edit" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const categoryIdParam = searchParams.get("categoryId") ?? "";
  const optionIdParam = searchParams.get("optionId") ?? "";
  const [resolvedOptionId, setResolvedOptionId] = useState(optionIdParam);

  const [categories, setCategories] = useState<DropdownCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState(categoryIdParam);
  const [form, setForm] = useState<DropdownOptionFormValues>({
    label: "",
    value: "",
    itemType: "",
    description: "",
    color: "",
    status: "Active",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof DropdownOptionFormValues, string>>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/dropdown-settings", { credentials: "same-origin", cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          data?: { categories?: DropdownCategory[] };
        };
        if (!active || !body.ok || !Array.isArray(body.data?.categories)) return;
        const list = body.data.categories;
        setCategories(list);
        const saved = getRouteState<{ categoryId?: string; optionId?: string }>("dropdown-settings");
        const effCategoryId = categoryIdParam || saved.categoryId || "";
        const effOptionId = optionIdParam || saved.optionId || "";
        if (effOptionId) setResolvedOptionId(effOptionId);
        const cat =
          list.find((c) => c.id === effCategoryId) ??
          list.find((c) => c.options.some((o) => o.id === effOptionId)) ??
          list[0];
        if (cat) {
          setSelectedCategoryId(cat.id);
          if (mode === "edit" && effOptionId) {
            const opt = cat.options.find((o) => o.id === effOptionId);
            if (opt) {
              setForm({
                label: opt.label,
                value: opt.value,
                itemType: opt.itemType ?? "",
                description: opt.description ?? "",
                color: opt.color ?? "",
                status: opt.status,
              });
            }
          }
        }
      })
      .catch(() => {
        if (active) setToast({ message: "Failed to load dropdown settings.", isError: true });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [categoryIdParam, mode, optionIdParam, router]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) ?? null,
    [categories, selectedCategoryId],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCategory || saving) return;

    const validation = validateOptionForm(
      form,
      selectedCategory.options,
      mode === "edit" ? resolvedOptionId : undefined,
    );
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    const trimmedLabel = form.label.trim();
    const resolvedValue = form.value.trim() || slugifyDropdownKey(trimmedLabel);

    setSaving(true);
    try {
      const url =
        mode === "edit"
          ? `/api/dropdown-settings/options/${encodeURIComponent(resolvedOptionId)}`
          : "/api/dropdown-settings";
      const method = mode === "edit" ? "PATCH" : "POST";
      const nextOrder =
        selectedCategory.options.reduce((max, o) => Math.max(max, o.sortOrder), 0) + 1;

      const payload =
        mode === "edit"
          ? {
              label: trimmedLabel,
              value: resolvedValue,
              ...(form.itemType ? { itemType: form.itemType } : {}),
              status: form.status,
            }
          : {
              groupId: selectedCategory.id,
              label: trimmedLabel,
              value: resolvedValue,
              ...(form.itemType ? { itemType: form.itemType } : {}),
              status: form.status,
              sortOrder: nextOrder,
            };

      const res = await fetch(url, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: { message?: string };
      };
      if (!res.ok || !body.ok) {
        throw new Error(body.error?.message ?? "Failed to save option.");
      }
      router.push("/dashboard/dropdown-settings");
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : "Failed to save option.",
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div>
          <h1 className="font-title text-page-title text-on-surface">
            {mode === "edit" ? "Edit Dropdown Option" : "Add Dropdown Option"}
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            {selectedCategory ? `Category: ${selectedCategory.name}` : "Manage dropdown option details."}
          </p>
        </div>
        <Button href="/dashboard/dropdown-settings" variant="secondary" size="md" className="cursor-pointer">
          Back to Dropdown Settings
        </Button>
      </div>

      <section className="w-full max-w-4xl rounded-card border border-border bg-surface-card p-gutter-lg sm:p-gutter-xl shadow-xs">
        {loading ? (
          <p className="py-8 text-center font-body text-body-md text-on-surface-muted">
            Loading dropdown option...
          </p>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-xl">
            <div className="pb-gutter-md border-b border-border">
              <h2 className="font-section text-section-heading text-on-surface">
                Option Details
              </h2>
              <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                {selectedCategory?.key === "item_type"
                  ? "Configure the classification and display label for this room asset or amenity type."
                  : "Enter the option label that will appear in dropdown menus across the application."}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
              {mode === "create" && categories.length > 0 ? (
                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <label htmlFor="opt-category" className="font-label text-label-md text-on-surface">
                    Dropdown Category
                  </label>
                  <Select
                    id="opt-category"
                    value={selectedCategoryId}
                    onChange={(e) => setSelectedCategoryId(e.target.value)}
                    wrapperClassName="relative w-full"
                    className="h-10 w-full pl-gutter-md pr-9"
                    iconClassName="w-4 h-4 right-3"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}

              {selectedCategory?.key === "item_type" ? (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="opt-item-type" className="font-label text-label-md text-on-surface">
                    Value Key
                  </label>
                  <Select
                    id="opt-item-type"
                    value={form.itemType ?? ""}
                    onChange={(e) => setForm((f) => ({ ...f, itemType: e.target.value }))}
                    wrapperClassName="relative w-full"
                    className="h-10 w-full pl-gutter-md pr-9"
                    iconClassName="w-4 h-4 right-3"
                  >
                    <option value="">Select type</option>
                    <option value="Asset">Asset</option>
                    <option value="Amenity">Amenity</option>
                  </Select>
                </div>
              ) : null}

              <div
                className={`flex flex-col gap-1.5 ${
                  selectedCategory?.key === "item_type" ? "" : "md:col-span-2"
                }`}
              >
                <label htmlFor="opt-label" className="font-label text-label-md text-on-surface">
                  {selectedCategory?.key === "item_type"
                    ? "Item Type"
                    : selectedCategory?.key === "bedding_configuration"
                      ? "Bedding Type"
                      : selectedCategory?.key === "default_meal_plan"
                        ? "Meal Plan"
                        : selectedCategory?.key === "shift_window"
                          ? "Shift Window"
                          : selectedCategory?.name ?? "Option Label"}{" "}
                  <span className="text-error">*</span>
                </label>
                <input
                  id="opt-label"
                  type="text"
                  aria-invalid={Boolean(errors.label)}
                  value={form.label}
                  onChange={(e) => {
                    const label = e.target.value;
                    setForm((f) => ({
                      ...f,
                      label,
                      value: slugifyDropdownKey(label),
                    }));
                  }}
                  placeholder={
                    selectedCategory?.key === "bedding_configuration"
                      ? "Enter bedding type"
                      : selectedCategory?.key === "default_meal_plan"
                        ? "Enter meal plan"
                        : selectedCategory?.key === "inspection_type"
                          ? "Enter inspection type"
                          : selectedCategory?.key === "shift_window"
                            ? "Enter shift window (e.g., Morning Shift (07:00 – 15:00))"
                            : "Enter option label"
                  }
                  className={`h-10 w-full px-gutter-md rounded-control bg-surface-card text-on-surface border font-body text-body-md focus:outline-none focus:ring-2 transition-colors ${
                    errors.label
                      ? "border-error focus:border-error focus:ring-error/20"
                      : "border-border focus:border-primary focus:ring-primary/20"
                  }`}
                />
                {errors.label ? (
                  <span className="font-supporting text-supporting-sm text-error">
                    {errors.label}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="pt-gutter-md border-t border-border flex items-center justify-end gap-gutter-sm sm:gap-gutter-md">
              <Button href="/dashboard/dropdown-settings" variant="secondary" size="md">
                Cancel
              </Button>
              <PermissionGate
                permission={mode === "edit" ? "dropdown_settings.update" : "dropdown_settings.create"}
              >
                <Button type="submit" variant="primary" size="md" disabled={saving}>
                  {saving ? "Saving..." : mode === "edit" ? "Save Option" : "Add Option"}
                </Button>
              </PermissionGate>
            </div>
          </form>
        )}
      </section>

      {toast ? (
        <Toast
          message={toast.message}
          variant={toast.isError ? "error" : "success"}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </main>
  );
}

export function DropdownOptionFormPage({ mode }: { mode: "create" | "edit" }) {
  return (
    <Suspense fallback={<p className="p-gutter-xl text-sm text-on-surface-muted">Loading dropdown option...</p>}>
      <OptionFormContent mode={mode} />
    </Suspense>
  );
}

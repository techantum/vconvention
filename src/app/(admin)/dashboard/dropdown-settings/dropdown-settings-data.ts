export type DropdownOptionStatus = "Active" | "Inactive";

export type DropdownOption = {
  id: string;
  label: string;
  value: string;
  itemType?: string;
  description: string;
  color?: string;
  status: DropdownOptionStatus;
  sortOrder: number;
};

export type DropdownCategory = {
  id: string;
  name: string;
  key: string;
  module: string;
  description: string;
  options: DropdownOption[];
};

export type DropdownCategoryFormValues = {
  name: string;
  key: string;
  module: string;
  description: string;
};

export type DropdownOptionFormValues = {
  label: string;
  value: string;
  itemType?: string;
  description: string;
  color?: string;
  status: DropdownOptionStatus;
};

export function slugifyDropdownKey(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function validateCategoryForm(
  values: DropdownCategoryFormValues,
  existing: DropdownCategory[],
  editingId?: string,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const trimmedName = values.name.trim();
  const trimmedKey = slugifyDropdownKey(values.key || values.name);

  if (!trimmedName) {
    errors.name = "Category name is required.";
  }
  if (!trimmedKey) {
    errors.key = "Category key is required.";
  } else if (
    existing.some((c) => c.id !== editingId && c.key.toLowerCase() === trimmedKey.toLowerCase())
  ) {
    errors.key = `Category key "${trimmedKey}" already exists.`;
  }
  if (!values.module.trim()) {
    errors.module = "Module is required.";
  }

  return errors;
}

export function validateOptionForm(
  values: DropdownOptionFormValues,
  existingOptions: DropdownOption[],
  editingOptionId?: string,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const trimmedLabel = values.label.trim();
  const trimmedValue = values.value.trim() || slugifyDropdownKey(trimmedLabel);

  if (!trimmedLabel) {
    errors.label = "Option label is required.";
  }
  if (!trimmedValue) {
    errors.value = "Option value is required.";
  } else if (
    existingOptions.some(
      (o) =>
        o.id !== editingOptionId &&
        (o.value.toLowerCase() === trimmedValue.toLowerCase() ||
          o.label.trim().toLowerCase() === trimmedLabel.toLowerCase()),
    )
  ) {
    errors.label = `An option with this label or value already exists in this category.`;
  }

  return errors;
}

export const INITIAL_DROPDOWN_CATEGORIES: DropdownCategory[] = [
  {
    id: "cat-item-type",
    name: "Item Type",
    key: "item_type",
    module: "Room Assets & Amenities",
    description: "Item types selectable in Add / Edit Asset & Amenity.",
    options: [
      { id: "opt-it-1", label: "Guest Amenity", value: "amenity", description: "", status: "Active", sortOrder: 1 },
      { id: "opt-it-2", label: "Room Hardware / Fixed Asset", value: "asset", description: "", status: "Active", sortOrder: 2 },
    ],
  },
];

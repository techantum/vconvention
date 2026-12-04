export type DropdownOptionStatus = "Active" | "Inactive";

export type DropdownOption = {
  id: string;
  label: string;
  value: string;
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
    id: "cat-housekeeping-status",
    name: "Housekeeping Status",
    key: "housekeeping_status",
    module: "Room Inventory",
    description: "Housekeeping readiness states selectable for physical rooms.",
    options: [
      { id: "opt-hk-1", label: "Clean & Inspected", value: "clean_inspected", description: "Cleaned, inspected, and ready for guest arrival", color: "#10B981", status: "Active", sortOrder: 1 },
      { id: "opt-hk-2", label: "Dirty / Turnover Pending", value: "dirty_turnover_pending", description: "Requires housekeeping turnover after checkout", color: "#F59E0B", status: "Active", sortOrder: 2 },
      { id: "opt-hk-3", label: "Inspecting", value: "inspecting", description: "Undergoing supervisor quality inspection", color: "#3B82F6", status: "Active", sortOrder: 3 },
      { id: "opt-hk-4", label: "Under Maintenance", value: "under_maintenance", description: "Held for engineering or maintenance servicing", color: "#EF4444", status: "Active", sortOrder: 4 },
    ],
  },
  {
    id: "cat-operational-status",
    name: "Operational Status",
    key: "operational_status",
    module: "Room Inventory",
    description: "Operational lifecycle statuses for rooms across inventory and front desk.",
    options: [
      { id: "opt-op-1", label: "Available", value: "available", description: "Open and ready for reservation or walk-in check-in", color: "#10B981", status: "Active", sortOrder: 1 },
      { id: "opt-op-2", label: "Reserved", value: "reserved", description: "Allocated to an upcoming confirmed booking", color: "#4F46E5", status: "Active", sortOrder: 2 },
      { id: "opt-op-3", label: "Occupied", value: "occupied", description: "Currently occupied by a checked-in guest", color: "#3B82F6", status: "Active", sortOrder: 3 },
      { id: "opt-op-4", label: "Cleaning", value: "cleaning", description: "In housekeeping turnover before becoming available", color: "#F59E0B", status: "Active", sortOrder: 4 },
      { id: "opt-op-5", label: "Maintenance", value: "maintenance", description: "Temporarily out of service for maintenance", color: "#EF4444", status: "Active", sortOrder: 5 },
    ],
  },
  {
    id: "cat-room-category",
    name: "Room Category",
    key: "room_category",
    module: "Room Inventory",
    description: "Room category options available when configuring room inventory.",
    options: [
      { id: "opt-rc-1", label: "Standard", value: "standard", description: "260 sq.ft standard guest room", status: "Active", sortOrder: 1 },
      { id: "opt-rc-2", label: "Deluxe", value: "deluxe", description: "340 sq.ft deluxe room with city or poolside view", status: "Active", sortOrder: 2 },
      { id: "opt-rc-3", label: "Vididhillu", value: "vididhillu", description: "440 sq.ft heritage courtyard residence", status: "Active", sortOrder: 3 },
      { id: "opt-rc-4", label: "Suite", value: "suite", description: "520 sq.ft executive suite with living lounge", status: "Active", sortOrder: 4 },
    ],
  },
];

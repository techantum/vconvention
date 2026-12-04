export type DropdownOptionStatus = "Active" | "Inactive";

export type DropdownOption = {
  id: string;
  label: string;
  value: string;
  description: string;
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
    id: "cat-floors",
    name: "Floors",
    key: "room_floors",
    module: "Room Inventory",
    description: "Floor levels selectable when adding or filtering physical rooms.",
    options: [
      { id: "opt-fl-1", label: "1st Floor", value: "1st_floor", description: "Ground / Lobby level guest wing", status: "Active", sortOrder: 1 },
      { id: "opt-fl-2", label: "2nd Floor", value: "2nd_floor", description: "Standard & Deluxe guest floors", status: "Active", sortOrder: 2 },
      { id: "opt-fl-3", label: "3rd Floor", value: "3rd_floor", description: "Deluxe & Vididhillu heritage wing", status: "Active", sortOrder: 3 },
      { id: "opt-fl-4", label: "4th Floor", value: "4th_floor", description: "Executive Suite level", status: "Active", sortOrder: 4 },
    ],
  },
  {
    id: "cat-wings",
    name: "Wings & Locations",
    key: "room_locations",
    module: "Room Inventory",
    description: "Building wings and view labels assigned to rooms.",
    options: [
      { id: "opt-wg-1", label: "East Wing • Courtyard", value: "east_courtyard", description: "Overlooking inner courtyard", status: "Active", sortOrder: 1 },
      { id: "opt-wg-2", label: "North Wing • City View", value: "north_city", description: "Facing main boulevard and city skyline", status: "Active", sortOrder: 2 },
      { id: "opt-wg-3", label: "Heritage Block • Garden", value: "heritage_garden", description: "Vididhillu traditional garden block", status: "Active", sortOrder: 3 },
      { id: "opt-wg-4", label: "Executive Wing • Pool View", value: "exec_pool", description: "Suite wing overlooking poolside terrace", status: "Active", sortOrder: 4 },
      { id: "opt-wg-5", label: "South Wing • Poolside", value: "south_poolside", description: "Direct access to pool deck", status: "Active", sortOrder: 5 },
      { id: "opt-wg-6", label: "West Wing • Atrium View", value: "west_atrium", description: "Quiet atrium-facing rooms", status: "Inactive", sortOrder: 6 },
    ],
  },
  {
    id: "cat-block-reasons",
    name: "Room Blocking Reasons",
    key: "room_block_reasons",
    module: "Room Inventory",
    description: "Predefined reasons available when blocking rooms from inventory.",
    options: [
      { id: "opt-br-1", label: "Maintenance", value: "maintenance", description: "Scheduled or urgent engineering repair", status: "Active", sortOrder: 1 },
      { id: "opt-br-2", label: "Deep Cleaning", value: "deep_cleaning", description: "Extended housekeeping & sanitization", status: "Active", sortOrder: 2 },
      { id: "opt-br-3", label: "VIP Hold", value: "vip_hold", description: "Reserved hold for VIP guests", status: "Active", sortOrder: 3 },
      { id: "opt-br-4", label: "Event / Convention Hold", value: "event_hold", description: "Held for convention delegates & speakers", status: "Active", sortOrder: 4 },
      { id: "opt-br-5", label: "Renovation", value: "renovation", description: "Long-term refurbishment or upgrade", status: "Active", sortOrder: 5 },
      { id: "opt-br-6", label: "Inspection", value: "inspection", description: "Quality assurance or safety audit", status: "Active", sortOrder: 6 },
    ],
  },
  {
    id: "cat-bedding",
    name: "Bedding Configurations",
    key: "bedding_configurations",
    module: "Room Categories",
    description: "Bed types selectable in Room Categories setup.",
    options: [
      { id: "opt-bd-1", label: "Double Bed", value: "double_bed", description: "Single full-size double bed", status: "Active", sortOrder: 1 },
      { id: "opt-bd-2", label: "Queen / Twin Bed", value: "queen_twin", description: "Configurable queen or twin single beds", status: "Active", sortOrder: 2 },
      { id: "opt-bd-3", label: "King Bed + Living Lounge", value: "king_lounge", description: "King bed with separate seating area", status: "Active", sortOrder: 3 },
      { id: "opt-bd-4", label: "Heritage Courtyard & King Bed", value: "heritage_king", description: "Vididhillu traditional king suite", status: "Active", sortOrder: 4 },
    ],
  },
  {
    id: "cat-id-proofs",
    name: "Guest ID Proof Types",
    key: "guest_id_proofs",
    module: "Reservations",
    description: "Accepted government identification documents during check-in.",
    options: [
      { id: "opt-id-1", label: "Aadhaar Card", value: "aadhaar", description: "UIDAI national identity card", status: "Active", sortOrder: 1 },
      { id: "opt-id-2", label: "Passport", value: "passport", description: "Mandatory for international guests", status: "Active", sortOrder: 2 },
      { id: "opt-id-3", label: "Driving License", value: "driving_license", description: "Valid state-issued driving license", status: "Active", sortOrder: 3 },
      { id: "opt-id-4", label: "Voter ID", value: "voter_id", description: "Election Commission photo ID", status: "Active", sortOrder: 4 },
    ],
  },
  {
    id: "cat-payment-modes",
    name: "Payment Modes",
    key: "payment_modes",
    module: "Payments & Billing",
    description: "Allowed payment methods for front-desk settlements and invoices.",
    options: [
      { id: "opt-pm-1", label: "Cash", value: "cash", description: "Front desk cash collection", status: "Active", sortOrder: 1 },
      { id: "opt-pm-2", label: "UPI", value: "upi", description: "QR / UPI instant transfer", status: "Active", sortOrder: 2 },
      { id: "opt-pm-3", label: "Credit / Debit Card (EDC)", value: "edc_card", description: "POS terminal card payment", status: "Active", sortOrder: 3 },
      { id: "opt-pm-4", label: "Bank Transfer (NEFT / RTGS)", value: "bank_transfer", description: "Direct corporate bank remittance", status: "Active", sortOrder: 4 },
    ],
  },
];

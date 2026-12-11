export type RoomCategory = "Standard" | "Deluxe" | "Vididhillu" | "Suite" | (string & {});

export type RoomStatus =
  | "Available"
  | "Reserved"
  | "Occupied"
  | "Cleaning"
  | "Maintenance";

export type HousekeepingStatus =
  | "Clean & Inspected"
  | "Dirty / Turnover Pending"
  | "Inspecting"
  | "Under Maintenance";

export const HOUSEKEEPING_STATUSES: readonly HousekeepingStatus[] = [
  "Clean & Inspected",
  "Dirty / Turnover Pending",
  "Inspecting",
  "Under Maintenance",
] as const;

export function defaultHousekeepingStatus(status: RoomStatus): HousekeepingStatus {
  if (status === "Cleaning") return "Dirty / Turnover Pending";
  if (status === "Maintenance") return "Under Maintenance";
  return "Clean & Inspected";
}

export type RoomBlockReason =
  | "Maintenance"
  | "Deep Cleaning"
  | "VIP Hold"
  | "Event / Convention Hold"
  | "Renovation"
  | "Inspection";

export type RoomBlockRecord = {
  id: string;
  reason: RoomBlockReason;
  startDate: string;
  endDate: string;
  remarks: string;
  status: "Active" | "Released";
  createdAt: string;
  releasedAt?: string;
  releaseRemarks?: string;
};

export type RoomStatusHistoryEntry = {
  id: string;
  previousStatus: RoomStatus | null;
  newStatus: RoomStatus;
  reason: string;
  changedBy: string;
  changedAt: string;
};

export type FallbackHotelOption = {
  id?: string;
  code: string;
  name: string;
  totalFloors?: number | null;
};

export const FALLBACK_HOTELS: readonly FallbackHotelOption[] = [
  { code: "VCONV-HYD", name: "V Convention Main Property", totalFloors: 4 },
  { code: "VCONV-HER", name: "V Convention Heritage Wing", totalFloors: 3 },
  { code: "VCONV-GRD", name: "V Convention Grand Suites", totalFloors: 6 },
] as const;

export function formatOrdinalFloor(floorNumber: number): string {
  const mod100 = floorNumber % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${floorNumber}th Floor`;
  }
  switch (floorNumber % 10) {
    case 1:
      return `${floorNumber}st Floor`;
    case 2:
      return `${floorNumber}nd Floor`;
    case 3:
      return `${floorNumber}rd Floor`;
    default:
      return `${floorNumber}th Floor`;
  }
}

const HOTEL_GROUND_FLOOR_STORAGE_KEY = "vconvention.hotelGroundFloorMap";

export function loadHotelGroundFloor(hotelId?: string | null, hotelCode?: string | null): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(HOTEL_GROUND_FLOOR_STORAGE_KEY);
    if (!raw) return false;
    const map = JSON.parse(raw) as Record<string, boolean>;
    if (hotelId && typeof map[hotelId] === "boolean") return map[hotelId];
    if (hotelCode && typeof map[hotelCode.toUpperCase()] === "boolean") {
      return map[hotelCode.toUpperCase()];
    }
    return false;
  } catch {
    return false;
  }
}

export function saveHotelGroundFloor(
  hotelId: string | undefined | null,
  hotelCode: string | undefined | null,
  includeGroundFloor: boolean,
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(HOTEL_GROUND_FLOOR_STORAGE_KEY);
    const map: Record<string, boolean> = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    if (hotelId) map[hotelId] = includeGroundFloor;
    if (hotelCode) map[hotelCode.toUpperCase()] = includeGroundFloor;
    window.localStorage.setItem(HOTEL_GROUND_FLOOR_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function buildFloorOptions(
  totalFloors?: number | null,
  includeGroundFloor = false,
): string[] {
  if (typeof totalFloors === "number" && Number.isFinite(totalFloors) && totalFloors >= 1) {
    const count = Math.min(Math.floor(totalFloors), 100);
    if (includeGroundFloor) {
      return [
        "Ground Floor",
        ...Array.from({ length: Math.max(0, count - 1) }, (_, idx) => formatOrdinalFloor(idx + 1)),
      ];
    }
    return Array.from({ length: count }, (_, idx) => formatOrdinalFloor(idx + 1));
  }
  return [...DEFAULT_FLOORS];
}

export type AssignedRoomAssetAmenity = {
  id: string;
  name: string;
  kind: string;
  itemTypeLabel: string;
  replacementCost: number | null;
};

export type RoomRecord = {
  id: string;
  hotelId?: string;
  hotelCode?: string;
  hotelName?: string;
  roomNumber: string;
  category: RoomCategory;
  floor: string;
  location: string;
  description: string;
  status: RoomStatus;
  isActive?: boolean;
  housekeepingStatus?: HousekeepingStatus;
  assignedAssetsAmenities?: AssignedRoomAssetAmenity[];
  blocks: RoomBlockRecord[];
  statusHistory: RoomStatusHistoryEntry[];
};

export type RoomFormValues = {
  hotelId?: string;
  hotelCode?: string;
  hotelName?: string;
  roomNumber: string;
  category: RoomCategory | "";
  floor: string;
  location: string;
  description: string;
  status: RoomStatus;
  isActive?: boolean;
  housekeepingStatus?: HousekeepingStatus;
  statusReason?: string;
};

export type RoomBlockFormValues = {
  reason: RoomBlockReason;
  startDate: string;
  endDate: string;
  remarks: string;
};

export type RoomInventorySummary = {
  total: number;
  available: number;
  reserved: number;
  occupied: number;
  cleaning: number;
  maintenance: number;
};

export const ROOM_CATEGORIES: readonly RoomCategory[] = [
  "Standard",
  "Deluxe",
  "Vididhillu",
  "Suite",
] as const;

export const ROOM_STATUSES: readonly RoomStatus[] = [
  "Available",
  "Reserved",
  "Occupied",
  "Cleaning",
  "Maintenance",
] as const;

export const ROOM_BLOCK_REASONS: readonly RoomBlockReason[] = [
  "Maintenance",
  "Deep Cleaning",
  "VIP Hold",
  "Event / Convention Hold",
  "Renovation",
  "Inspection",
] as const;

export const DEFAULT_FLOORS: readonly string[] = [
  "1st Floor",
  "2nd Floor",
  "3rd Floor",
  "4th Floor",
] as const;

export const VALID_STATUS_TRANSITIONS: Record<RoomStatus, readonly RoomStatus[]> = {
  Available: ["Reserved", "Occupied", "Cleaning", "Maintenance"],
  Reserved: ["Occupied", "Available", "Maintenance"],
  Occupied: ["Cleaning", "Maintenance"],
  Cleaning: ["Available", "Maintenance"],
  Maintenance: ["Cleaning", "Available"],
};

export function getAllowedTargetStatuses(currentStatus: RoomStatus): RoomStatus[] {
  return [currentStatus, ...VALID_STATUS_TRANSITIONS[currentStatus]];
}

export function isValidStatusTransition(from: RoomStatus, to: RoomStatus): boolean {
  if (from === to) return true;
  return VALID_STATUS_TRANSITIONS[from].includes(to);
}

export function canChangeRoomCategory(room: RoomRecord): boolean {
  return room.status !== "Occupied" && room.status !== "Reserved";
}

export function getActiveBlocks(room: RoomRecord): RoomBlockRecord[] {
  return room.blocks.filter((b) => b.status === "Active");
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysIsoDate(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function computeRoomSummary(rooms: RoomRecord[]): RoomInventorySummary {
  let available = 0;
  let reserved = 0;
  let occupied = 0;
  let cleaning = 0;
  let maintenance = 0;

  for (const room of rooms) {
    switch (room.status) {
      case "Available":
        available += 1;
        break;
      case "Reserved":
        reserved += 1;
        break;
      case "Occupied":
        occupied += 1;
        break;
      case "Cleaning":
        cleaning += 1;
        break;
      case "Maintenance":
        maintenance += 1;
        break;
    }
  }

  return {
    total: rooms.length,
    available,
    reserved,
    occupied,
    cleaning,
    maintenance,
  };
}

export function validateRoomForm(
  values: RoomFormValues,
  existingRooms: RoomRecord[],
  editingRoomId?: string,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const trimmedNumber = values.roomNumber.trim();

  if (!trimmedNumber) {
    errors.roomNumber = "Room number is required.";
  } else if (!/^[A-Za-z0-9-]+$/.test(trimmedNumber)) {
    errors.roomNumber = "Room number may only contain letters, numbers, and hyphens.";
  } else {
    const duplicate = existingRooms.find(
      (r) =>
        r.id !== editingRoomId &&
        r.roomNumber.trim().toLowerCase() === trimmedNumber.toLowerCase(),
    );
    if (duplicate) {
      errors.roomNumber = `Room number "${trimmedNumber}" already exists.`;
    }
  }

  if (!values.category || !values.category.trim()) {
    errors.category = "Room category is required.";
  }

  if (!values.floor.trim()) {
    errors.floor = "Floor is required.";
  }

  if (!ROOM_STATUSES.includes(values.status)) {
    errors.status = "Valid room status is required.";
  }

  if (editingRoomId) {
    const existing = existingRooms.find((r) => r.id === editingRoomId);
    if (existing) {
      if (!isValidStatusTransition(existing.status, values.status)) {
        errors.status = `Cannot transition directly from ${existing.status} to ${values.status}.`;
      }
      if (!canChangeRoomCategory(existing) && values.category !== existing.category) {
        errors.category = `Category cannot be changed while room is ${existing.status}.`;
      }
    }
  }

  return errors;
}

export function validateRoomBlockForm(values: RoomBlockFormValues): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!ROOM_BLOCK_REASONS.includes(values.reason)) {
    errors.reason = "Blocking reason is required.";
  }
  if (!values.startDate) {
    errors.startDate = "Start date is required.";
  }
  if (!values.endDate) {
    errors.endDate = "End date is required.";
  }
  if (values.startDate && values.endDate && values.endDate < values.startDate) {
    errors.endDate = "End date must be on or after the start date.";
  }

  return errors;
}

export function filterRooms(
  rooms: RoomRecord[],
  filters: {
    search: string;
    category: string;
    floor: string;
    status: string;
    activity?: "all" | "active" | "disabled";
  },
): RoomRecord[] {
  const query = filters.search.trim().toLowerCase();
  return rooms.filter((room) => {
    if (query && !room.roomNumber.toLowerCase().includes(query)) {
      return false;
    }
    if (filters.category !== "all" && room.category !== filters.category) {
      return false;
    }
    if (filters.floor !== "all" && room.floor !== filters.floor) {
      return false;
    }
    if (filters.status !== "all" && room.status !== filters.status) {
      return false;
    }
    const isActive = room.isActive !== false;
    if (filters.activity === "active" && !isActive) {
      return false;
    }
    if (filters.activity === "disabled" && isActive) {
      return false;
    }
    return true;
  });
}

function createInitialRooms(): RoomRecord[] {
  const today = todayIsoDate();
  const plusThreeDays = addDaysIsoDate(today, 3);
  const plusFiveDays = addDaysIsoDate(today, 5);

  const seedSpecs: Array<{
    roomNumber: string;
    category: RoomCategory;
    floor: string;
    location: string;
    description: string;
    status: RoomStatus;
    housekeepingStatus: HousekeepingStatus;
    block?: { reason: RoomBlockReason; endDate: string; remarks: string };
  }> = [
    {
      roomNumber: "101",
      category: "Standard",
      floor: "1st Floor",
      location: "East Wing • Courtyard",
      description: "260 sq.ft standard guest room with double bed, work desk, and courtyard access.",
      status: "Occupied",
      housekeepingStatus: "Clean & Inspected",
    },
    {
      roomNumber: "102",
      category: "Standard",
      floor: "1st Floor",
      location: "East Wing • Garden Side",
      description: "260 sq.ft standard guest room facing the inner garden.",
      status: "Available",
      housekeepingStatus: "Clean & Inspected",
    },
    {
      roomNumber: "103",
      category: "Standard",
      floor: "1st Floor",
      location: "West Wing • Courtyard",
      description: "260 sq.ft standard guest room near lobby atrium.",
      status: "Cleaning",
      housekeepingStatus: "Dirty / Turnover Pending",
    },
    {
      roomNumber: "201",
      category: "Deluxe",
      floor: "2nd Floor",
      location: "North Wing • City View",
      description: "340 sq.ft deluxe room with queen/twin bedding and city view.",
      status: "Available",
      housekeepingStatus: "Clean & Inspected",
    },
    {
      roomNumber: "205",
      category: "Deluxe",
      floor: "2nd Floor",
      location: "South Wing • Poolside",
      description: "340 sq.ft deluxe room overlooking the poolside terrace.",
      status: "Reserved",
      housekeepingStatus: "Clean & Inspected",
    },
    {
      roomNumber: "208",
      category: "Deluxe",
      floor: "2nd Floor",
      location: "North Wing • Convention Plaza",
      description: "340 sq.ft deluxe room with lounge seating and convention plaza view.",
      status: "Occupied",
      housekeepingStatus: "Clean & Inspected",
    },
    {
      roomNumber: "304",
      category: "Vididhillu",
      floor: "3rd Floor",
      location: "Heritage Block • Garden",
      description: "440 sq.ft Vididhillu heritage residence with king bed and courtyard verandah.",
      status: "Maintenance",
      housekeepingStatus: "Under Maintenance",
      block: {
        reason: "Maintenance",
        endDate: plusThreeDays,
        remarks: "Scheduled preventive AC servicing and fixture check.",
      },
    },
    {
      roomNumber: "309",
      category: "Vididhillu",
      floor: "3rd Floor",
      location: "Heritage Block • Lotus Pond",
      description: "440 sq.ft Vididhillu heritage residence with ceremonial decor and garden verandah.",
      status: "Available",
      housekeepingStatus: "Inspecting",
    },
    {
      roomNumber: "401",
      category: "Suite",
      floor: "4th Floor",
      location: "Executive Wing • Panoramic City",
      description: "520 sq.ft executive suite with king bed, living lounge, and VIP amenities.",
      status: "Available",
      housekeepingStatus: "Clean & Inspected",
      block: {
        reason: "Event / Convention Hold",
        endDate: plusFiveDays,
        remarks: "Held for keynote speaker delegation.",
      },
    },
    {
      roomNumber: "402",
      category: "Suite",
      floor: "4th Floor",
      location: "Executive Wing • Pool View",
      description: "520 sq.ft executive suite with corner balcony and connecting door to 401.",
      status: "Reserved",
      housekeepingStatus: "Clean & Inspected",
    },
  ];

  return seedSpecs.map((spec) => {
    const history: RoomStatusHistoryEntry[] = [
      {
        id: `hist-${spec.roomNumber}-1`,
        previousStatus: null,
        newStatus: "Available",
        reason: "Initial inventory onboarding",
        changedBy: "Super Admin",
        changedAt: "2026-11-15 09:00",
      },
    ];

    if (spec.status !== "Available") {
      history.unshift({
        id: `hist-${spec.roomNumber}-2`,
        previousStatus: "Available",
        newStatus: spec.status,
        reason:
          spec.status === "Occupied"
            ? "Guest checked in"
            : spec.status === "Reserved"
              ? "Allocated to upcoming convention booking"
              : spec.status === "Cleaning"
                ? "Turnover housekeeping in progress"
                : "Scheduled preventive HVAC & plumbing inspection",
        changedBy: spec.status === "Cleaning" ? "Housekeeping Lead" : "Front Desk Operations",
        changedAt: "2026-12-04 08:30",
      });
    }

    const blocks: RoomBlockRecord[] = spec.block
      ? [
          {
            id: `blk-${spec.roomNumber}-1`,
            reason: spec.block.reason,
            startDate: today,
            endDate: spec.block.endDate,
            remarks: spec.block.remarks,
            status: "Active",
            createdAt: "2026-12-04 08:30",
          },
        ]
      : [];

    return {
      id: `room-${spec.roomNumber}`,
      roomNumber: spec.roomNumber,
      category: spec.category,
      floor: spec.floor,
      location: spec.location,
      description: spec.description,
      status: spec.status,
      housekeepingStatus: spec.housekeepingStatus,
      blocks,
      statusHistory: history,
    };
  });
}

export const INITIAL_ROOM_INVENTORY: RoomRecord[] = createInitialRooms();

const STORAGE_KEY = "vconvention.roomInventory.v2";
const FLASH_TOAST_KEY = "vconvention.roomInventory.flashToast";
const SELECTED_HOTEL_KEY = "vconvention.roomInventory.selectedHotel";

export function loadSelectedHotelKey(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(SELECTED_HOTEL_KEY);
  } catch {
    return null;
  }
}

export function saveSelectedHotelKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SELECTED_HOTEL_KEY, key);
  } catch {
    // ignore storage errors
  }
}

export function loadRoomInventory(): RoomRecord[] {
  if (typeof window === "undefined") return INITIAL_ROOM_INVENTORY;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_ROOM_INVENTORY;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as RoomRecord[];
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_ROOM_INVENTORY;
}

export function saveRoomInventory(rooms: RoomRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(rooms));
  } catch {
    // ignore storage errors
  }
}

export function setRoomInventoryFlashToast(message: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(FLASH_TOAST_KEY, message);
  } catch {
    // ignore storage errors
  }
}

export function consumeRoomInventoryFlashToast(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const msg = window.sessionStorage.getItem(FLASH_TOAST_KEY);
    if (msg) {
      window.sessionStorage.removeItem(FLASH_TOAST_KEY);
      return msg;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}


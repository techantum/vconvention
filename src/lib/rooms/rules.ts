export const ROOM_STATUSES = [
  "available",
  "reserved",
  "occupied",
  "cleaning",
  "maintenance",
] as const;

export type RoomStatus = (typeof ROOM_STATUSES)[number];

export const ROOM_BLOCK_REASONS = [
  "maintenance",
  "renovation",
  "vip_hold",
  "deep_cleaning",
  "operational_hold",
  "other",
] as const;

export type RoomBlockReason = (typeof ROOM_BLOCK_REASONS)[number];

export const ROOM_BLOCK_STATUSES = ["active", "released", "expired"] as const;
export type RoomBlockStatus = (typeof ROOM_BLOCK_STATUSES)[number];

export const ALLOCATION_SOURCES = ["walk_in", "direct", "ota", "corporate", "group"] as const;
export type AllocationSource = (typeof ALLOCATION_SOURCES)[number];

export const ALLOCATION_STATUSES = [
  "confirmed",
  "checked_in",
  "checked_out",
  "cancelled",
] as const;
export type AllocationStatus = (typeof ALLOCATION_STATUSES)[number];

export const ROOM_STATUS_LABELS: Record<RoomStatus, string> = {
  available: "Available",
  reserved: "Reserved",
  occupied: "Occupied",
  cleaning: "Cleaning",
  maintenance: "Maintenance",
};

export const ROOM_BLOCK_REASON_LABELS: Record<RoomBlockReason, string> = {
  maintenance: "Maintenance",
  renovation: "Renovation",
  vip_hold: "VIP Hold",
  deep_cleaning: "Deep Cleaning",
  operational_hold: "Operational Hold",
  other: "Other",
};

/**
 * Approved SOW operational status transition matrix:
 * - available   -> reserved, occupied, cleaning, maintenance
 * - reserved    -> occupied, available, maintenance
 * - occupied    -> cleaning, maintenance (cannot skip cleaning to become directly available or reserved)
 * - cleaning    -> available, maintenance
 * - maintenance -> cleaning, available
 */
export const ALLOWED_ROOM_STATUS_TRANSITIONS: Record<RoomStatus, readonly RoomStatus[]> = {
  available: ["reserved", "occupied", "cleaning", "maintenance"],
  reserved: ["occupied", "available", "maintenance"],
  occupied: ["cleaning", "maintenance"],
  cleaning: ["available", "maintenance"],
  maintenance: ["cleaning", "available"],
};

export function isValidStatusTransition(from: RoomStatus, to: RoomStatus): boolean {
  if (from === to) return false;
  return ALLOWED_ROOM_STATUS_TRANSITIONS[from].includes(to);
}

export function statusTransitionRequiresReason(from: RoomStatus, to: RoomStatus): boolean {
  return to === "maintenance" || (from === "reserved" && to === "available");
}

export function getAllowedNextStatuses(current: RoomStatus): readonly RoomStatus[] {
  return ALLOWED_ROOM_STATUS_TRANSITIONS[current];
}

/**
 * Parse a YYYY-MM-DD calendar date string into UTC epoch milliseconds (midnight UTC).
 * Returns null for invalid dates.
 */
export function parseIsoDate(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const dt = Date.UTC(y, m - 1, d);
  const check = new Date(dt);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayIsoDate(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const ms = parseIsoDate(isoDate);
  if (ms === null) throw new Error(`Invalid ISO date: ${isoDate}`);
  const next = new Date(ms + days * 86_400_000);
  return formatIsoDate(next);
}

/**
 * Half-open interval overlap check: [startA, endA) overlaps [startB, endB)
 * iff startA < endB && startB < endA.
 * Used for hotel stays where checkout date is available for the next check-in.
 */
export function staysOverlap(
  checkInA: string,
  checkOutA: string,
  checkInB: string,
  checkOutB: string,
): boolean {
  return checkInA < checkOutB && checkInB < checkOutA;
}

/**
 * Inclusive block interval overlap check: [startA, endA] overlaps [startB, endB]
 * iff startA <= endB && startB <= endA.
 */
export function blocksOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return startA <= endB && startB <= endA;
}

/**
 * Check if an inclusive maintenance block [blockStart, blockEnd] overlaps
 * a half-open reservation/query range [rangeStart, rangeEnd).
 * Converting inclusive block to half-open [blockStart, blockEnd + 1 day):
 * overlaps iff blockStart < rangeEnd && rangeStart <= blockEnd.
 */
export function blockOverlapsStay(
  blockStart: string,
  blockEnd: string,
  stayCheckIn: string,
  stayCheckOut: string,
): boolean {
  return blockStart < stayCheckOut && stayCheckIn <= blockEnd;
}

/**
 * Check if an inclusive block [blockStart, blockEnd] covers a single target date.
 */
export function isDateWithinInclusiveRange(target: string, start: string, end: string): boolean {
  return target >= start && target <= end;
}

export type RoomAvailabilityState =
  | "available"
  | "reserved"
  | "occupied"
  | "blocked"
  | "cleaning"
  | "maintenance";

export type RoomForAvailability = {
  id: string;
  status: RoomStatus;
  isActive: boolean;
};

export type AllocationWindow = {
  roomId: string;
  checkInDate: string;
  checkOutDate: string;
  status: AllocationStatus;
};

export type BlockWindow = {
  roomId: string;
  startDate: string;
  endDate: string;
  status: RoomBlockStatus;
};

/**
 * Compute effective availability state for a physical room over [startDate, endDate).
 */
export function computeRoomAvailabilityState(
  room: RoomForAvailability,
  startDate: string,
  endDate: string,
  allocations: readonly AllocationWindow[],
  blocks: readonly BlockWindow[],
  referenceToday: string = todayIsoDate(),
): RoomAvailabilityState {
  if (!room.isActive) return "maintenance";

  // Active maintenance/operational block overlapping requested window takes precedence for unavailability
  const hasBlockingWindow = blocks.some(
    (b) =>
      b.roomId === room.id &&
      b.status === "active" &&
      blockOverlapsStay(b.startDate, b.endDate, startDate, endDate),
  );
  if (hasBlockingWindow) return "blocked";

  // Active reservations overlapping requested window
  const overlappingAllocations = allocations.filter(
    (a) =>
      a.roomId === room.id &&
      (a.status === "confirmed" || a.status === "checked_in") &&
      staysOverlap(a.checkInDate, a.checkOutDate, startDate, endDate),
  );

  if (overlappingAllocations.some((a) => a.status === "checked_in")) {
    return "occupied";
  }
  if (overlappingAllocations.length > 0) {
    return "reserved";
  }

  // If the query includes today, reflect current operational floor status
  const queryIncludesToday = startDate <= referenceToday && referenceToday < endDate;
  if (queryIncludesToday) {
    if (room.status === "maintenance") return "maintenance";
    if (room.status === "cleaning") return "cleaning";
    if (room.status === "occupied") return "occupied";
    if (room.status === "reserved") return "reserved";
  } else if (room.status === "maintenance") {
    return "maintenance";
  }

  return "available";
}

/**
 * Evaluate whether an OTA reported count conflicts with central inventory.
 * Central inventory is ALWAYS the source of truth and is never overwritten by unverified OTA responses.
 */
export function detectOtaInventoryConflict(
  centralAvailableCount: number,
  otaReportedCount: number | null | undefined,
): { hasConflict: boolean; details: string | null } {
  if (otaReportedCount === null || otaReportedCount === undefined) {
    return { hasConflict: false, details: null };
  }
  if (otaReportedCount !== centralAvailableCount) {
    const delta = otaReportedCount - centralAvailableCount;
    const direction =
      delta > 0
        ? `OTA over-reported by ${delta} room(s) (overbooking risk)`
        : `OTA under-reported by ${Math.abs(delta)} room(s)`;
    return {
      hasConflict: true,
      details: `Central available count is ${centralAvailableCount}, but OTA reported ${otaReportedCount}. ${direction}. Central inventory preserved.`,
    };
  }
  return { hasConflict: false, details: null };
}

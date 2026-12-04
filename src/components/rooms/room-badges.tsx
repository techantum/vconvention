"use client";

import type { RoomAvailabilityState, RoomStatus } from "@/lib/rooms/rules";

const STATUS_BADGE_CLASSES: Record<RoomStatus | RoomAvailabilityState, string> = {
  available: "bg-success-container text-on-success-container border border-success/20",
  reserved: "bg-primary-container text-on-primary-container border border-primary/20",
  occupied: "bg-blue-50 text-blue-800 border border-blue-200",
  cleaning: "bg-amber-50 text-amber-800 border border-amber-200",
  maintenance: "bg-error-container text-on-error-container border border-error/20",
  blocked: "bg-rose-50 text-rose-800 border border-rose-200",
};

const STATUS_DISPLAY_LABELS: Record<RoomStatus | RoomAvailabilityState, string> = {
  available: "Available",
  reserved: "Reserved",
  occupied: "Occupied",
  cleaning: "Cleaning",
  maintenance: "Maintenance",
  blocked: "Blocked",
};

export function RoomStatusBadge({ status }: { status: RoomStatus | RoomAvailabilityState }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_BADGE_CLASSES[status]}`}
    >
      {STATUS_DISPLAY_LABELS[status]}
    </span>
  );
}

export function OtaSyncStatusBadge({
  status,
}: {
  status: "success" | "failed" | "conflict" | "pending";
}) {
  const styles = {
    success: "bg-success-container text-on-success-container border border-success/20",
    failed: "bg-error-container text-on-error-container border border-error/20",
    conflict: "bg-amber-50 text-amber-800 border border-amber-200",
    pending: "bg-surface-muted text-on-surface-muted border border-border",
  };
  const labels = {
    success: "Synced",
    failed: "Failed",
    conflict: "Conflict",
    pending: "Pending",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function extractApiError(body: unknown, fallback: string): string {
  if (!body || typeof body !== "object" || !("error" in body)) return fallback;
  const err = (
    body as {
      error?: { message?: string; details?: Array<{ path?: string; message?: string }> };
    }
  ).error;
  if (!err) return fallback;
  if (Array.isArray(err.details) && err.details.length > 0) {
    return err.details.map((d) => (d.path ? `${d.path}: ${d.message}` : d.message)).join(" • ");
  }
  return err.message ?? fallback;
}

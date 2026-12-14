import { blockOverlapsStay, staysOverlap } from "@/lib/rooms/rules";

export type RoomOccupiedWindow = {
  kind: "booking" | "block";
  roomId: string;
  bookingCode: string;
  guestName: string;
  checkInDate: string;
  checkOutDate: string;
};

export function findRoomAvailabilityConflict(params: {
  roomId: string;
  checkInDate: string;
  checkOutDate: string;
  windows: readonly RoomOccupiedWindow[];
}): RoomOccupiedWindow | null {
  const { roomId, checkInDate, checkOutDate, windows } = params;
  if (!roomId || !checkInDate || !checkOutDate || checkOutDate <= checkInDate) {
    return null;
  }

  for (const win of windows) {
    if (win.roomId !== roomId) continue;
    const overlaps =
      win.kind === "block"
        ? blockOverlapsStay(win.checkInDate, win.checkOutDate, checkInDate, checkOutDate)
        : staysOverlap(win.checkInDate, win.checkOutDate, checkInDate, checkOutDate);
    if (overlaps) {
      return win;
    }
  }
  return null;
}

export function isRoomAvailableForRange(params: {
  roomId: string;
  checkInDate: string;
  checkOutDate: string;
  windows: readonly RoomOccupiedWindow[];
}): boolean {
  return findRoomAvailabilityConflict(params) === null;
}

export function formatRoomConflictWarning(
  conflict: RoomOccupiedWindow,
  roomNumber?: string,
): string {
  const roomLabel = roomNumber ? `Room ${roomNumber}` : "Selected room";
  if (conflict.kind === "block") {
    return `${roomLabel} is blocked (${conflict.guestName}) from ${conflict.checkInDate} to ${conflict.checkOutDate}. Please choose available dates or select another room.`;
  }
  const refLabel = conflict.bookingCode ? ` (${conflict.bookingCode})` : "";
  const guestLabel = conflict.guestName ? ` for ${conflict.guestName}` : "";
  return `${roomLabel} already has another booking${refLabel}${guestLabel} from ${conflict.checkInDate} to ${conflict.checkOutDate}. Please choose available dates or select another room.`;
}

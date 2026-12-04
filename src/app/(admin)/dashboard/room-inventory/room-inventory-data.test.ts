import { describe, expect, it } from "vitest";
import {
  INITIAL_ROOM_INVENTORY,
  canChangeRoomCategory,
  computeRoomSummary,
  filterRooms,
  getActiveBlocks,
  isValidStatusTransition,
  validateRoomBlockForm,
  validateRoomForm,
} from "./room-inventory-data";

describe("room-inventory-data", () => {
  it("provides 10 realistic V Convention dummy rooms with expected category counts", () => {
    expect(INITIAL_ROOM_INVENTORY).toHaveLength(10);

    const byCategory = INITIAL_ROOM_INVENTORY.reduce<Record<string, number>>((acc, room) => {
      acc[room.category] = (acc[room.category] ?? 0) + 1;
      return acc;
    }, {});

    expect(byCategory.Standard).toBe(3);
    expect(byCategory.Deluxe).toBe(3);
    expect(byCategory.Vididhillu).toBe(2);
    expect(byCategory.Suite).toBe(2);

    const uniqueNumbers = new Set(INITIAL_ROOM_INVENTORY.map((r) => r.roomNumber));
    expect(uniqueNumbers.size).toBe(10);
  });

  it("computes KPI summary counts accurately", () => {
    const summary = computeRoomSummary(INITIAL_ROOM_INVENTORY);
    expect(summary.total).toBe(10);
    expect(
      summary.available +
        summary.reserved +
        summary.occupied +
        summary.cleaning +
        summary.maintenance,
    ).toBe(10);
  });

  it("validates Add Room form and rejects duplicate room numbers", () => {
    const missingErrors = validateRoomForm(
      {
        roomNumber: "   ",
        category: "",
        floor: "",
        location: "",
        description: "",
        status: "Available",
      },
      INITIAL_ROOM_INVENTORY,
    );
    expect(missingErrors.roomNumber).toBeDefined();
    expect(missingErrors.category).toBeDefined();
    expect(missingErrors.floor).toBeDefined();

    const duplicateErrors = validateRoomForm(
      {
        roomNumber: "101",
        category: "Standard",
        floor: "1st Floor",
        location: "East Wing",
        description: "Test",
        status: "Available",
      },
      INITIAL_ROOM_INVENTORY,
    );
    expect(duplicateErrors.roomNumber).toContain("already exists");

    const validErrors = validateRoomForm(
      {
        roomNumber: "501",
        category: "Suite",
        floor: "5th Floor",
        location: "Penthouse Wing",
        description: "New penthouse suite",
        status: "Available",
      },
      INITIAL_ROOM_INVENTORY,
    );
    expect(Object.keys(validErrors)).toHaveLength(0);
  });

  it("enforces valid status transitions and category lock on Occupied/Reserved rooms", () => {
    expect(isValidStatusTransition("Available", "Reserved")).toBe(true);
    expect(isValidStatusTransition("Occupied", "Cleaning")).toBe(true);
    expect(isValidStatusTransition("Occupied", "Available")).toBe(false);
    expect(isValidStatusTransition("Maintenance", "Occupied")).toBe(false);

    const occupiedRoom = INITIAL_ROOM_INVENTORY.find((r) => r.status === "Occupied");
    const availableRoom = INITIAL_ROOM_INVENTORY.find((r) => r.status === "Available");
    expect(occupiedRoom).toBeDefined();
    expect(availableRoom).toBeDefined();
    expect(canChangeRoomCategory(occupiedRoom!)).toBe(false);
    expect(canChangeRoomCategory(availableRoom!)).toBe(true);

    const invalidEdit = validateRoomForm(
      {
        roomNumber: occupiedRoom!.roomNumber,
        category: occupiedRoom!.category === "Suite" ? "Deluxe" : "Suite",
        floor: occupiedRoom!.floor,
        location: occupiedRoom!.location,
        description: occupiedRoom!.description,
        status: "Available",
      },
      INITIAL_ROOM_INVENTORY,
      occupiedRoom!.id,
    );
    expect(invalidEdit.category).toBeDefined();
    expect(invalidEdit.status).toBeDefined();
  });

  it("supports search and category/floor/status filtering", () => {
    const byNumber = filterRooms(INITIAL_ROOM_INVENTORY, {
      search: "401",
      category: "all",
      floor: "all",
      status: "all",
    });
    expect(byNumber).toHaveLength(1);
    expect(byNumber[0]?.roomNumber).toBe("401");

    const suites = filterRooms(INITIAL_ROOM_INVENTORY, {
      search: "",
      category: "Suite",
      floor: "4th Floor",
      status: "all",
    });
    expect(suites).toHaveLength(2);

    const maintenanceRooms = filterRooms(INITIAL_ROOM_INVENTORY, {
      search: "",
      category: "all",
      floor: "all",
      status: "Maintenance",
    });
    expect(maintenanceRooms.length).toBeGreaterThan(0);
    expect(maintenanceRooms.every((r) => r.status === "Maintenance")).toBe(true);
    expect(getActiveBlocks(maintenanceRooms[0]!).length).toBeGreaterThan(0);
  });

  it("validates room blocking form dates", () => {
    const badDates = validateRoomBlockForm({
      reason: "Maintenance",
      startDate: "2026-12-10",
      endDate: "2026-12-08",
      remarks: "Invalid range",
    });
    expect(badDates.endDate).toBeDefined();

    const goodBlock = validateRoomBlockForm({
      reason: "VIP Hold",
      startDate: "2026-12-10",
      endDate: "2026-12-12",
      remarks: "Keynote speaker",
    });
    expect(Object.keys(goodBlock)).toHaveLength(0);
  });
});

import { describe, expect, it } from "vitest";
import { employeePayloadSchema } from "./employees";

const VALID_HOTEL_ID = "11111111-1111-4111-8111-111111111111";

describe("employeePayloadSchema", () => {
  it("accepts required fields including phone with omitted optional email", () => {
    const parsed = employeePayloadSchema.parse({
      hotelId: VALID_HOTEL_ID,
      name: "  Ramesh Kumar  ",
      role: "housekeeping_staff",
      floor: "2nd Floor",
      shift: "morning",
      phone: "9876543210",
    });

    expect(parsed).toEqual({
      hotelId: VALID_HOTEL_ID,
      name: "Ramesh Kumar",
      role: "housekeeping_staff",
      floor: "2nd Floor",
      rooms: null,
      shift: "morning",
      phone: "9876543210",
      email: null,
      status: "active",
    });
  });

  it("normalizes empty string for optional email to null and rejects empty phone", () => {
    const parsed = employeePayloadSchema.parse({
      hotelId: VALID_HOTEL_ID,
      name: "Priya Sharma",
      role: "front_desk_executive",
      floor: "Ground Floor",
      shift: "evening",
      phone: "9876543210",
      email: "",
    });

    expect(parsed.phone).toBe("9876543210");
    expect(parsed.email).toBeNull();

    const emptyPhone = employeePayloadSchema.safeParse({
      hotelId: VALID_HOTEL_ID,
      name: "Priya Sharma",
      role: "front_desk_executive",
      floor: "Ground Floor",
      shift: "evening",
      phone: "   ",
    });
    expect(emptyPhone.success).toBe(false);

    const omittedPhone = employeePayloadSchema.safeParse({
      hotelId: VALID_HOTEL_ID,
      name: "Priya Sharma",
      role: "front_desk_executive",
      floor: "Ground Floor",
      shift: "evening",
    });
    expect(omittedPhone.success).toBe(false);
  });

  it("accepts valid phone and email and lowercases email", () => {
    const parsed = employeePayloadSchema.parse({
      hotelId: VALID_HOTEL_ID,
      name: "Anil Verma",
      role: "floor_supervisor",
      floor: "1st Floor",
      rooms: "101, 102",
      shift: "night",
      phone: "+91 9876543210",
      email: "Anil.Verma@Example.com",
      status: "inactive",
    });

    expect(parsed.rooms).toBe("101, 102");
    expect(parsed.phone).toBe("+91 9876543210");
    expect(parsed.email).toBe("anil.verma@example.com");
    expect(parsed.status).toBe("inactive");
  });

  it("rejects missing required fields and invalid formats", () => {
    const missing = employeePayloadSchema.safeParse({
      hotelId: VALID_HOTEL_ID,
      name: "",
      role: "",
      floor: "",
      shift: "",
      phone: "",
    });
    expect(missing.success).toBe(false);

    const badEmail = employeePayloadSchema.safeParse({
      hotelId: VALID_HOTEL_ID,
      name: "Test User",
      role: "security_guard",
      floor: "1st Floor",
      shift: "morning",
      phone: "9876543210",
      email: "not-an-email",
    });
    expect(badEmail.success).toBe(false);

    const badPhone = employeePayloadSchema.safeParse({
      hotelId: VALID_HOTEL_ID,
      name: "Test User",
      role: "security_guard",
      floor: "1st Floor",
      shift: "morning",
      phone: "1234567890",
    });
    expect(badPhone.success).toBe(false);
  });
});

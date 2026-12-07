import { describe, expect, it } from "vitest";
import { serviceAssignmentPayloadSchema } from "@/lib/validations/service-assignments";

const validPayload = {
  hotelId: "a0b1c2d3-e4f5-4678-9012-abcdefabcdef",
  managerName: "  Ramesh Nair ",
  role: "  Housekeeping Lead ",
  floor: "4th Floor • Executive Suites (18 Rooms)",
  shift: "morning",
  escalationContact: null,
  onDuty: true,
};

describe("serviceAssignmentPayloadSchema", () => {
  it("trims text fields and accepts a valid assignment", () => {
    expect(serviceAssignmentPayloadSchema.parse(validPayload)).toMatchObject({
      managerName: "Ramesh Nair",
      role: "Housekeeping Lead",
    });
  });

  it("rejects invalid hotels, empty names, and unsupported shifts", () => {
    expect(
      serviceAssignmentPayloadSchema.safeParse({
        ...validPayload,
        hotelId: "not-a-uuid",
      }).success,
    ).toBe(false);
    expect(
      serviceAssignmentPayloadSchema.safeParse({
        ...validPayload,
        managerName: " ",
      }).success,
    ).toBe(false);
    expect(
      serviceAssignmentPayloadSchema.safeParse({
        ...validPayload,
        shift: "swing",
      }).success,
    ).toBe(false);
  });
});

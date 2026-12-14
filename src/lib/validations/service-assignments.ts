import { z } from "zod";
import { isValidPhoneString, parsePhoneString } from "@/lib/utils/phone";

export const serviceAssignmentIdSchema = z.uuid("Invalid service assignment ID.");

export const serviceAssignmentQuerySchema = z.object({
  hotelId: z.uuid().optional(),
});

export const serviceAssignmentPayloadSchema = z
  .object({
    hotelId: z.uuid("Please select a valid organisation."),
    managerName: z
      .string()
      .trim()
      .min(1, "Service manager name is required.")
      .max(120, "Service manager name must be 120 characters or fewer."),
    role: z
      .string()
      .trim()
      .min(1, "Role is required.")
      .max(120, "Role must be 120 characters or fewer."),
    floor: z.string().trim().min(1, "Assigned floor is required.").max(300),
    shift: z.enum(["morning", "evening", "night"]),
    escalationContact: z
      .string()
      .trim()
      .max(40)
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null))
      .refine((val) => val === null || isValidPhoneString(val), {
        message: "Enter a valid mobile number",
      })
      .transform((val) => (val ? (parsePhoneString(val)?.normalized ?? val) : null)),
    onDuty: z.boolean(),
  })
  .strict();

export const serviceAssignmentDutySchema = z.object({
  onDuty: z.boolean(),
});

export type ServiceAssignmentQueryInput = z.infer<typeof serviceAssignmentQuerySchema>;
export type ServiceAssignmentPayloadInput = z.infer<typeof serviceAssignmentPayloadSchema>;

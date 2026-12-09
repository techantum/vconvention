import { z } from "zod";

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
      .refine((val) => val === null || /^(?:\+91[\s-]?)?[6-9]\d{9}$/.test(val), {
        message: "Enter a valid 10-digit Indian mobile number starting with 6-9.",
      }),
    onDuty: z.boolean(),
  })
  .strict();

export const serviceAssignmentDutySchema = z.object({
  onDuty: z.boolean(),
});

export type ServiceAssignmentQueryInput = z.infer<typeof serviceAssignmentQuerySchema>;
export type ServiceAssignmentPayloadInput = z.infer<typeof serviceAssignmentPayloadSchema>;

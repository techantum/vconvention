import { z } from "zod";
import { parseIsoDate } from "@/lib/rooms/rules";

export const STAY_EXTENSION_STATUSES = ["pending", "confirmed", "rejected"] as const;
export type StayExtensionStatus = (typeof STAY_EXTENSION_STATUSES)[number];

const isoDateString = z
  .string()
  .trim()
  .refine((val) => parseIsoDate(val) !== null, {
    message: "Please select a valid date (YYYY-MM-DD).",
  });

const timeString = z
  .string()
  .trim()
  .min(1, "Requested checkout time is required.")
  .max(20, "Invalid time format.");

export const listStayExtensionsQuerySchema = z.object({
  hotelId: z.string().trim().optional().default("all"),
  categoryId: z.string().trim().optional().default("all"),
  status: z.string().trim().optional().default("all"),
  activeOnly: z.boolean().optional().default(false),
  fromDate: z.string().trim().optional().default(""),
  toDate: z.string().trim().optional().default(""),
  q: z.string().trim().max(120).optional().default(""),
});

export type ListStayExtensionsQuery = Omit<
  z.infer<typeof listStayExtensionsQuerySchema>,
  "activeOnly"
> & {
  activeOnly?: boolean;
};

export const createStayExtensionSchema = z.object({
  hotelId: z.string().uuid("Please select a hotel / organization."),
  categoryId: z.string().uuid("Please select a room category."),
  bookingKind: z.enum(["walk_in", "allocation"]),
  bookingId: z.string().uuid("Please select a checked-in guest booking."),
  assignedRoomId: z.string().uuid("Please select an available room."),
  requestedCheckoutDate: isoDateString,
  requestedCheckoutTime: timeString,
  remarks: z.string().trim().max(400, "Remarks must be 400 characters or fewer.").optional(),
  immediateAction: z.enum(["pending", "approve"]).optional().default("pending"),
});

export type CreateStayExtensionInput = z.infer<typeof createStayExtensionSchema>;

export const updateStayExtensionSchema = z.object({
  action: z.enum(["update", "approve", "reject"]),
  assignedRoomId: z.string().uuid("Please select an available room.").optional(),
  requestedCheckoutDate: isoDateString.optional(),
  requestedCheckoutTime: timeString.optional(),
  remarks: z.string().trim().max(400, "Remarks must be 400 characters or fewer.").optional(),
  rejectionReason: z
    .string()
    .trim()
    .max(400, "Rejection reason must be 400 characters or fewer.")
    .optional(),
});

export type UpdateStayExtensionInput = z.infer<typeof updateStayExtensionSchema>;

export const extensionIdParamSchema = z.string().uuid("Invalid stay extension ID.");

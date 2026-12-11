import { z } from "zod";
import {
  ALLOCATION_SOURCES,
  ROOM_BLOCK_REASONS,
  ROOM_STATUSES,
  parseIsoDate,
} from "@/lib/rooms/rules";

const isoDateString = z
  .string()
  .trim()
  .refine((val) => parseIsoDate(val) !== null, {
    message: "Must be a valid YYYY-MM-DD date.",
  });

const uuidSchema = z.string().uuid("Must be a valid UUID.");

export const createRoomSchema = z.object({
  hotelId: uuidSchema,
  categoryId: uuidSchema,
  roomNumber: z
    .string()
    .trim()
    .min(1, "Room number is required.")
    .max(32, "Room number must be 32 characters or fewer.")
    .regex(/^[A-Za-z0-9-]+$/, "Room number may only contain letters, numbers, and hyphens."),
  floor: z
    .string()
    .trim()
    .min(1, "Floor is required.")
    .max(40, "Floor must be 40 characters or fewer."),
  location: z
    .string()
    .trim()
    .max(120, "Location must be 120 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  description: z
    .string()
    .trim()
    .max(500, "Description must be 500 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  status: z.enum(ROOM_STATUSES).default("available"),
  housekeepingStatus: z.string().trim().max(60).optional().nullable(),
  amenitiesSummary: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
});

export const updateRoomSchema = z.object({
  categoryId: uuidSchema.optional(),
  roomNumber: z
    .string()
    .trim()
    .min(1, "Room number is required.")
    .max(32, "Room number must be 32 characters or fewer.")
    .regex(/^[A-Za-z0-9-]+$/, "Room number may only contain letters, numbers, and hyphens.")
    .optional(),
  floor: z
    .string()
    .trim()
    .min(1, "Floor is required.")
    .max(40, "Floor must be 40 characters or fewer.")
    .optional(),
  location: z
    .string()
    .trim()
    .max(120, "Location must be 120 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
  description: z
    .string()
    .trim()
    .max(500, "Description must be 500 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
  isActive: z.boolean().optional(),
  housekeepingStatus: z.string().trim().max(60).optional().nullable(),
  amenitiesSummary: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
});

export const changeRoomStatusSchema = z.object({
  status: z.enum(ROOM_STATUSES),
  housekeepingStatus: z.string().trim().max(60).optional().nullable(),
  reason: z
    .string()
    .trim()
    .max(300, "Reason must be 300 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const createRoomBlockSchema = z
  .object({
    hotelId: uuidSchema,
    roomId: uuidSchema,
    reason: z.enum(ROOM_BLOCK_REASONS),
    startDate: isoDateString,
    endDate: isoDateString,
    remarks: z
      .string()
      .trim()
      .max(400, "Remarks must be 400 characters or fewer.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "End date must be on or after start date.",
    path: ["endDate"],
  });

export const releaseRoomBlockSchema = z.object({
  releaseRemarks: z
    .string()
    .trim()
    .max(400, "Release remarks must be 400 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const createRoomAllocationSchema = z
  .object({
    hotelId: uuidSchema,
    roomId: uuidSchema,
    reservationCode: z
      .string()
      .trim()
      .min(3, "Reservation code must be at least 3 characters.")
      .max(40, "Reservation code must be 40 characters or fewer."),
    guestName: z
      .string()
      .trim()
      .min(2, "Guest name is required.")
      .max(120, "Guest name must be 120 characters or fewer."),
    source: z.enum(ALLOCATION_SOURCES).default("walk_in"),
    channelName: z
      .string()
      .trim()
      .max(80)
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    checkInDate: isoDateString,
    checkOutDate: isoDateString,
    status: z.enum(["confirmed", "checked_in"]).default("confirmed"),
    notes: z
      .string()
      .trim()
      .max(400)
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .refine((data) => data.checkOutDate > data.checkInDate, {
    message: "Check-out date must be after check-in date.",
    path: ["checkOutDate"],
  });

export const roomListQuerySchema = z.object({
  hotelId: uuidSchema.optional(),
  categoryId: uuidSchema.optional(),
  floor: z.string().trim().max(40).optional(),
  status: z.enum(ROOM_STATUSES).optional(),
  q: z.string().trim().max(64).optional(),
});

export const roomAvailabilityQuerySchema = z
  .object({
    hotelId: uuidSchema.optional(),
    startDate: isoDateString,
    endDate: isoDateString,
    categoryId: uuidSchema.optional(),
    floor: z.string().trim().max(40).optional(),
    state: z
      .enum(["available", "reserved", "occupied", "blocked", "cleaning", "maintenance"])
      .optional(),
  })
  .refine((data) => data.endDate > data.startDate, {
    message: "End date must be after start date.",
    path: ["endDate"],
  });

export const otaResyncSchema = z.object({
  hotelId: uuidSchema,
  channelName: z.string().trim().min(1).max(80).default("All Connected OTAs"),
  categoryId: uuidSchema.optional().nullable(),
  otaReportedCount: z.number().int().min(0).max(10000).optional().nullable(),
  simulateFailure: z.boolean().optional(),
  resolveConflictId: uuidSchema.optional(),
});

export const updateOtaConflictStatusSchema = z.object({
  conflictStatus: z.enum(["resolved", "ignored"]),
  remarks: z
    .string()
    .trim()
    .max(400, "Remarks must be 400 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

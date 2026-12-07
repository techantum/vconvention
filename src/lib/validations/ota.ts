import { z } from "zod";

const uuidSchema = z.uuid();

export const createChannelConnectionSchema = z.object({
  hotelId: uuidSchema,
  provider: z.string().trim().min(1).max(40).default("channex"),
  channelCode: z.string().trim().min(2).max(16).toUpperCase(),
  channelName: z.string().trim().min(2).max(80),
  externalPropertyId: z.string().trim().min(2).max(120),
  channexPropertyId: z.string().trim().max(120).optional().nullable(),
  channexChannelId: z.string().trim().max(120).optional().nullable(),
  apiKey: z.string().trim().max(256).optional().nullable(),
  commissionPercent: z.coerce.number().min(0).max(100).default(15),
  isSyncEnabled: z.boolean().default(true),
});

export const updateChannelConnectionSchema = z.object({
  channelName: z.string().trim().min(2).max(80).optional(),
  externalPropertyId: z.string().trim().min(2).max(120).optional(),
  channexPropertyId: z.string().trim().max(120).optional().nullable(),
  channexChannelId: z.string().trim().max(120).optional().nullable(),
  apiKey: z.string().trim().max(256).optional().nullable(),
  commissionPercent: z.coerce.number().min(0).max(100).optional(),
  isSyncEnabled: z.boolean().optional(),
  status: z.enum(["connected", "sync_warning", "disconnected", "disabled"]).optional(),
  statusMessage: z.string().trim().max(240).optional().nullable(),
});

export const createRoomRateMappingSchema = z.object({
  hotelId: uuidSchema,
  channelConnectionId: uuidSchema,
  roomCategoryId: uuidSchema,
  ratePlanId: uuidSchema.optional().nullable(),
  externalRoomTypeId: z.string().trim().min(1).max(120),
  externalRoomTypeName: z.string().trim().min(1).max(160),
  externalRatePlanId: z.string().trim().min(1).max(120),
  externalRatePlanName: z.string().trim().min(1).max(160),
  markupPercent: z.coerce.number().min(-50).max(200).default(0),
  status: z.enum(["mapped", "review_rate", "unmapped", "disabled"]).default("mapped"),
  isActive: z.boolean().default(true),
});

export const updateRoomRateMappingSchema = z.object({
  ratePlanId: uuidSchema.optional().nullable(),
  externalRoomTypeId: z.string().trim().min(1).max(120).optional(),
  externalRoomTypeName: z.string().trim().min(1).max(160).optional(),
  externalRatePlanId: z.string().trim().min(1).max(120).optional(),
  externalRatePlanName: z.string().trim().min(1).max(160).optional(),
  markupPercent: z.coerce.number().min(-50).max(200).optional(),
  status: z.enum(["mapped", "review_rate", "unmapped", "disabled"]).optional(),
  isActive: z.boolean().optional(),
});

export const syncChannelRequestSchema = z.object({
  daysAhead: z.coerce.number().int().min(1).max(365).default(30),
  includeRates: z.boolean().default(true),
});

export const syncAllChannelsRequestSchema = z.object({
  hotelId: uuidSchema,
  daysAhead: z.coerce.number().int().min(1).max(365).default(30),
  includeRates: z.boolean().default(true),
});

export const channexWebhookPayloadSchema = z.object({
  event: z.string().min(1),
  property_id: z.string().min(1).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
  revision_id: z.string().optional(),
  booking_id: z.string().optional(),
});

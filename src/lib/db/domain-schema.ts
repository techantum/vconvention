import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "@/lib/db/auth-schema";

export const hotelStatus = pgEnum("hotel_status", ["active", "inactive"]);
export const roleKind = pgEnum("role_kind", ["system", "custom"]);
export const permissionAction = pgEnum("permission_action", [
  "view",
  "create",
  "update",
  "delete",
  "approve",
  "export",
]);

export const hotels = pgTable(
  "hotels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    code: text("code").notNull().unique(),
    email: text("email").notNull(),
    phone: text("phone"),
    address: text("address"),
    logoUrl: text("logo_url"),
    totalFloors: integer("total_floors"),
    gstNumber: text("gst_number"),
    checkInTime: text("check_in_time"),
    checkOutTime: text("check_out_time"),
    status: hotelStatus("status").default("active").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("hotels_status_idx").on(table.status)],
);

export const roles = pgTable(
  "roles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    key: text("key").notNull().unique(),
    name: text("name").notNull(),
    description: text("description"),
    kind: roleKind("kind").notNull(),
    isGlobal: boolean("is_global").default(false).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("roles_kind_idx").on(table.kind)],
);

export const permissions = pgTable(
  "permissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    key: text("key").notNull().unique(),
    resource: text("resource").notNull(),
    action: permissionAction("action").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("permissions_resource_action_unique").on(table.resource, table.action)],
);

export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: uuid("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.roleId, table.permissionId] }),
    index("role_permissions_permission_idx").on(table.permissionId),
  ],
);

export const userHotelRoles = pgTable(
  "user_hotel_roles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    hotelId: uuid("hotel_id").references(() => hotels.id, { onDelete: "cascade" }),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("user_hotel_roles_user_idx").on(table.userId),
    index("user_hotel_roles_hotel_idx").on(table.hotelId),
    uniqueIndex("user_hotel_roles_scoped_unique")
      .on(table.userId, table.hotelId, table.roleId)
      .where(sql`${table.hotelId} is not null`),
    uniqueIndex("user_hotel_roles_global_unique")
      .on(table.userId, table.roleId)
      .where(sql`${table.hotelId} is null`),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    hotelId: uuid("hotel_id").references(() => hotels.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("audit_logs_user_idx").on(table.userId),
    index("audit_logs_hotel_idx").on(table.hotelId),
    index("audit_logs_entity_idx").on(table.entityType, table.entityId),
    index("audit_logs_created_at_idx").on(table.createdAt),
  ],
);

/** Singleton platform branding row (id is always fixed). */
export const brandingSettings = pgTable("branding_settings", {
  id: text("id").primaryKey().default("default"),
  companyName: text("company_name").notNull().default("VCONVENTION"),
  logoUrl: text("logo_url"),
  faviconUrl: text("favicon_url"),
  contactEmail: text("contact_email"),
  contactPhone: text("contact_phone"),
  contactAddress: text("contact_address"),
  websiteUrl: text("website_url"),
  facebookUrl: text("facebook_url"),
  instagramUrl: text("instagram_url"),
  twitterUrl: text("twitter_url"),
  linkedinUrl: text("linkedin_url"),
  youtubeUrl: text("youtube_url"),
  primaryButtonColor: text("primary_button_color").notNull().default("#4F46E5"),
  primaryButtonTextColor: text("primary_button_text_color").notNull().default("#FFFFFF"),
  secondaryButtonColor: text("secondary_button_color").notNull().default("#FFFFFF"),
  secondaryButtonTextColor: text("secondary_button_text_color").notNull().default("#0F172A"),
  activeStatusColor: text("active_status_color").notNull().default("#10B981"),
  hoverColor: text("hover_color").notNull().default("#4338CA"),
  fontFamily: text("font_family").notNull().default("Inter"),
  paragraphSize: text("paragraph_size").notNull().default("14px"),
  h1Size: text("h1_size").notNull().default("26px"),
  h2Size: text("h2_size").notNull().default("22px"),
  h3Size: text("h3_size").notNull().default("18px"),
  h4Size: text("h4_size").notNull().default("16px"),
  h5Size: text("h5_size").notNull().default("14px"),
  h6Size: text("h6_size").notNull().default("12px"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ============================================================================
// MODULE M02 / M03 / M08 / M13 – Room Categories, Inventory, Blocks,
// Allocations, Status History & OTA Synchronisation
// ============================================================================

export const roomStatus = pgEnum("room_status", [
  "available",
  "reserved",
  "occupied",
  "cleaning",
  "maintenance",
]);

export const roomBlockReason = pgEnum("room_block_reason", [
  "maintenance",
  "renovation",
  "vip_hold",
  "deep_cleaning",
  "operational_hold",
  "other",
]);

export const roomBlockStatus = pgEnum("room_block_status", ["active", "released", "expired"]);

export const allocationSource = pgEnum("allocation_source", [
  "walk_in",
  "direct",
  "ota",
  "corporate",
  "group",
]);

export const allocationStatus = pgEnum("allocation_status", [
  "confirmed",
  "checked_in",
  "checked_out",
  "cancelled",
]);

export const otaSyncStatus = pgEnum("ota_sync_status", [
  "success",
  "failed",
  "conflict",
  "pending",
]);

export const otaConflictStatus = pgEnum("ota_conflict_status", ["open", "resolved", "ignored"]);
export const serviceAssignmentShift = pgEnum("service_assignment_shift", [
  "morning",
  "evening",
  "night",
]);

/** M02 – Room Categories scoped to a Hotel Organisation. */
export const roomCategories = pgTable(
  "room_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    code: text("code").notNull(),
    roomAreaSqft: integer("room_area_sqft").notNull().default(300),
    beddingConfiguration: text("bedding_configuration").notNull().default("1 Queen Bed"),
    baseRate: numeric("base_rate", { precision: 12, scale: 2 }).notNull().default("0.00"),
    maxAdults: integer("max_adults").notNull().default(2),
    maxChildren: integer("max_children").notNull().default(1),
    totalRooms: integer("total_rooms").notNull().default(0),
    amenitiesCount: integer("amenities_count").notNull().default(0),
    status: hotelStatus("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("room_categories_hotel_code_unique").on(table.hotelId, table.code),
    uniqueIndex("room_categories_hotel_name_unique").on(table.hotelId, table.name),
    index("room_categories_hotel_idx").on(table.hotelId),
    check("room_categories_area_positive", sql`${table.roomAreaSqft} > 0`),
    check("room_categories_rate_positive", sql`${table.baseRate} > 0`),
    check("room_categories_adults_min", sql`${table.maxAdults} >= 1`),
    check("room_categories_children_non_negative", sql`${table.maxChildren} >= 0`),
  ],
);

export const roomRatePlans = pgTable(
  "room_rate_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "restrict" }),
    roomCategoryId: uuid("room_category_id")
      .notNull()
      .references(() => roomCategories.id, { onDelete: "restrict" }),
    planName: text("plan_name").notNull(),
    weekdayRate: numeric("weekday_rate", { precision: 12, scale: 2 }).notNull(),
    weekendRate: numeric("weekend_rate", { precision: 12, scale: 2 }).notNull(),
    corporateRate: numeric("corporate_rate", { precision: 12, scale: 2 }).default("0").notNull(),
    extraAdultCharge: numeric("extra_adult_charge", { precision: 12, scale: 2 })
      .default("0")
      .notNull(),
    defaultMealPlan: text("default_meal_plan").default("cp").notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveUntil: date("effective_until").notNull(),
    status: hotelStatus("status").default("active").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("room_rate_plans_hotel_category_status_idx").on(
      table.hotelId,
      table.roomCategoryId,
      table.status,
      table.effectiveFrom,
      table.effectiveUntil,
    ),
    check("room_rate_plans_weekday_positive", sql`${table.weekdayRate} > 0`),
    check("room_rate_plans_weekend_non_negative", sql`${table.weekendRate} >= 0`),
    check("room_rate_plans_corporate_non_negative", sql`${table.corporateRate} >= 0`),
    check("room_rate_plans_extra_non_negative", sql`${table.extraAdultCharge} >= 0`),
    check("room_rate_plans_meal_plan_valid", sql`char_length(trim(${table.defaultMealPlan})) > 0`),
    check("room_rate_plans_dates_valid", sql`${table.effectiveUntil} >= ${table.effectiveFrom}`),
  ],
);

/** M03 – Physical Room Inventory scoped to a Hotel Organisation and Category. */
export const rooms = pgTable(
  "rooms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => roomCategories.id, { onDelete: "restrict" }),
    roomNumber: text("room_number").notNull(),
    floor: text("floor").notNull(),
    location: text("location"),
    description: text("description"),
    status: roomStatus("status").notNull().default("available"),
    housekeepingStatus: text("housekeeping_status"),
    isActive: boolean("is_active").notNull().default(true),
    /** M05 integration hook: assigned Service Manager user ID. */
    serviceManagerId: text("service_manager_id").references(() => user.id, {
      onDelete: "set null",
    }),
    /** M04 integration hook: summary tags of assigned room amenities/assets. */
    amenitiesSummary: jsonb("amenities_summary")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("rooms_hotel_room_number_unique").on(table.hotelId, table.roomNumber),
    index("rooms_hotel_status_idx").on(table.hotelId, table.status),
    index("rooms_hotel_category_idx").on(table.hotelId, table.categoryId),
    index("rooms_hotel_floor_idx").on(table.hotelId, table.floor),
  ],
);

/** M03 – Immutable audit trail of room operational status transitions. */
export const roomStatusHistory = pgTable(
  "room_status_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    previousStatus: roomStatus("previous_status"),
    newStatus: roomStatus("new_status").notNull(),
    changedBy: text("changed_by").references(() => user.id, { onDelete: "set null" }),
    reason: text("reason"),
    source: text("source").notNull().default("manual"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("room_status_history_room_idx").on(table.roomId, table.createdAt),
    index("room_status_history_hotel_idx").on(table.hotelId, table.createdAt),
  ],
);

/** M03 – Maintenance & operational room blocks with history and release tracking. */
export const roomBlocks = pgTable(
  "room_blocks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    reason: roomBlockReason("reason").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    remarks: text("remarks"),
    status: roomBlockStatus("status").notNull().default("active"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    releasedBy: text("released_by").references(() => user.id, { onDelete: "set null" }),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    releaseRemarks: text("release_remarks"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("room_blocks_hotel_room_status_idx").on(table.hotelId, table.roomId, table.status),
    index("room_blocks_room_dates_idx").on(table.roomId, table.startDate, table.endDate),
  ],
);

/** M08 / M10 / M13 – Reservation room allocations used for live date-range availability. */
export const roomAllocations = pgTable(
  "room_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => roomCategories.id, { onDelete: "restrict" }),
    reservationCode: text("reservation_code").notNull(),
    guestName: text("guest_name").notNull(),
    source: allocationSource("source").notNull().default("direct"),
    channelName: text("channel_name"),
    checkInDate: date("check_in_date").notNull(),
    checkOutDate: date("check_out_date").notNull(),
    status: allocationStatus("status").notNull().default("confirmed"),
    actualCheckInAt: timestamp("actual_check_in_at", { withTimezone: true }),
    notes: text("notes"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("room_allocations_hotel_code_unique").on(table.hotelId, table.reservationCode),
    index("room_allocations_hotel_room_status_idx").on(table.hotelId, table.roomId, table.status),
    index("room_allocations_room_dates_idx").on(
      table.roomId,
      table.checkInDate,
      table.checkOutDate,
    ),
  ],
);

/** M13 – OTA availability synchronisation logs & inventory conflict records. */
export const otaSyncLogs = pgTable(
  "ota_sync_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    channelName: text("channel_name").notNull(),
    triggerEvent: text("trigger_event").notNull(),
    status: otaSyncStatus("status").notNull(),
    affectedCategoryId: uuid("affected_category_id").references(() => roomCategories.id, {
      onDelete: "set null",
    }),
    affectedRoomId: uuid("affected_room_id").references(() => rooms.id, {
      onDelete: "set null",
    }),
    centralAvailableCount: integer("central_available_count").notNull().default(0),
    otaReportedCount: integer("ota_reported_count"),
    conflictDetails: text("conflict_details"),
    conflictStatus: otaConflictStatus("conflict_status"),
    triggeredBy: text("triggered_by").references(() => user.id, { onDelete: "set null" }),
    resolvedBy: text("resolved_by").references(() => user.id, { onDelete: "set null" }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    payload: jsonb("payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("ota_sync_logs_hotel_created_idx").on(table.hotelId, table.createdAt),
    index("ota_sync_logs_hotel_status_idx").on(table.hotelId, table.status),
  ],
);

export const serviceAssignments = pgTable(
  "service_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    managerName: text("manager_name").notNull(),
    role: text("role").notNull(),
    floor: text("floor").notNull(),
    shift: serviceAssignmentShift("shift").notNull().default("morning"),
    escalationContact: text("escalation_contact"),
    onDuty: boolean("on_duty").notNull().default(true),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("service_assignments_hotel_duty_idx").on(table.hotelId, table.onDuty),
    index("service_assignments_hotel_created_idx").on(table.hotelId, table.createdAt),
  ],
);

/** M09 – Front-desk Walk-In Bookings linked to room allocations & guest contact/payment records. */
export const walkInBookings = pgTable(
  "walk_in_bookings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "restrict" }),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => roomCategories.id, { onDelete: "restrict" }),
    allocationId: uuid("allocation_id").references(() => roomAllocations.id, {
      onDelete: "set null",
    }),
    bookingCode: text("booking_code").notNull().unique(),
    bookingStatus: allocationStatus("booking_status").notNull().default("checked_in"),
    checkInDate: date("check_in_date").notNull(),
    checkOutDate: date("check_out_date").notNull(),
    adults: integer("adults").notNull(),
    children: integer("children").notNull().default(0),
    guestName: text("guest_name").notNull(),
    guestPhone: text("guest_phone").notNull(),
    guestEmail: text("guest_email").notNull(),
    idProofType: text("id_proof_type").notNull().default("aadhaar"),
    specialRequests: text("special_requests"),
    paymentMode: text("payment_mode").notNull().default("upi"),
    paymentCategory: text("payment_category").notNull().default("online"),
    gstApplicable: boolean("gst_applicable").notNull().default(true),
    taxExemptionReason: text("tax_exemption_reason"),
    advanceAmount: numeric("advance_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    nightlyRate: numeric("nightly_rate", { precision: 12, scale: 2 }).notNull(),
    roomTariff: numeric("room_tariff", { precision: 12, scale: 2 }).notNull(),
    gstAmount: numeric("gst_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    totalPayable: numeric("total_payable", { precision: 12, scale: 2 }).notNull(),
    actualCheckInAt: timestamp("actual_check_in_at", { withTimezone: true }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("walk_in_bookings_hotel_created_idx").on(table.hotelId, table.createdAt),
    index("walk_in_bookings_room_dates_idx").on(
      table.roomId,
      table.checkInDate,
      table.checkOutDate,
    ),
    check("walk_in_bookings_dates_valid", sql`${table.checkOutDate} > ${table.checkInDate}`),
    check("walk_in_bookings_adults_positive", sql`${table.adults} >= 1`),
    check("walk_in_bookings_children_non_negative", sql`${table.children} >= 0`),
    check("walk_in_bookings_payment_mode_valid", sql`${table.paymentMode} IN ('upi', 'edc', 'cash', 'later')`),
    check("walk_in_bookings_payment_category_valid", sql`${table.paymentCategory} IN ('online', 'offline')`),
    check("walk_in_bookings_advance_non_negative", sql`${table.advanceAmount} >= 0`),
    check("walk_in_bookings_nightly_positive", sql`${table.nightlyRate} > 0`),
    check("walk_in_bookings_tariff_non_negative", sql`${table.roomTariff} >= 0`),
    check("walk_in_bookings_gst_non_negative", sql`${table.gstAmount} >= 0`),
    check("walk_in_bookings_total_non_negative", sql`${table.totalPayable} >= 0`),
  ],
);

export const dropdownGroups = pgTable(
  "dropdown_groups",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    key: text("key").notNull().unique(),
    name: text("name").notNull(),
    description: text("description"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("dropdown_groups_active_idx").on(table.isActive)],
);

export const dropdownOptions = pgTable(
  "dropdown_options",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => dropdownGroups.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    value: text("value").notNull(),
    itemType: text("item_type"),
    sortOrder: integer("sort_order").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("dropdown_options_group_value_unique").on(table.groupId, table.value),
    index("dropdown_options_group_sort_idx").on(table.groupId, table.sortOrder),
  ],
);

export const roomAssetsAmenities = pgTable(
  "room_assets_amenities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id").references(() => hotels.id, { onDelete: "cascade" }),
    itemTypeId: uuid("item_type_id").references(() => dropdownOptions.id, { onDelete: "set null" }),
    itemTypeLabel: text("item_type_label").notNull(),
    kind: text("kind").notNull().default("Amenity"),
    name: text("name").notNull(),
    description: text("description"),
    skuPrefix: text("sku_prefix"),
    expectedQuantity: integer("expected_quantity").notNull().default(1),
    replacementCost: integer("replacement_cost"),
    roomCategories: jsonb("room_categories").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    isMandatory: boolean("is_mandatory").default(true).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("room_assets_amenities_kind_active_idx").on(table.kind, table.isActive),
    index("room_assets_amenities_hotel_idx").on(table.hotelId),
  ],
);

export const roomInspectionsVerifications = pgTable(
  "room_inspections_verifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    roomNumber: text("room_number").notNull(),
    categoryId: uuid("category_id").references(() => roomCategories.id, {
      onDelete: "set null",
    }),
    categoryName: text("category_name"),
    inspectionType: text("inspection_type").notNull(),
    guestName: text("guest_name"),
    reservationRef: text("reservation_ref"),
    inspectedBy: text("inspected_by"),
    inspectedByName: text("inspected_by_name"),
    overallStatus: text("overall_status").notNull().default("Pending"),
    exceptionApproved: boolean("exception_approved").default(false).notNull(),
    exceptionReason: text("exception_reason"),
    exceptionApprovedBy: text("exception_approved_by"),
    remarks: text("remarks"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("room_inspections_hotel_status_idx").on(table.hotelId, table.overallStatus),
    index("room_inspections_room_idx").on(table.roomId),
  ],
);

export const roomInspectionVerificationItems = pgTable(
  "room_inspection_verification_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    verificationId: uuid("verification_id")
      .notNull()
      .references(() => roomInspectionsVerifications.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => roomAssetsAmenities.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    itemName: text("item_name").notNull(),
    expectedQuantity: integer("expected_quantity").notNull().default(1),
    observedQuantity: integer("observed_quantity").notNull().default(1),
    isMandatory: boolean("is_mandatory").notNull().default(true),
    conditionStatus: text("condition_status").notNull().default("Pending"),
    remarks: text("remarks"),
  },
  (table) => [
    index("room_inspection_items_verification_idx").on(table.verificationId),
  ],
);

/** M08 – Verified Guest Directory & KYC profiles linked to stay history. */
export const guests = pgTable(
  "guests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id").references(() => hotels.id, { onDelete: "set null" }),
    guestCode: text("guest_code").notNull().unique(),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(),
    email: text("email").notNull(),
    segment: text("segment").notNull().default("regular"),
    idProofType: text("id_proof_type").notNull().default("aadhaar"),
    idNumber: text("id_number"),
    kycVerified: boolean("kyc_verified").notNull().default(false),
    city: text("city"),
    preferredCategory: text("preferred_category"),
    status: text("status").notNull().default("active"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("guests_status_segment_idx").on(table.status, table.segment),
    index("guests_phone_idx").on(table.phone),
    index("guests_email_idx").on(table.email),
    check("guests_segment_valid", sql`${table.segment} IN ('vip', 'corporate', 'repeat', 'regular')`),
    check("guests_status_valid", sql`${table.status} IN ('active', 'disabled')`),
  ],
);

// ============================================================================
// MODULE M13 – Channel Partners / OTA Connections, Room & Rate Mapping,
// and Inbound OTA Reservations (Channex-first, provider-agnostic)
// ============================================================================

export const otaProvider = pgEnum("ota_provider", ["channex"]);

export const otaChannelStatus = pgEnum("ota_connection_status", [
  "active",
  "inactive",
  "error",
  "connected",
  "sync_warning",
  "disconnected",
  "disabled",
]);

export const otaMappingStatus = pgEnum("ota_mapping_status", [
  "mapped",
  "review_rate",
  "unmapped",
  "disabled",
]);

export const otaReservationStatus = pgEnum("ota_reservation_status", [
  "new",
  "modified",
  "cancelled",
]);

export const otaPaymentCollectionType = pgEnum("ota_payment_collection_type", [
  "ota_prepaid",
  "pay_at_hotel",
]);

export const otaChannelConnections = pgTable(
  "ota_channel_connections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    provider: otaProvider("provider").notNull().default("channex"),
    channelCode: text("channel_code").notNull().default("CHX"),
    channelName: text("channel_name").notNull(),
    externalPropertyId: text("external_property_id").notNull(),
    channexPropertyId: text("channex_property_id"),
    channexChannelId: text("channex_channel_id"),
    encryptedApiKey: text("encrypted_api_key"),
    commissionPercent: numeric("commission_percent", { precision: 5, scale: 2 })
      .notNull()
      .default("15.00"),
    isSyncEnabled: boolean("is_sync_enabled").notNull().default(true),
    status: otaChannelStatus("status").notNull().default("connected"),
    statusMessage: text("status_message"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("ota_channel_connections_hotel_code_unique").on(table.hotelId, table.channelCode),
    index("ota_channel_connections_hotel_status_idx").on(table.hotelId, table.status),
    index("ota_channel_connections_channex_prop_idx").on(table.channexPropertyId),
    check("ota_channel_connections_commission_valid", sql`${table.commissionPercent} >= 0 AND ${table.commissionPercent} <= 100`),
  ],
);

export const otaRoomRateMappings = pgTable(
  "ota_room_rate_mappings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    channelConnectionId: uuid("connection_id")
      .notNull()
      .references(() => otaChannelConnections.id, { onDelete: "cascade" }),
    roomCategoryId: uuid("room_category_id")
      .notNull()
      .references(() => roomCategories.id, { onDelete: "cascade" }),
    ratePlanId: uuid("rate_plan_id").references(() => roomRatePlans.id, { onDelete: "set null" }),
    externalRoomTypeId: text("external_room_type_id").notNull(),
    externalRoomTypeName: text("external_room_type_name").notNull(),
    externalRatePlanId: text("external_rate_plan_id").notNull(),
    externalRatePlanName: text("external_rate_plan_name").notNull(),
    markupPercent: numeric("markup_percent", { precision: 6, scale: 2 })
      .notNull()
      .default("0.00"),
    status: otaMappingStatus("status").notNull().default("mapped"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("ota_room_rate_mappings_conn_cat_rate_unique").on(
      table.channelConnectionId,
      table.roomCategoryId,
      table.externalRatePlanId,
    ),
    index("ota_room_rate_mappings_hotel_conn_idx").on(table.hotelId, table.channelConnectionId),
    index("ota_room_rate_mappings_ext_room_idx").on(table.externalRoomTypeId),
  ],
);

export const otaReservations = pgTable(
  "ota_reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    channelConnectionId: uuid("channel_connection_id").references(() => otaChannelConnections.id, {
      onDelete: "set null",
    }),
    allocationId: uuid("allocation_id").references(() => roomAllocations.id, {
      onDelete: "set null",
    }),
    provider: text("provider").notNull().default("channex"),
    channelName: text("channel_name").notNull(),
    externalBookingId: text("external_booking_id").notNull(),
    hotelBookingId: text("hotel_booking_id"),
    externalRevisionId: text("external_revision_id").notNull(),
    guestName: text("guest_name").notNull(),
    guestEmail: text("guest_email"),
    guestPhone: text("guest_phone"),
    roomCategoryId: uuid("room_category_id").references(() => roomCategories.id, {
      onDelete: "set null",
    }),
    checkInDate: date("check_in_date").notNull(),
    checkOutDate: date("check_out_date").notNull(),
    adults: integer("adults").notNull().default(1),
    children: integer("children").notNull().default(0),
    currency: text("currency").notNull().default("INR"),
    grossAmount: numeric("gross_amount", { precision: 12, scale: 2 }).notNull().default("0.00"),
    commissionAmount: numeric("commission_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    netAmount: numeric("net_amount", { precision: 12, scale: 2 }).notNull().default("0.00"),
    paymentCollectionType: otaPaymentCollectionType("payment_collection_type")
      .notNull()
      .default("ota_prepaid"),
    bookingStatus: otaReservationStatus("booking_status").notNull().default("new"),
    rawPayload: jsonb("raw_payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("ota_reservations_hotel_provider_booking_unique").on(
      table.hotelId,
      table.provider,
      table.externalBookingId,
    ),
    uniqueIndex("ota_reservations_hotel_booking_id_unique")
      .on(table.hotelId, table.hotelBookingId)
      .where(sql`${table.hotelBookingId} is not null`),
    index("ota_reservations_hotel_dates_idx").on(
      table.hotelId,
      table.checkInDate,
      table.checkOutDate,
    ),
    index("ota_reservations_status_idx").on(table.hotelId, table.bookingStatus),
  ],
);

export const miscellaneousCharges = pgTable("miscellaneous_charges", {
  id: uuid("id").defaultRandom().primaryKey(),
  chargeCode: text("charge_code").notNull(),
  hotelId: uuid("hotel_id")
    .notNull()
    .references(() => hotels.id, { onDelete: "cascade" }),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  roomNumber: text("room_number").notNull(),
  bookingRef: text("booking_ref"),
  guestName: text("guest_name"),
  inspectionItemId: uuid("inspection_item_id").references(
    () => roomInspectionVerificationItems.id,
    { onDelete: "set null" },
  ),
  chargeCategory: text("charge_category").notNull(),
  description: text("description").notNull(),
  quantity: integer("quantity").default(1).notNull(),
  unitRate: integer("unit_rate").default(0).notNull(),
  gstRate: integer("gst_rate").default(18).notNull(),
  amount: integer("amount").default(0).notNull(),
  folioStatus: text("folio_status").default("Unpaid").notNull(),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** M10 – Guest Stay Extensions, Room Transfers & Revision History. */
export const stayExtensions = pgTable(
  "stay_extensions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    walkInBookingId: uuid("walk_in_booking_id").references(() => walkInBookings.id, {
      onDelete: "set null",
    }),
    allocationId: uuid("allocation_id").references(() => roomAllocations.id, {
      onDelete: "set null",
    }),
    bookingCode: text("booking_code").notNull(),
    guestName: text("guest_name").notNull(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => roomCategories.id, { onDelete: "restrict" }),
    originalRoomId: uuid("original_room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "restrict" }),
    assignedRoomId: uuid("assigned_room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "restrict" }),
    previousCheckoutDate: date("previous_checkout_date").notNull(),
    previousCheckoutTime: text("previous_checkout_time").notNull().default("11:00"),
    requestedCheckoutDate: date("requested_checkout_date").notNull(),
    requestedCheckoutTime: text("requested_checkout_time").notNull().default("11:00"),
    extraNights: integer("extra_nights").notNull().default(1),
    nightlyRate: numeric("nightly_rate", { precision: 12, scale: 2 }).notNull().default("0"),
    additionalTariff: numeric("additional_tariff", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    additionalGst: numeric("additional_gst", { precision: 12, scale: 2 }).notNull().default("0"),
    additionalCharges: numeric("additional_charges", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    availabilityNote: text("availability_note"),
    status: text("status").notNull().default("pending"),
    remarks: text("remarks"),
    rejectionReason: text("rejection_reason"),
    requestedBy: text("requested_by").references(() => user.id, { onDelete: "set null" }),
    requestedByName: text("requested_by_name"),
    approvedBy: text("approved_by").references(() => user.id, { onDelete: "set null" }),
    approvedByName: text("approved_by_name"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    rejectedBy: text("rejected_by").references(() => user.id, { onDelete: "set null" }),
    rejectedByName: text("rejected_by_name"),
    rejectedAt: timestamp("rejected_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("stay_extensions_hotel_created_idx").on(table.hotelId, table.createdAt),
    index("stay_extensions_status_idx").on(table.hotelId, table.status),
    index("stay_extensions_booking_idx").on(table.hotelId, table.bookingCode),
    check("stay_extensions_status_valid", sql`${table.status} IN ('pending', 'confirmed', 'rejected')`),
    check("stay_extensions_extra_nights_non_negative", sql`${table.extraNights} >= 0`),
    check("stay_extensions_charges_non_negative", sql`${table.additionalCharges} >= 0`),
  ],
);

/** M09 – Persistent Payment & EDC Transaction Ledger (idempotent & provider-ready). */
export const paymentTransactions = pgTable(
  "payment_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    walkInId: uuid("walk_in_id").references(() => walkInBookings.id, { onDelete: "set null" }),
    allocationId: uuid("allocation_id").references(() => roomAllocations.id, {
      onDelete: "set null",
    }),
    bookingCode: text("booking_code"),
    guestName: text("guest_name"),
    paymentType: text("payment_type").notNull().default("payment"),
    paymentCategory: text("payment_category").notNull().default("online"),
    method: text("method").notNull(),
    flow: text("flow").notNull().default("terminal"),
    provider: text("provider").notNull().default("manual"),
    providerPaymentId: text("provider_payment_id"),
    providerReference: text("provider_reference"),
    retrievalReferenceNumber: text("retrieval_reference_number"),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    gstApplicable: boolean("gst_applicable").notNull().default(true),
    gstRate: numeric("gst_rate", { precision: 5, scale: 2 }).notNull().default("0"),
    gstAmount: numeric("gst_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    taxExemptionReason: text("tax_exemption_reason"),
    refundedAmount: numeric("refunded_amount", { precision: 12, scale: 2 }).default("0").notNull(),
    currency: text("currency").default("INR").notNull(),
    status: text("status").notNull().default("pending"),
    idempotencyKey: text("idempotency_key").notNull(),
    failureReason: text("failure_reason"),
    receivedBy: text("received_by"),
    notes: text("notes"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("payment_transactions_hotel_idempotency_unique").on(
      table.hotelId,
      table.idempotencyKey,
    ),
    index("payment_transactions_hotel_status_idx").on(table.hotelId, table.status, table.createdAt),
    check("payment_transactions_category_valid", sql`${table.paymentCategory} IN ('online', 'offline')`),
  ],
);

/** M09 – Persistent Shift Cash Drawer & Handover Collections. */
export const cashCollections = pgTable(
  "cash_collections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    shift: text("shift").notNull(),
    cashierName: text("cashier_name").notNull(),
    previousCashierName: text("previous_cashier_name").default("—").notNull(),
    openingBalance: numeric("opening_balance", { precision: 12, scale: 2 }).default("0").notNull(),
    cashCollected: numeric("cash_collected", { precision: 12, scale: 2 }).default("0").notNull(),
    closingBalance: numeric("closing_balance", { precision: 12, scale: 2 }).default("0").notNull(),
    status: text("status").default("Drawer Open").notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("cash_collections_hotel_created_idx").on(table.hotelId, table.createdAt)],
);

/** Singleton GST & Invoice settings row (id is always "default"). */
export const gstInvoiceSettings = pgTable("gst_invoice_settings", {
  id: text("id").primaryKey().default("default"),
  propertyGstin: text("property_gstin").notNull().default(""),
  accommodationHsnCode: text("accommodation_hsn_code").notNull().default("996311"),
  gstTaxPercentage: numeric("gst_tax_percentage", { precision: 5, scale: 2 })
    .notNull()
    .default("12.00"),
  invoicePrefix: text("invoice_prefix").notNull().default("INV-VC-"),
  nextSequenceNumber: text("next_sequence_number").notNull().default("0001"),
  resetSequence: text("reset_sequence").notNull().default("Never"),
  defaultFooter: text("default_footer").notNull().default("Thank you for staying at V Convention."),
  termsAndConditions: text("terms_and_conditions")
    .notNull()
    .default(
      "Check-out time is 11:00 AM. Late check-out is subject to availability and additional charges.\nAll disputes are subject to local jurisdiction.\nPlease retain this invoice for your records.",
    ),
  paymentTerms: text("payment_terms").notNull().default("Due on receipt"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type InvoiceLineItemRecord = {
  description: string;
  category: "room" | "extension" | "misc" | "discount";
  quantity: number;
  unitRate: number;
  amount: number;
  gstRate: number;
  gstAmount: number;
};

/** M12 – Persistent Billing Invoices with immutable issued snapshots. */
export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    walkInId: uuid("walk_in_id").references(() => walkInBookings.id, { onDelete: "set null" }),
    allocationId: uuid("allocation_id").references(() => roomAllocations.id, {
      onDelete: "set null",
    }),
    invoiceNumber: text("invoice_number").notNull(),
    bookingCode: text("booking_code").notNull(),
    status: text("status").notNull().default("draft"),
    invoiceDate: text("invoice_date").notNull(),
    hotelName: text("hotel_name").notNull(),
    hotelAddress: text("hotel_address").notNull().default(""),
    hotelPhone: text("hotel_phone").notNull().default(""),
    hotelEmail: text("hotel_email").notNull().default(""),
    hotelGstin: text("hotel_gstin").notNull().default(""),
    sacCode: text("sac_code").notNull().default("996311"),
    guestName: text("guest_name").notNull(),
    guestPhone: text("guest_phone").notNull().default(""),
    guestEmail: text("guest_email").notNull().default(""),
    guestAddress: text("guest_address").notNull().default(""),
    guestGstin: text("guest_gstin").notNull().default(""),
    guestIdProof: text("guest_id_proof").notNull().default(""),
    roomSummary: text("room_summary").notNull().default(""),
    checkInDate: text("check_in_date").notNull().default(""),
    checkOutDate: text("check_out_date").notNull().default(""),
    nights: integer("nights").notNull().default(1),
    source: text("source").notNull().default("walk_in"),
    paymentCollectionType: text("payment_collection_type").notNull().default("hotel_collected"),
    paymentCategory: text("payment_category").notNull().default("online"),
    gstApplicable: boolean("gst_applicable").notNull().default(true),
    taxExemptionReason: text("tax_exemption_reason").notNull().default(""),
    documentType: text("document_type").notNull().default("tax_invoice"),
    paymentMethod: text("payment_method").notNull().default(""),
    roomCharges: numeric("room_charges", { precision: 12, scale: 2 }).notNull().default("0"),
    extensionCharges: numeric("extension_charges", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    miscCharges: numeric("misc_charges", { precision: 12, scale: 2 }).notNull().default("0"),
    discountAmount: numeric("discount_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull().default("0"),
    gstRate: numeric("gst_rate", { precision: 5, scale: 2 }).notNull().default("0"),
    cgstAmount: numeric("cgst_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    sgstAmount: numeric("sgst_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    gstAmount: numeric("gst_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    paidAmount: numeric("paid_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    balanceDue: numeric("balance_due", { precision: 12, scale: 2 }).notNull().default("0"),
    lineItems: jsonb("line_items")
      .$type<InvoiceLineItemRecord[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    notes: text("notes").notNull().default(""),
    footerText: text("footer_text").notNull().default(""),
    termsAndConditions: text("terms_and_conditions").notNull().default(""),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    issuedBy: text("issued_by").references(() => user.id, { onDelete: "set null" }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("invoices_hotel_number_unique").on(table.hotelId, table.invoiceNumber),
    index("invoices_hotel_status_idx").on(table.hotelId, table.status, table.createdAt),
    index("invoices_booking_code_idx").on(table.hotelId, table.bookingCode),
    check("invoices_status_valid", sql`${table.status} IN ('draft', 'issued', 'void')`),
    check("invoices_payment_category_valid", sql`${table.paymentCategory} IN ('online', 'offline')`),
    check("invoices_document_type_valid", sql`${table.documentType} IN ('tax_invoice', 'bill_of_supply')`),
  ],
);

/** Hotel Management – Employees directory scoped to a Hotel Organisation. */
export const employees = pgTable(
  "employees",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    role: text("role").notNull(),
    floor: text("floor").notNull(),
    rooms: text("rooms"),
    shift: text("shift").notNull(),
    phone: text("phone"),
    email: text("email"),
    status: hotelStatus("status").default("active").notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("employees_hotel_status_idx").on(table.hotelId, table.status),
    index("employees_hotel_created_idx").on(table.hotelId, table.createdAt),
  ],
);

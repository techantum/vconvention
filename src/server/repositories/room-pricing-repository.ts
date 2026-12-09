import { and, desc, eq, gte, inArray, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { user } from "@/lib/db/auth-schema";
import { db } from "@/lib/db/client";
import { auditLogs, hotels, roomCategories, roomRatePlans, rooms } from "@/lib/db/domain-schema";

export type MealPlanCode = string;

export type RoomRatePlanRecord = {
  id: string;
  hotelId: string;
  hotelName: string;
  roomCategoryId: string;
  categoryName: string;
  categoryCode: string;
  totalRooms: number;
  planName: string;
  weekdayRate: number;
  weekendRate: number;
  corporateRate: number;
  extraAdultCharge: number;
  defaultMealPlan: MealPlanCode;
  effectiveFrom: string;
  effectiveUntil: string;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
};

type SelectedRow = {
  id: string;
  hotelId: string;
  hotelName: string;
  roomCategoryId: string;
  categoryName: string;
  categoryCode: string;
  totalRooms: number;
  planName: string;
  weekdayRate: string;
  weekendRate: string;
  corporateRate: string;
  extraAdultCharge: string;
  defaultMealPlan: string;
  effectiveFrom: string;
  effectiveUntil: string;
  status: "active" | "inactive";
  createdAt: Date;
  updatedAt: Date;
};

function mapRatePlanRow(row: SelectedRow, liveRoomCount?: number): RoomRatePlanRecord {
  return {
    id: row.id,
    hotelId: row.hotelId,
    hotelName: row.hotelName,
    roomCategoryId: row.roomCategoryId,
    categoryName: row.categoryName,
    categoryCode: row.categoryCode,
    totalRooms: liveRoomCount ?? row.totalRooms,
    planName: row.planName,
    weekdayRate: Number(row.weekdayRate),
    weekendRate: Number(row.weekendRate),
    corporateRate: Number(row.corporateRate),
    extraAdultCharge: Number(row.extraAdultCharge),
    defaultMealPlan: row.defaultMealPlan || "cp",
    effectiveFrom: row.effectiveFrom,
    effectiveUntil: row.effectiveUntil,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function computeInventoryRoomCountMap(
  pairs: Array<{ hotelId: string; categoryId: string }>,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (pairs.length === 0) return counts;

  const hotelIds = Array.from(new Set(pairs.map((p) => p.hotelId)));
  const categoryIds = Array.from(new Set(pairs.map((p) => p.categoryId)));

  const roomRows = await db
    .select({
      hotelId: rooms.hotelId,
      categoryId: rooms.categoryId,
    })
    .from(rooms)
    .where(
      and(
        eq(rooms.isActive, true),
        inArray(rooms.hotelId, hotelIds),
        inArray(rooms.categoryId, categoryIds),
      ),
    );

  for (const r of roomRows) {
    const key = `${r.hotelId}::${r.categoryId}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

const selectColumns = {
  id: roomRatePlans.id,
  hotelId: roomRatePlans.hotelId,
  hotelName: hotels.name,
  roomCategoryId: roomRatePlans.roomCategoryId,
  categoryName: roomCategories.name,
  categoryCode: roomCategories.code,
  totalRooms: roomCategories.totalRooms,
  planName: roomRatePlans.planName,
  weekdayRate: roomRatePlans.weekdayRate,
  weekendRate: roomRatePlans.weekendRate,
  corporateRate: roomRatePlans.corporateRate,
  extraAdultCharge: roomRatePlans.extraAdultCharge,
  defaultMealPlan: roomRatePlans.defaultMealPlan,
  effectiveFrom: roomRatePlans.effectiveFrom,
  effectiveUntil: roomRatePlans.effectiveUntil,
  status: roomRatePlans.status,
  createdAt: roomRatePlans.createdAt,
  updatedAt: roomRatePlans.updatedAt,
};

export async function findHotelSummaryById(hotelId: string) {
  const [hotel] = await db
    .select({ id: hotels.id, name: hotels.name, status: hotels.status })
    .from(hotels)
    .where(eq(hotels.id, hotelId))
    .limit(1);
  return hotel ?? null;
}

export async function findRoomCategorySummaryById(roomCategoryId: string) {
  const [cat] = await db
    .select({
      id: roomCategories.id,
      hotelId: roomCategories.hotelId,
      name: roomCategories.name,
      code: roomCategories.code,
      totalRooms: roomCategories.totalRooms,
      status: roomCategories.status,
    })
    .from(roomCategories)
    .where(eq(roomCategories.id, roomCategoryId))
    .limit(1);
  if (!cat) return null;

  const countMap = await computeInventoryRoomCountMap([
    { hotelId: cat.hotelId, categoryId: cat.id },
  ]);
  return {
    ...cat,
    totalRooms: countMap.get(`${cat.hotelId}::${cat.id}`) ?? 0,
  };
}

export async function listRatePlans(params: {
  hotelIds?: string[];
  hotelId?: string;
  roomCategoryId?: string;
  status?: "active" | "inactive";
}): Promise<RoomRatePlanRecord[]> {
  const filters: SQL[] = [];
  if (params.hotelIds) {
    if (params.hotelIds.length === 0) return [];
    filters.push(inArray(roomRatePlans.hotelId, params.hotelIds));
  }
  if (params.hotelId) filters.push(eq(roomRatePlans.hotelId, params.hotelId));
  if (params.roomCategoryId) filters.push(eq(roomRatePlans.roomCategoryId, params.roomCategoryId));
  if (params.status) filters.push(eq(roomRatePlans.status, params.status));

  const rows = await db
    .select(selectColumns)
    .from(roomRatePlans)
    .innerJoin(hotels, eq(hotels.id, roomRatePlans.hotelId))
    .innerJoin(roomCategories, eq(roomCategories.id, roomRatePlans.roomCategoryId))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(roomRatePlans.weekdayRate), desc(roomRatePlans.effectiveFrom));

  const countMap = await computeInventoryRoomCountMap(
    rows.map((r) => ({ hotelId: r.hotelId, categoryId: r.roomCategoryId })),
  );

  return rows.map((row) =>
    mapRatePlanRow(row, countMap.get(`${row.hotelId}::${row.roomCategoryId}`) ?? 0),
  );
}

export async function findRatePlanById(id: string): Promise<RoomRatePlanRecord | null> {
  const [row] = await db
    .select(selectColumns)
    .from(roomRatePlans)
    .innerJoin(hotels, eq(hotels.id, roomRatePlans.hotelId))
    .innerJoin(roomCategories, eq(roomCategories.id, roomRatePlans.roomCategoryId))
    .where(eq(roomRatePlans.id, id))
    .limit(1);
  if (!row) return null;
  const countMap = await computeInventoryRoomCountMap([
    { hotelId: row.hotelId, categoryId: row.roomCategoryId },
  ]);
  return mapRatePlanRow(row, countMap.get(`${row.hotelId}::${row.roomCategoryId}`) ?? 0);
}

export async function listRatePlanAuditHistory(
  ratePlanId: string,
  roomCategoryId: string,
  hotelId: string,
) {
  return db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      metadata: auditLogs.metadata,
      createdAt: auditLogs.createdAt,
      updatedBy: user.name,
    })
    .from(auditLogs)
    .leftJoin(user, eq(auditLogs.userId, user.id))
    .where(
      and(
        eq(auditLogs.entityType, "room_rate_plan"),
        eq(auditLogs.hotelId, hotelId),
        or(
          eq(auditLogs.entityId, ratePlanId),
          sql`${auditLogs.metadata}->>'roomCategoryId' = ${roomCategoryId}`,
        ),
      ),
    )
    .orderBy(desc(auditLogs.createdAt));
}

export async function insertRatePlanWithOverlapGuard(
  input: {
    hotelId: string;
    roomCategoryId: string;
    planName: string;
    weekdayRate: number;
    weekendRate: number;
    corporateRate: number;
    extraAdultCharge: number;
    defaultMealPlan: MealPlanCode;
    effectiveFrom: string;
    effectiveUntil: string;
    status: "active" | "inactive";
  },
  meta: {
    hotelName: string;
    categoryName: string;
    categoryCode: string;
    totalRooms: number;
  },
): Promise<{ conflict?: { effectiveFrom: string; effectiveUntil: string; planName: string }; record?: RoomRatePlanRecord }> {
  return db.transaction(async (tx) => {
    const lockKey = `rate_plan:${input.hotelId}:${input.roomCategoryId}`;
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);

    if (input.status === "active") {
      const [overlap] = await tx
        .select({
          effectiveFrom: roomRatePlans.effectiveFrom,
          effectiveUntil: roomRatePlans.effectiveUntil,
          planName: roomRatePlans.planName,
        })
        .from(roomRatePlans)
        .where(
          and(
            eq(roomRatePlans.hotelId, input.hotelId),
            eq(roomRatePlans.roomCategoryId, input.roomCategoryId),
            eq(roomRatePlans.status, "active"),
            lte(roomRatePlans.effectiveFrom, input.effectiveUntil),
            gte(roomRatePlans.effectiveUntil, input.effectiveFrom),
          ),
        )
        .limit(1);

      if (overlap) return { conflict: overlap };
    }

    const [created] = await tx
      .insert(roomRatePlans)
      .values({
        hotelId: input.hotelId,
        roomCategoryId: input.roomCategoryId,
        planName: input.planName,
        weekdayRate: input.weekdayRate.toFixed(2),
        weekendRate: input.weekendRate.toFixed(2),
        corporateRate: input.corporateRate.toFixed(2),
        extraAdultCharge: input.extraAdultCharge.toFixed(2),
        defaultMealPlan: input.defaultMealPlan,
        effectiveFrom: input.effectiveFrom,
        effectiveUntil: input.effectiveUntil,
        status: input.status,
      })
      .returning();

    if (!created) throw new Error("Failed to create rate plan.");
    return {
      record: mapRatePlanRow({
        ...created,
        hotelName: meta.hotelName,
        categoryName: meta.categoryName,
        categoryCode: meta.categoryCode,
        totalRooms: meta.totalRooms,
      }),
    };
  });
}

export async function updateRatePlanWithOverlapGuard(
  id: string,
  input: {
    hotelId: string;
    roomCategoryId: string;
    planName: string;
    weekdayRate: number;
    weekendRate: number;
    corporateRate: number;
    extraAdultCharge: number;
    defaultMealPlan: MealPlanCode;
    effectiveFrom: string;
    effectiveUntil: string;
    status: "active" | "inactive";
  },
  meta: {
    hotelName: string;
    categoryName: string;
    categoryCode: string;
    totalRooms: number;
  },
): Promise<{ conflict?: { effectiveFrom: string; effectiveUntil: string; planName: string }; record?: RoomRatePlanRecord }> {
  return db.transaction(async (tx) => {
    const lockKey = `rate_plan:${input.hotelId}:${input.roomCategoryId}`;
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);

    if (input.status === "active") {
      const [overlap] = await tx
        .select({
          effectiveFrom: roomRatePlans.effectiveFrom,
          effectiveUntil: roomRatePlans.effectiveUntil,
          planName: roomRatePlans.planName,
        })
        .from(roomRatePlans)
        .where(
          and(
            eq(roomRatePlans.hotelId, input.hotelId),
            eq(roomRatePlans.roomCategoryId, input.roomCategoryId),
            eq(roomRatePlans.status, "active"),
            ne(roomRatePlans.id, id),
            lte(roomRatePlans.effectiveFrom, input.effectiveUntil),
            gte(roomRatePlans.effectiveUntil, input.effectiveFrom),
          ),
        )
        .limit(1);

      if (overlap) return { conflict: overlap };
    }

    const [updated] = await tx
      .update(roomRatePlans)
      .set({
        planName: input.planName,
        weekdayRate: input.weekdayRate.toFixed(2),
        weekendRate: input.weekendRate.toFixed(2),
        corporateRate: input.corporateRate.toFixed(2),
        extraAdultCharge: input.extraAdultCharge.toFixed(2),
        defaultMealPlan: input.defaultMealPlan,
        effectiveFrom: input.effectiveFrom,
        effectiveUntil: input.effectiveUntil,
        status: input.status,
        updatedAt: new Date(),
      })
      .where(eq(roomRatePlans.id, id))
      .returning();

    if (!updated) return {};
    return {
      record: mapRatePlanRow({
        ...updated,
        hotelName: meta.hotelName,
        categoryName: meta.categoryName,
        categoryCode: meta.categoryCode,
        totalRooms: meta.totalRooms,
      }),
    };
  });
}

export async function updateRatePlanStatusWithOverlapGuard(
  existing: RoomRatePlanRecord,
  status: "active" | "inactive",
): Promise<{ conflict?: { effectiveFrom: string; effectiveUntil: string; planName: string }; record?: RoomRatePlanRecord }> {
  return db.transaction(async (tx) => {
    const lockKey = `rate_plan:${existing.hotelId}:${existing.roomCategoryId}`;
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);

    if (status === "active") {
      const [overlap] = await tx
        .select({
          effectiveFrom: roomRatePlans.effectiveFrom,
          effectiveUntil: roomRatePlans.effectiveUntil,
          planName: roomRatePlans.planName,
        })
        .from(roomRatePlans)
        .where(
          and(
            eq(roomRatePlans.hotelId, existing.hotelId),
            eq(roomRatePlans.roomCategoryId, existing.roomCategoryId),
            eq(roomRatePlans.status, "active"),
            ne(roomRatePlans.id, existing.id),
            lte(roomRatePlans.effectiveFrom, existing.effectiveUntil),
            gte(roomRatePlans.effectiveUntil, existing.effectiveFrom),
          ),
        )
        .limit(1);

      if (overlap) return { conflict: overlap };
    }

    const [updated] = await tx
      .update(roomRatePlans)
      .set({ status, updatedAt: new Date() })
      .where(eq(roomRatePlans.id, existing.id))
      .returning();

    if (!updated) return {};
    return {
      record: mapRatePlanRow({
        ...updated,
        hotelName: existing.hotelName,
        categoryName: existing.categoryName,
        categoryCode: existing.categoryCode,
        totalRooms: existing.totalRooms,
      }),
    };
  });
}

import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  cashCollections,
  hotels,
  paymentTransactions,
  roomAllocations,
  walkInBookings,
} from "@/lib/db/domain-schema";
import { hasGlobalPermission, hasPermission, hotelIdsForPermission } from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";
import { getEffectiveGstTaxPercentage } from "@/server/services/gst-settings-service";
import {
  normalizePaymentCategory,
  resolveEffectiveGstFlag,
  roundCurrency2,
} from "@/lib/payments/payment-tax";

async function resolvePaymentHotelIds(
  userId: string,
  permissions: string | readonly string[],
  hotelId?: string | null,
) {
  const access = await loadAccessContext(userId);
  if (!access || access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "An active account is required.");
  }

  const list = typeof permissions === "string" ? [permissions] : permissions;

  if (hotelId) {
    if (!list.some((permission) => hasPermission(access, permission, hotelId))) {
      throw new AppError(403, "FORBIDDEN", "You do not have permission for this hotel.");
    }
    return [hotelId];
  }

  if (list.some((permission) => hasGlobalPermission(access, permission))) {
    return "all" as const;
  }

  const allowed = new Set<string>();
  for (const permission of list) {
    const scope = hotelIdsForPermission(access, permission);
    if (scope === "all") return "all" as const;
    for (const id of scope) allowed.add(id);
  }

  if (allowed.size === 0) {
    throw new AppError(403, "FORBIDDEN", "You do not have payment permissions.");
  }
  return [...allowed];
}

export async function listPersistedPayments(
  userId: string,
  hotelId?: string | null,
  bookingCode?: string | null,
) {
  const scope = await resolvePaymentHotelIds(
    userId,
    ["payments_gst_invoices.view", "payment_transactions.view", "edc_payments.view", "invoices.view"],
    hotelId,
  );

  const conditions = [];
  if (scope !== "all") {
    conditions.push(inArray(paymentTransactions.hotelId, scope));
  }
  if (bookingCode?.trim()) {
    conditions.push(eq(paymentTransactions.bookingCode, bookingCode.trim()));
  }

  const rows = await db
    .select({
      id: paymentTransactions.id,
      hotelId: paymentTransactions.hotelId,
      hotelName: hotels.name,
      walkInId: paymentTransactions.walkInId,
      allocationId: paymentTransactions.allocationId,
      bookingCode: paymentTransactions.bookingCode,
      guestName: paymentTransactions.guestName,
      paymentType: paymentTransactions.paymentType,
      paymentCategory: paymentTransactions.paymentCategory,
      method: paymentTransactions.method,
      flow: paymentTransactions.flow,
      provider: paymentTransactions.provider,
      providerPaymentId: paymentTransactions.providerPaymentId,
      providerReference: paymentTransactions.providerReference,
      retrievalReferenceNumber: paymentTransactions.retrievalReferenceNumber,
      amount: paymentTransactions.amount,
      gstApplicable: paymentTransactions.gstApplicable,
      gstRate: paymentTransactions.gstRate,
      gstAmount: paymentTransactions.gstAmount,
      taxExemptionReason: paymentTransactions.taxExemptionReason,
      refundedAmount: paymentTransactions.refundedAmount,
      currency: paymentTransactions.currency,
      status: paymentTransactions.status,
      idempotencyKey: paymentTransactions.idempotencyKey,
      failureReason: paymentTransactions.failureReason,
      receivedBy: paymentTransactions.receivedBy,
      notes: paymentTransactions.notes,
      createdAt: paymentTransactions.createdAt,
      updatedAt: paymentTransactions.updatedAt,
    })
    .from(paymentTransactions)
    .innerJoin(hotels, eq(paymentTransactions.hotelId, hotels.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(paymentTransactions.createdAt));

  return rows.map((row) => ({
    ...row,
    paymentCategory: normalizePaymentCategory(row.paymentCategory),
    amount: Number(row.amount) || 0,
    gstApplicable: Boolean(row.gstApplicable),
    gstRate: Number(row.gstRate) || 0,
    gstAmount: Number(row.gstAmount) || 0,
    refundedAmount: Number(row.refundedAmount) || 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function createPersistedPayment(
  userId: string,
  input: {
    hotelId: string;
    bookingCode?: string;
    guestName?: string;
    paymentType: "payment" | "edc";
    paymentCategory?: "online" | "offline";
    method: "upi" | "debit_card" | "credit_card" | "card" | "cash";
    flow: "terminal" | "remote" | "counter";
    amount: number;
    gstApplicable?: boolean;
    gstRate?: number;
    gstAmount?: number;
    taxExemptionReason?: string | null;
    status: "pending" | "succeeded" | "failed" | "cancelled";
    provider?: string;
    providerReference?: string;
    retrievalReferenceNumber?: string;
    idempotencyKey: string;
    failureReason?: string;
    receivedBy?: string;
    notes?: string;
  },
) {
  await resolvePaymentHotelIds(
    userId,
    ["payments_gst_invoices.create", "payment_transactions.create", "edc_payments.create"],
    input.hotelId,
  );

  const [existing] = await db
    .select()
    .from(paymentTransactions)
    .where(
      and(
        eq(paymentTransactions.hotelId, input.hotelId),
        eq(paymentTransactions.idempotencyKey, input.idempotencyKey),
      ),
    )
    .limit(1);

  if (existing) {
    const existingAmount = Number(existing.amount) || 0;
    if (
      existingAmount !== input.amount ||
      existing.method !== input.method ||
      (existing.bookingCode ?? "") !== (input.bookingCode ?? "")
    ) {
      throw new AppError(
        409,
        "IDEMPOTENCY_CONFLICT",
        "Duplicate payment request detected with mismatched details.",
      );
    }
    return {
      ...existing,
      amount: existingAmount,
      refundedAmount: Number(existing.refundedAmount) || 0,
      createdAt: existing.createdAt.toISOString(),
      updatedAt: existing.updatedAt.toISOString(),
      deduplicated: true,
    };
  }

  let matchedWalkIn: { id: string; allocationId: string | null; guestName: string; advanceAmount: string } | null =
    null;
  let matchedAllocation: { id: string; guestName: string } | null = null;
  if (input.bookingCode?.trim()) {
    const trimmedCode = input.bookingCode.trim();
    const [walkIn] = await db
      .select({
        id: walkInBookings.id,
        allocationId: walkInBookings.allocationId,
        guestName: walkInBookings.guestName,
        advanceAmount: walkInBookings.advanceAmount,
      })
      .from(walkInBookings)
      .where(
        and(
          eq(walkInBookings.hotelId, input.hotelId),
          eq(walkInBookings.bookingCode, trimmedCode),
        ),
      )
      .limit(1);
    if (walkIn) {
      matchedWalkIn = walkIn;
    } else {
      const [allocation] = await db
        .select({
          id: roomAllocations.id,
          guestName: roomAllocations.guestName,
        })
        .from(roomAllocations)
        .where(
          and(
            eq(roomAllocations.hotelId, input.hotelId),
            eq(roomAllocations.reservationCode, trimmedCode),
          ),
        )
        .limit(1);
      if (allocation) {
        matchedAllocation = allocation;
      }
    }
  }

  const paymentCategory = normalizePaymentCategory(input.paymentCategory);
  const effectiveGstApplicable = resolveEffectiveGstFlag(
    paymentCategory,
    input.gstApplicable ?? true,
  );
  const trimmedReason = input.taxExemptionReason?.trim() || null;
  const configuredGstRate =
    effectiveGstApplicable
      ? input.gstRate !== undefined
        ? Math.max(0, Math.min(100, input.gstRate))
        : await getEffectiveGstTaxPercentage()
      : 0;
  const computedGstAmount = effectiveGstApplicable
    ? input.gstAmount !== undefined
      ? roundCurrency2(Math.max(0, input.gstAmount))
      : configuredGstRate > 0
        ? roundCurrency2(input.amount - input.amount / (1 + configuredGstRate / 100))
        : 0
    : 0;

  const isOffline = paymentCategory === "offline";
  const resolvedPaymentType = isOffline ? "payment" : input.paymentType;
  const resolvedFlow = isOffline ? "counter" : input.flow;
  const resolvedProvider = isOffline
    ? input.method === "cash"
      ? "cash-desk"
      : "offline-desk"
    : input.provider ?? (resolvedPaymentType === "edc" ? "edc-pending-config" : "manual");

  const created = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(paymentTransactions)
      .values({
        hotelId: input.hotelId,
        walkInId: matchedWalkIn?.id ?? null,
        allocationId: matchedWalkIn?.allocationId ?? matchedAllocation?.id ?? null,
        bookingCode: input.bookingCode?.trim() || null,
        guestName:
          input.guestName?.trim() ||
          matchedWalkIn?.guestName ||
          matchedAllocation?.guestName ||
          null,
        paymentType: resolvedPaymentType,
        paymentCategory,
        method: input.method,
        flow: resolvedFlow,
        provider: resolvedProvider,
        providerReference:
          input.providerReference?.trim() || `REF-${Date.now().toString(36).toUpperCase()}`,
        retrievalReferenceNumber: input.retrievalReferenceNumber?.trim() || null,
        amount: input.amount.toFixed(2),
        gstApplicable: effectiveGstApplicable,
        gstRate: configuredGstRate.toFixed(2),
        gstAmount: computedGstAmount.toFixed(2),
        taxExemptionReason: effectiveGstApplicable ? null : trimmedReason,
        currency: "INR",
        status: input.status,
        idempotencyKey: input.idempotencyKey?.trim() || randomUUID(),
        failureReason: input.failureReason?.trim() || null,
        receivedBy: input.receivedBy?.trim() || null,
        notes: input.notes?.trim() || null,
        createdBy: userId,
      })
      .returning();

    if (matchedWalkIn && input.status === "succeeded") {
      const nextAdvance = (Number(matchedWalkIn.advanceAmount) || 0) + input.amount;
      await tx
        .update(walkInBookings)
        .set({
          advanceAmount: nextAdvance.toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(walkInBookings.id, matchedWalkIn.id));
    }

    return inserted;
  });

  await writeAuditLog({
    userId,
    hotelId: input.hotelId,
    action: "payment.recorded",
    entityType: "payment_transaction",
    entityId: created.id,
    metadata: {
      paymentCategory,
      gstApplicable: effectiveGstApplicable,
      gstRate: configuredGstRate,
      gstAmount: computedGstAmount,
      taxExemptionReason: effectiveGstApplicable ? null : trimmedReason,
      method: input.method,
      status: input.status,
      amount: input.amount,
      bookingCode: input.bookingCode ?? null,
    },
  });

  return {
    ...created,
    paymentCategory: normalizePaymentCategory(created.paymentCategory),
    amount: Number(created.amount) || 0,
    gstApplicable: Boolean(created.gstApplicable),
    gstRate: Number(created.gstRate) || 0,
    gstAmount: Number(created.gstAmount) || 0,
    refundedAmount: Number(created.refundedAmount) || 0,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
    deduplicated: false,
  };
}

export async function listPersistedCashCollections(userId: string, hotelId?: string | null) {
  const scope = await resolvePaymentHotelIds(
    userId,
    ["payments_gst_invoices.view", "cash_collections.view"],
    hotelId,
  );

  const rows = await db
    .select({
      id: cashCollections.id,
      hotelId: cashCollections.hotelId,
      hotelName: hotels.name,
      shift: cashCollections.shift,
      cashierName: cashCollections.cashierName,
      previousCashierName: cashCollections.previousCashierName,
      openingBalance: cashCollections.openingBalance,
      cashCollected: cashCollections.cashCollected,
      closingBalance: cashCollections.closingBalance,
      status: cashCollections.status,
      createdAt: cashCollections.createdAt,
      updatedAt: cashCollections.updatedAt,
    })
    .from(cashCollections)
    .innerJoin(hotels, eq(cashCollections.hotelId, hotels.id))
    .where(scope === "all" ? undefined : inArray(cashCollections.hotelId, scope))
    .orderBy(desc(cashCollections.createdAt))
    .limit(100);

  return rows.map((row) => ({
    ...row,
    openingBalance: Number(row.openingBalance) || 0,
    cashCollected: Number(row.cashCollected) || 0,
    closingBalance: Number(row.closingBalance) || 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function createPersistedCashCollection(
  userId: string,
  input: {
    hotelId: string;
    shift: string;
    cashierName: string;
    previousCashierName?: string;
    openingBalance: number;
  },
) {
  await resolvePaymentHotelIds(
    userId,
    ["payments_gst_invoices.create", "cash_collections.create"],
    input.hotelId,
  );

  const result = await db.transaction(async (tx) => {
    const [previousOpen] = await tx
      .select()
      .from(cashCollections)
      .where(
        and(
          eq(cashCollections.hotelId, input.hotelId),
          eq(cashCollections.status, "Drawer Open"),
        ),
      )
      .orderBy(desc(cashCollections.createdAt))
      .limit(1);

    let verifiedPrevious: typeof cashCollections.$inferSelect | null = null;
    if (previousOpen) {
      const prevOpening = Number(previousOpen.openingBalance) || 0;
      const prevCollected = input.openingBalance - prevOpening;
      const [updatedPrev] = await tx
        .update(cashCollections)
        .set({
          cashCollected: prevCollected.toFixed(2),
          closingBalance: input.openingBalance.toFixed(2),
          status: "Verified",
          updatedAt: new Date(),
        })
        .where(eq(cashCollections.id, previousOpen.id))
        .returning();
      verifiedPrevious = updatedPrev ?? null;
    }

    const [created] = await tx
      .insert(cashCollections)
      .values({
        hotelId: input.hotelId,
        shift: input.shift,
        cashierName: input.cashierName,
        previousCashierName:
          previousOpen?.cashierName ?? (input.previousCashierName?.trim() || "—"),
        openingBalance: input.openingBalance.toFixed(2),
        cashCollected: "0.00",
        closingBalance: input.openingBalance.toFixed(2),
        status: "Drawer Open",
        createdBy: userId,
      })
      .returning();

    return { created, verifiedPrevious };
  });

  const formatRow = (row: typeof cashCollections.$inferSelect) => ({
    ...row,
    openingBalance: Number(row.openingBalance) || 0,
    cashCollected: Number(row.cashCollected) || 0,
    closingBalance: Number(row.closingBalance) || 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });

  return {
    collection: formatRow(result.created),
    verifiedPrevious: result.verifiedPrevious ? formatRow(result.verifiedPrevious) : null,
  };
}

export async function verifyPersistedCashCollection(
  userId: string,
  collectionId: string,
  closingBalance?: number,
) {
  const [existing] = await db
    .select()
    .from(cashCollections)
    .where(eq(cashCollections.id, collectionId))
    .limit(1);

  if (!existing) {
    throw new AppError(404, "CASH_COLLECTION_NOT_FOUND", "Cash collection record not found.");
  }

  await resolvePaymentHotelIds(
    userId,
    ["payments_gst_invoices.update", "cash_collections.update"],
    existing.hotelId,
  );

  const opening = Number(existing.openingBalance) || 0;
  const resolvedClosing =
    closingBalance !== undefined ? closingBalance : Number(existing.closingBalance) || opening;
  const calculatedCollected = resolvedClosing - opening;

  const [updated] = await db
    .update(cashCollections)
    .set({
      closingBalance: resolvedClosing.toFixed(2),
      cashCollected: calculatedCollected.toFixed(2),
      status: "Verified",
      updatedAt: new Date(),
    })
    .where(eq(cashCollections.id, collectionId))
    .returning();

  return {
    ...updated,
    openingBalance: Number(updated.openingBalance) || 0,
    cashCollected: Number(updated.cashCollected) || 0,
    closingBalance: Number(updated.closingBalance) || 0,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

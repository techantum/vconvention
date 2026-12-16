import { and, desc, eq, inArray } from "drizzle-orm";
import { headers } from "next/headers";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { user } from "@/lib/db/auth-schema";
import { db } from "@/lib/db/client";
import { auditLogs, hotels } from "@/lib/db/domain-schema";
import { hasGlobalPermission, hotelIdsForPermission } from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import { loadAccessContext } from "@/server/services/access-service";
import { ReservationPageShell } from "../reservation-page-shell";
import { AuditLogsClient, type AuditLogRow } from "./audit-logs-client";

export const instant = false;

async function AuditLogsData({ selectedUserId }: { selectedUserId?: string }) {
  const session = await requireSession(await headers());
  const access = await loadAccessContext(session.user.id);
  if (!access || access.accountStatus !== "active") {
    throw new AppError(403, "FORBIDDEN", "An active account is required.");
  }

  const canViewAll = hasGlobalPermission(access, "audit_logs.view");
  const scopedHotels = hotelIdsForPermission(access, "audit_logs.view");
  if (!canViewAll && Array.isArray(scopedHotels) && scopedHotels.length === 0) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to view audit logs.");
  }

  const conditions = [];
  if (selectedUserId) {
    conditions.push(eq(auditLogs.userId, selectedUserId));
  }
  if (!canViewAll && scopedHotels !== "all") {
    conditions.push(inArray(auditLogs.hotelId, scopedHotels));
  }

  const rows = await db
    .select({
      id: auditLogs.id,
      userId: auditLogs.userId,
      userName: user.name,
      userEmail: user.email,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      hotelId: auditLogs.hotelId,
      hotelName: hotels.name,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .leftJoin(user, eq(auditLogs.userId, user.id))
    .leftJoin(hotels, eq(auditLogs.hotelId, hotels.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(auditLogs.createdAt))
    .limit(150);

  const visibleRows =
    canViewAll || scopedHotels === "all"
      ? rows
      : rows.filter((row) => row.hotelId !== null && scopedHotels.includes(row.hotelId));

  const selectedUserLabel =
    selectedUserId && visibleRows[0]?.userName
      ? `${visibleRows[0].userName} (${visibleRows[0].userEmail ?? selectedUserId})`
      : selectedUserId;

  const formatter = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  const serializedRows: AuditLogRow[] = visibleRows.map((row) => ({
    id: row.id,
    userId: row.userId,
    userName: row.userName,
    userEmail: row.userEmail,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    hotelId: row.hotelId,
    hotelName: row.hotelName,
    createdAtIso: row.createdAt.toISOString(),
    formattedTime: formatter.format(row.createdAt),
  }));

  return (
    <AuditLogsClient
      rows={serializedRows}
      selectedUserId={selectedUserId}
      selectedUserLabel={selectedUserLabel}
    />
  );
}

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ userId?: string }>;
}) {
  const params = await searchParams;
  return (
    <ReservationPageShell activeHref="/dashboard/audit-logs">
      <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading audit logs...</div>}>
        <AuditLogsData selectedUserId={params.userId} />
      </Suspense>
    </ReservationPageShell>
  );
}

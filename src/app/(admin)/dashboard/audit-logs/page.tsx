import { and, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { user } from "@/lib/db/auth-schema";
import { db } from "@/lib/db/client";
import { auditLogs, hotels } from "@/lib/db/domain-schema";
import { hasGlobalPermission, hotelIdsForPermission } from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import { loadAccessContext } from "@/server/services/access-service";
import { ReservationPageShell } from "../reservation-page-shell";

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
      : rows.filter((row) => !row.hotelId || scopedHotels.includes(row.hotelId));

  const selectedUserLabel =
    selectedUserId && visibleRows[0]?.userName
      ? `${visibleRows[0].userName} (${visibleRows[0].userEmail ?? selectedUserId})`
      : selectedUserId;

  return (
    <main className="flex-1 min-w-0 bg-surface p-gutter-xl">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-gutter-xl">
        <header className="flex flex-col gap-gutter-md sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-title text-page-title text-on-surface">
              {selectedUserId ? "User Activity History" : "Audit Logs"}
            </h1>
            <p className="mt-1 font-body text-body-md text-on-surface-muted">
              {selectedUserLabel
                ? `Showing activity and sign-in history for ${selectedUserLabel}.`
                : "Live user activity, sign-in history, and role/permission audit trail."}
            </p>
          </div>
          {selectedUserId ? (
            <Link
              href="/dashboard/audit-logs"
              className="inline-flex h-10 items-center rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface hover:bg-surface-muted"
            >
              Show All Activity
            </Link>
          ) : null}
        </header>
        <section className="overflow-hidden rounded-card border border-border bg-surface-card">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="bg-surface text-xs text-on-surface-muted">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Timestamp</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">User</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Action</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Entity</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Hotel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleRows.length ? (
                  visibleRows.map((row) => (
                    <tr key={row.id} className="text-sm">
                      <td className="whitespace-nowrap px-4 py-3 text-on-surface-muted">
                        {new Intl.DateTimeFormat("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "Asia/Kolkata",
                        }).format(row.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-on-surface">
                        {row.userId ? (
                          <Link
                            href={`/dashboard/audit-logs?userId=${encodeURIComponent(row.userId)}`}
                            className="font-medium text-primary hover:underline"
                          >
                            {row.userName ?? row.userEmail ?? row.userId.slice(0, 8)}
                          </Link>
                        ) : (
                          <span className="text-on-surface-muted">System</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-on-surface">
                        {row.action}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-on-surface-muted">
                        {row.entityType}
                        {row.entityId ? ` (${row.entityId.slice(0, 8)}…)` : ""}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-on-surface-muted">
                        {row.hotelName ?? "Global"}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-on-surface-muted">
                      No audit log entries recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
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

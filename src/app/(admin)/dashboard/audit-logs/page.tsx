import { desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { auditLogs, hotels } from "@/lib/db/domain-schema";
import { hasGlobalPermission, hotelIdsForPermission } from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import { loadAccessContext } from "@/server/services/access-service";
import { ReservationPageShell } from "../reservation-page-shell";

export const instant = false;

async function AuditLogsData() {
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

  const rows = await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      hotelId: auditLogs.hotelId,
      hotelName: hotels.name,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .leftJoin(hotels, eq(auditLogs.hotelId, hotels.id))
    .orderBy(desc(auditLogs.createdAt))
    .limit(100);

  const visibleRows =
    canViewAll || scopedHotels === "all"
      ? rows
      : rows.filter((row) => !row.hotelId || scopedHotels.includes(row.hotelId));

  return (
    <main className="flex-1 min-w-0 bg-surface p-gutter-xl">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-gutter-xl">
        <header>
          <h1 className="font-title text-page-title text-on-surface">Audit Logs</h1>
          <p className="mt-1 font-body text-body-md text-on-surface-muted">
            Live system activity and security audit trail.
          </p>
        </header>
        <section className="overflow-hidden rounded-card border border-border bg-surface-card">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="bg-surface text-xs text-on-surface-muted">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Timestamp</th>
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
                    <td colSpan={4} className="px-4 py-8 text-center text-sm text-on-surface-muted">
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

export default function AuditLogsPage() {
  return (
    <ReservationPageShell activeHref="/dashboard/audit-logs">
      <Suspense fallback={<div className="p-gutter-xl text-sm text-on-surface-muted">Loading audit logs...</div>}>
        <AuditLogsData />
      </Suspense>
    </ReservationPageShell>
  );
}

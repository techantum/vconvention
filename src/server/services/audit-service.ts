import { db } from "@/lib/db/client";
import { auditLogs } from "@/lib/db/domain-schema";
import { sanitizeMetadata } from "@/lib/utils/redact";

type AuditLogInput = {
  userId?: string | null;
  hotelId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  createdAt?: Date;
};

export async function writeAuditLog(input: AuditLogInput) {
  await db.insert(auditLogs).values({
    userId: input.userId ?? null,
    hotelId: input.hotelId ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    metadata: sanitizeMetadata(input.metadata),
    ...(input.createdAt ? { createdAt: input.createdAt } : {}),
  });
}

import { withDbRetry } from "@/lib/db/client";
import {
  accessContextFromRows,
  toPublicAccess,
  type AccessContext,
} from "@/lib/permissions/access";
import { findAccessRows } from "@/server/repositories/access-repository";

export { toPublicAccess };

const inFlightAccessLoads = new Map<string, Promise<AccessContext | null>>();

export async function loadAccessContext(userId: string): Promise<AccessContext | null> {
  const existing = inFlightAccessLoads.get(userId);
  if (existing) {
    return existing;
  }

  const promise = withDbRetry(() => findAccessRows(userId))
    .then((rows) => accessContextFromRows(userId, rows))
    .finally(() => {
      inFlightAccessLoads.delete(userId);
    });

  inFlightAccessLoads.set(userId, promise);
  return promise;
}

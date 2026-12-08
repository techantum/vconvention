import {
  accessContextFromRows,
  toPublicAccess,
  type AccessContext,
} from "@/lib/permissions/access";
import { findAccessRows } from "@/server/repositories/access-repository";

export { toPublicAccess };

export async function loadAccessContext(userId: string): Promise<AccessContext | null> {
  const rows = await findAccessRows(userId);
  return accessContextFromRows(userId, rows);
}

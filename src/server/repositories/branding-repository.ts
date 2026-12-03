import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { brandingSettings } from "@/lib/db/domain-schema";

export const BRANDING_ROW_ID = "default";

export async function findBrandingSettings() {
  const [row] = await db
    .select()
    .from(brandingSettings)
    .where(eq(brandingSettings.id, BRANDING_ROW_ID))
    .limit(1);
  return row ?? null;
}

export async function ensureBrandingSettings() {
  const existing = await findBrandingSettings();
  if (existing) return existing;

  const [created] = await db
    .insert(brandingSettings)
    .values({ id: BRANDING_ROW_ID })
    .onConflictDoNothing({ target: brandingSettings.id })
    .returning();

  if (created) return created;
  const again = await findBrandingSettings();
  if (!again) throw new Error("Failed to initialise branding settings.");
  return again;
}

export async function updateBrandingSettings(
  values: Partial<typeof brandingSettings.$inferInsert>,
) {
  const [row] = await db
    .update(brandingSettings)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(brandingSettings.id, BRANDING_ROW_ID))
    .returning();
  return row ?? null;
}

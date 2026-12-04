import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { hasGlobalPermission } from "@/lib/permissions/access";
import { DEFAULT_BRANDING_THEME, type BrandingTheme } from "@/lib/branding/theme";
import { AppError } from "@/lib/utils/api";
import { sanitizeErrorMessage } from "@/lib/utils/redact";
import type { BrandingUpdateInput } from "@/lib/validations/branding";
import {
  ensureBrandingSettings,
  findBrandingSettings,
  updateBrandingSettings,
} from "@/server/repositories/branding-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";

const LOGO_DIR = path.join(process.cwd(), "public", "uploads", "branding");
const BRANDING_CACHE_TTL_MS = 60_000;
type BrandingRow = Awaited<ReturnType<typeof ensureBrandingSettings>>;
let cachedBranding: { value: BrandingRow; expiresAt: number } | null = null;

function setBrandingCache(value: BrandingRow) {
  cachedBranding = { value, expiresAt: Date.now() + BRANDING_CACHE_TTL_MS };
  return value;
}

const ALLOWED_LOGO_TYPES = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
  ["image/svg+xml", "svg"],
]);
const ALLOWED_FAVICON_TYPES = new Map([
  ["image/x-icon", "ico"],
  ["image/vnd.microsoft.icon", "ico"],
  ["image/png", "png"],
  ["image/svg+xml", "svg"],
  ["image/webp", "webp"],
  ["image/jpeg", "jpg"],
]);

export async function getBrandingSettings() {
  return ensureBrandingSettings();
}

export async function requireBrandingPermission(
  userId: string,
  permission: "branding.view" | "branding.update",
) {
  const access = await loadAccessContext(userId);
  if (!access || !hasGlobalPermission(access, permission)) {
    throw new AppError(403, "FORBIDDEN", "Branding settings require Super Admin access.");
  }
  return access;
}

export async function saveBrandingSettings(userId: string, input: BrandingUpdateInput) {
  await requireBrandingPermission(userId, "branding.update");
  await ensureBrandingSettings();

  const updated = await updateBrandingSettings({
    companyName: input.companyName,
    contactEmail: input.contactEmail ?? null,
    contactPhone: input.contactPhone ?? null,
    contactAddress: input.contactAddress ?? null,
    websiteUrl: input.websiteUrl ?? null,
    facebookUrl: input.facebookUrl ?? null,
    instagramUrl: input.instagramUrl ?? null,
    twitterUrl: input.twitterUrl ?? null,
    linkedinUrl: input.linkedinUrl ?? null,
    youtubeUrl: input.youtubeUrl ?? null,
    primaryButtonColor: input.primaryButtonColor,
    primaryButtonTextColor: input.primaryButtonTextColor,
    secondaryButtonColor: input.secondaryButtonColor,
    secondaryButtonTextColor: input.secondaryButtonTextColor,
    activeStatusColor: input.activeStatusColor,
    hoverColor: input.hoverColor,
    fontFamily: input.fontFamily,
    paragraphSize: input.paragraphSize,
    h1Size: input.h1Size,
    h2Size: input.h2Size,
    h3Size: input.h3Size,
    h4Size: input.h4Size,
    h5Size: input.h5Size,
    h6Size: input.h6Size,
  });

  if (!updated)
    throw new AppError(500, "BRANDING_SAVE_FAILED", "Could not save branding settings.");
  setBrandingCache(updated);

  await writeAuditLog({
    userId,
    action: "branding.updated",
    entityType: "branding_settings",
    entityId: updated.id,
    metadata: { companyName: updated.companyName },
  });

  return updated;
}

export async function saveBrandingLogo(userId: string, file: File) {
  await requireBrandingPermission(userId, "branding.update");
  await ensureBrandingSettings();

  const extension = ALLOWED_LOGO_TYPES.get(file.type);
  if (!extension) {
    throw new AppError(400, "INVALID_LOGO_TYPE", "Logo must be PNG, JPG, WEBP, or SVG.");
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new AppError(400, "LOGO_TOO_LARGE", "Logo must be 2MB or smaller.");
  }

  await mkdir(LOGO_DIR, { recursive: true });
  const filename = `logo-${Date.now()}.${extension}`;
  const absolute = path.join(LOGO_DIR, filename);
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(absolute, buffer);

  const logoUrl = `/uploads/branding/${filename}`;
  const updated = await updateBrandingSettings({ logoUrl });
  if (!updated) throw new AppError(500, "BRANDING_SAVE_FAILED", "Could not save logo.");
  setBrandingCache(updated);

  await writeAuditLog({
    userId,
    action: "branding.logo_uploaded",
    entityType: "branding_settings",
    entityId: updated.id,
    metadata: { logoUrl },
  });

  return updated;
}

export async function saveBrandingFavicon(userId: string, file: File) {
  await requireBrandingPermission(userId, "branding.update");
  await ensureBrandingSettings();

  let extension = ALLOWED_FAVICON_TYPES.get(file.type);
  if (!extension && file.name.toLowerCase().endsWith(".ico")) {
    extension = "ico";
  }
  if (!extension) {
    throw new AppError(400, "INVALID_FAVICON_TYPE", "Favicon must be ICO, PNG, SVG, WEBP, or JPG.");
  }
  if (file.size > 1 * 1024 * 1024) {
    throw new AppError(400, "FAVICON_TOO_LARGE", "Favicon must be 1MB or smaller.");
  }

  await mkdir(LOGO_DIR, { recursive: true });
  const filename = `favicon-${Date.now()}.${extension}`;
  const absolute = path.join(LOGO_DIR, filename);
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(absolute, buffer);

  const faviconUrl = `/uploads/branding/${filename}`;
  const updated = await updateBrandingSettings({ faviconUrl });
  if (!updated) throw new AppError(500, "BRANDING_SAVE_FAILED", "Could not save favicon.");
  setBrandingCache(updated);

  await writeAuditLog({
    userId,
    action: "branding.favicon_uploaded",
    entityType: "branding_settings",
    entityId: updated.id,
    metadata: { faviconUrl },
  });

  return updated;
}

export async function getBrandingForTheme() {
  if (cachedBranding && cachedBranding.expiresAt > Date.now()) {
    return cachedBranding.value;
  }
  const value = (await findBrandingSettings()) ?? (await ensureBrandingSettings());
  return setBrandingCache(value);
}

export async function getBrandingForThemeOrDefault(): Promise<BrandingTheme> {
  try {
    return await getBrandingForTheme();
  } catch (error) {
    console.error(
      "Branding theme lookup failed; rendering with the default theme.",
      sanitizeErrorMessage(error),
    );
    return DEFAULT_BRANDING_THEME;
  }
}

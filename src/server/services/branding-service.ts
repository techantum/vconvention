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

const ALLOWED_LOGO_TYPES = new Map([
  ["image/png", "image/png"],
  ["image/jpeg", "image/jpeg"],
  ["image/webp", "image/webp"],
  ["image/svg+xml", "image/svg+xml"],
]);
const ALLOWED_FAVICON_TYPES = new Map([
  ["image/x-icon", "image/x-icon"],
  ["image/vnd.microsoft.icon", "image/x-icon"],
  ["image/png", "image/png"],
  ["image/svg+xml", "image/svg+xml"],
  ["image/webp", "image/webp"],
  ["image/jpeg", "image/jpeg"],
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

  const mimeType = ALLOWED_LOGO_TYPES.get(file.type);
  if (!mimeType) {
    throw new AppError(400, "INVALID_LOGO_TYPE", "Logo must be PNG, JPG, WEBP, or SVG.");
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new AppError(400, "LOGO_TOO_LARGE", "Logo must be 2MB or smaller.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const logoUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
  const updated = await updateBrandingSettings({ logoUrl });
  if (!updated) throw new AppError(500, "BRANDING_SAVE_FAILED", "Could not save logo.");

  await writeAuditLog({
    userId,
    action: "branding.logo_uploaded",
    entityType: "branding_settings",
    entityId: updated.id,
    metadata: { fileName: file.name, mimeType, bytes: buffer.length },
  });

  return updated;
}

export async function saveBrandingFavicon(userId: string, file: File) {
  await requireBrandingPermission(userId, "branding.update");
  await ensureBrandingSettings();

  let mimeType = ALLOWED_FAVICON_TYPES.get(file.type);
  if (!mimeType && file.name.toLowerCase().endsWith(".ico")) {
    mimeType = "image/x-icon";
  }
  if (!mimeType) {
    throw new AppError(400, "INVALID_FAVICON_TYPE", "Favicon must be ICO, PNG, SVG, WEBP, or JPG.");
  }
  if (file.size > 1 * 1024 * 1024) {
    throw new AppError(400, "FAVICON_TOO_LARGE", "Favicon must be 1MB or smaller.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const faviconUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
  const updated = await updateBrandingSettings({ faviconUrl });
  if (!updated) throw new AppError(500, "BRANDING_SAVE_FAILED", "Could not save favicon.");

  await writeAuditLog({
    userId,
    action: "branding.favicon_uploaded",
    entityType: "branding_settings",
    entityId: updated.id,
    metadata: { fileName: file.name, mimeType, bytes: buffer.length },
  });

  return updated;
}

export async function getBrandingForTheme() {
  return (await findBrandingSettings()) ?? (await ensureBrandingSettings());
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

import { beforeEach, describe, expect, it, vi } from "vitest";

const { findBrandingSettings, ensureBrandingSettings } = vi.hoisted(() => ({
  findBrandingSettings: vi.fn(),
  ensureBrandingSettings: vi.fn(),
}));

vi.mock("@/server/repositories/branding-repository", () => ({
  findBrandingSettings,
  ensureBrandingSettings,
  updateBrandingSettings: vi.fn(),
}));

import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { getBrandingForThemeOrDefault } from "@/server/services/branding-service";

describe("branding theme fallback", () => {
  beforeEach(() => {
    findBrandingSettings.mockReset();
    ensureBrandingSettings.mockReset();
  });

  it("uses the default theme and logs when the branding lookup fails", async () => {
    const error = new Error("branding settings table is unavailable");
    findBrandingSettings.mockRejectedValue(error);
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(getBrandingForThemeOrDefault()).resolves.toEqual(DEFAULT_BRANDING_THEME);
    expect(logError).toHaveBeenCalledWith(
      "Branding theme lookup failed; rendering with the default theme.",
      error.message,
    );
    expect(ensureBrandingSettings).not.toHaveBeenCalled();

    logError.mockRestore();
  });
});

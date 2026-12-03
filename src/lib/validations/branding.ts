import { z } from "zod";

const optionalUrl = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  },
  z.url().optional(),
);

const optionalText = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  },
  z.string().max(500).optional(),
);

const hexColor = z
  .string()
  .trim()
  .regex(/^#([0-9A-Fa-f]{6})$/, "Use a hex color like #4F46E5");

const cssSize = z
  .string()
  .trim()
  .regex(/^\d+(\.\d+)?px$/, "Use a pixel size like 14px");

const optionalPhone = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  },
  z
    .string()
    .regex(/^\+\d{1,4}\d{10}$/, "Enter a country code and a 10-digit phone number (e.g., +919876543210).")
    .optional(),
);

export const brandingUpdateSchema = z.object({
  companyName: z.string().trim().min(1, "Company name is required.").max(120),
  contactEmail: z.preprocess(
    (value) => {
      if (typeof value !== "string") return value;
      const trimmed = value.trim();
      return trimmed.length === 0 ? undefined : trimmed;
    },
    z.email("Enter a valid email address.").optional(),
  ),
  contactPhone: optionalPhone,
  contactAddress: optionalText,
  websiteUrl: optionalUrl,
  facebookUrl: optionalUrl,
  instagramUrl: optionalUrl,
  twitterUrl: optionalUrl,
  linkedinUrl: optionalUrl,
  youtubeUrl: optionalUrl,
  primaryButtonColor: hexColor,
  primaryButtonTextColor: hexColor,
  secondaryButtonColor: hexColor,
  secondaryButtonTextColor: hexColor,
  activeStatusColor: hexColor,
  hoverColor: hexColor,
  fontFamily: z.string().trim().min(1).max(80),
  paragraphSize: cssSize,
  h1Size: cssSize,
  h2Size: cssSize,
  h3Size: cssSize,
  h4Size: cssSize,
  h5Size: cssSize,
  h6Size: cssSize,
});

export type BrandingUpdateInput = z.infer<typeof brandingUpdateSchema>;

import { z } from "zod";
import { isValidPhoneString, parsePhoneString } from "@/lib/utils/phone";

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
    .refine(
      (value) => value.startsWith("+") && isValidPhoneString(value, { allowLandline: true }),
      "Enter a valid mobile number",
    )
    .transform((value) => parsePhoneString(value, { allowLandline: true })?.normalized ?? value)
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

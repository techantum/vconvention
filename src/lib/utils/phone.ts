import { COUNTRY_CODES, type CountryCode } from "@/lib/constants/country-codes";

export type CountryPhoneOption = {
  code: string;
  iso: string;
  name: string;
  label: string;
};

export type SplitPhoneNumber = {
  countryCode: string;
  nationalNumber: string;
};

export type ParsedPhoneResult = {
  countryCode: string;
  nationalNumber: string;
  normalized: string;
};

const SHARED_CODE_LABELS: Record<string, { iso: string; name: string }> = {
  "+1": { iso: "US", name: "United States / Canada" },
  "+7": { iso: "RU", name: "Russia / Kazakhstan" },
};

function buildUniqueCountryPhoneOptions(): CountryPhoneOption[] {
  const byCode = new Map<string, CountryPhoneOption>();
  for (const entry of COUNTRY_CODES) {
    if (byCode.has(entry.code)) continue;
    const override = SHARED_CODE_LABELS[entry.code];
    const iso = override?.iso ?? entry.iso;
    const name = override?.name ?? entry.name;
    byCode.set(entry.code, {
      code: entry.code,
      iso,
      name,
      label: `${entry.code} (${iso}) ${name}`,
    });
  }

  const india = byCode.get("+91");
  const rest = Array.from(byCode.values())
    .filter((opt) => opt.code !== "+91")
    .sort((a, b) => a.name.localeCompare(b.name));

  return india ? [india, ...rest] : rest;
}

export const COUNTRY_PHONE_OPTIONS: readonly CountryPhoneOption[] =
  buildUniqueCountryPhoneOptions();

const SORTED_COUNTRY_CODES_BY_LENGTH: readonly CountryCode[] = [...COUNTRY_CODES].sort(
  (a, b) => b.code.length - a.code.length,
);

export function maxNationalDigitsForCountry(countryCode: string): number {
  if (countryCode === "+91") return 10;
  const codeDigits = countryCode.replace(/\D/g, "").length;
  return Math.max(7, Math.min(14, 15 - codeDigits));
}

export function sanitizeNationalPhoneInput(raw: string, countryCode: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.slice(0, maxNationalDigitsForCountry(countryCode));
}

export function splitPhoneNumber(
  raw: string | null | undefined,
  defaultCode = "+91",
): SplitPhoneNumber {
  if (!raw || !raw.trim()) {
    return { countryCode: defaultCode, nationalNumber: "" };
  }

  const compact = raw.trim().replace(/[\s()-]/g, "");
  if (compact.startsWith("+")) {
    for (const item of SORTED_COUNTRY_CODES_BY_LENGTH) {
      if (compact.startsWith(item.code)) {
        const rest = compact.slice(item.code.length).replace(/\D/g, "");
        return {
          countryCode: item.code,
          nationalNumber: rest.slice(0, maxNationalDigitsForCountry(item.code)),
        };
      }
    }
    const generic = compact.match(/^(\+\d{1,4})(\d*)$/);
    if (generic) {
      const code = generic[1]!;
      return {
        countryCode: code,
        nationalNumber: (generic[2] ?? "").replace(/\D/g, "").slice(0, 14),
      };
    }
  }

  const digits = compact.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return { countryCode: "+91", nationalNumber: digits.slice(2) };
  }
  return {
    countryCode: defaultCode,
    nationalNumber: digits.slice(0, maxNationalDigitsForCountry(defaultCode)),
  };
}

export function formatPhoneValue(countryCode: string, nationalNumber: string): string {
  const digits = nationalNumber.replace(/\D/g, "");
  if (!digits) return "";
  return `${countryCode}${digits}`;
}

export function validateNationalMobile(
  countryCode: string,
  nationalNumber: string,
  options?: {
    required?: boolean;
    requiredMessage?: string;
    invalidMessage?: string;
    allowLandline?: boolean;
  },
): string | null {
  const digits = nationalNumber.replace(/\D/g, "");
  if (!digits) {
    return options?.required ? (options.requiredMessage ?? "Mobile number is required.") : null;
  }

  const invalidMsg = options?.invalidMessage ?? "Enter a valid mobile number";
  if (countryCode === "+91") {
    if (options?.allowLandline) {
      return /^\d{10,11}$/.test(digits) ? null : invalidMsg;
    }
    return /^[6-9]\d{9}$/.test(digits) ? null : invalidMsg;
  }

  const countryDigits = countryCode.replace(/\D/g, "");
  const totalDigits = countryDigits.length + digits.length;
  const minNational = options?.allowLandline ? 6 : 6;
  const maxNational = maxNationalDigitsForCountry(countryCode);

  if (
    digits.length < minNational ||
    digits.length > maxNational ||
    totalDigits < 7 ||
    totalDigits > 15 ||
    /^0+$/.test(digits)
  ) {
    return invalidMsg;
  }

  return null;
}

export function parsePhoneString(
  raw: string,
  options?: { allowLandline?: boolean },
): ParsedPhoneResult | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\+?[\d\s()-]+$/.test(trimmed)) return null;

  const compact = trimmed.replace(/[\s()-]/g, "");
  if (compact.startsWith("+")) {
    const matchedCode = SORTED_COUNTRY_CODES_BY_LENGTH.find((item) =>
      compact.startsWith(item.code),
    );
    let countryCode = "";
    let nationalNumber = "";
    if (matchedCode) {
      countryCode = matchedCode.code;
      nationalNumber = compact.slice(matchedCode.code.length);
    } else {
      const generic = compact.match(/^(\+\d{1,4})(\d+)$/);
      if (!generic) return null;
      countryCode = generic[1]!;
      nationalNumber = generic[2]!;
    }
    if (!/^\d+$/.test(nationalNumber)) return null;
    if (validateNationalMobile(countryCode, nationalNumber, { allowLandline: options?.allowLandline })) {
      return null;
    }
    return {
      countryCode,
      nationalNumber,
      normalized: `${countryCode}${nationalNumber}`,
    };
  }

  // Legacy input without "+" prefix defaults to India (+91)
  if (!/^\d+$/.test(compact)) return null;
  if (options?.allowLandline) {
    if (compact.length < 10 || compact.length > 15) return null;
    return {
      countryCode: "+91",
      nationalNumber: compact,
      normalized: compact,
    };
  }
  if (!/^[6-9]\d{9}$/.test(compact)) return null;
  return {
    countryCode: "+91",
    nationalNumber: compact,
    normalized: compact,
  };
}

export function isValidPhoneString(
  raw: string,
  options?: { allowLandline?: boolean },
): boolean {
  return parsePhoneString(raw, options) !== null;
}

export function normalizePhoneForKey(raw: string): string {
  const compact = raw.trim().replace(/[\s()-]/g, "");
  if (!compact) return "";
  if (compact.startsWith("+91") && /^\d{10}$/.test(compact.slice(3))) {
    return compact.slice(3);
  }
  if (compact.startsWith("+")) {
    return compact;
  }
  return compact.replace(/\D/g, "");
}

export function phoneLookupVariants(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const compact = trimmed.replace(/[\s()-]/g, "");
  const variants = new Set<string>([trimmed, compact]);
  if (compact.startsWith("+91")) {
    const ten = compact.slice(3);
    if (/^\d{10}$/.test(ten)) {
      variants.add(ten);
      variants.add(`+91${ten}`);
    }
  } else if (/^[6-9]\d{9}$/.test(compact)) {
    variants.add(compact);
    variants.add(`+91${compact}`);
  }
  return Array.from(variants).filter(Boolean);
}

export function phonesMatch(a: string, b: string): boolean {
  const normA = normalizePhoneForKey(a);
  const normB = normalizePhoneForKey(b);
  return normA.length > 0 && normA === normB;
}

export function formatPhoneDisplay(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "—";
  const { countryCode, nationalNumber } = splitPhoneNumber(trimmed);
  if (!nationalNumber) return trimmed;
  if (countryCode === "+91" && nationalNumber.length === 10) {
    return `+91 ${nationalNumber.slice(0, 5)} ${nationalNumber.slice(5)}`;
  }
  return `${countryCode} ${nationalNumber}`;
}

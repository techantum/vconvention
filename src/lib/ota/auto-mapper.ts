export type LocalCategoryCandidate = {
  id: string;
  name: string;
  code: string;
};

export type LocalRatePlanCandidate = {
  id: string;
  roomCategoryId: string;
  planName: string;
  defaultMealPlan: string;
};

const STOP_WORDS = new Set([
  "room",
  "rooms",
  "category",
  "type",
  "bed",
  "with",
  "and",
  "the",
  "a",
  "an",
  "only",
  "non",
  "ac",
  "nonac",
  "view",
]);

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

/**
 * Scores and finds the best matching local room category for an external OTA
 * room type name or code. Returns null when no confident match exists.
 */
export function matchRoomCategoryByName(
  externalName: string | null | undefined,
  categories: readonly LocalCategoryCandidate[],
): { category: LocalCategoryCandidate; confidence: "exact" | "substring" | "token" } | null {
  if (!externalName || categories.length === 0) return null;

  const normExt = normalizeText(externalName);
  if (!normExt) return null;
  const compactExt = normExt.replace(/\s+/g, "");

  // 1. Exact name or code match
  for (const cat of categories) {
    const normName = normalizeText(cat.name);
    const normCode = normalizeText(cat.code);
    if (
      normExt === normName ||
      normExt === normCode ||
      compactExt === normCode.replace(/\s+/g, "")
    ) {
      return { category: cat, confidence: "exact" };
    }
  }

  // 2. Substring match (e.g. "Executive Pool Suite" contains "Suite")
  let bestSubstring: { category: LocalCategoryCandidate; len: number } | null = null;
  for (const cat of categories) {
    const normName = normalizeText(cat.name);
    if (normName.length >= 3 && (normExt.includes(normName) || normName.includes(normExt))) {
      if (!bestSubstring || normName.length > bestSubstring.len) {
        bestSubstring = { category: cat, len: normName.length };
      }
    }
  }
  if (bestSubstring) {
    return { category: bestSubstring.category, confidence: "substring" };
  }

  // 3. Token overlap match (excluding generic stop words)
  const extTokens = new Set(tokenize(externalName));
  if (extTokens.size === 0) return null;

  let bestTokenMatch: { category: LocalCategoryCandidate; score: number } | null = null;
  for (const cat of categories) {
    const catTokens = tokenize(cat.name);
    if (catTokens.length === 0) continue;
    let overlap = 0;
    for (const token of catTokens) {
      if (extTokens.has(token)) overlap += 1;
    }
    if (overlap > 0) {
      const score = overlap / Math.max(catTokens.length, 1);
      if (!bestTokenMatch || score > bestTokenMatch.score) {
        bestTokenMatch = { category: cat, score };
      }
    }
  }

  if (bestTokenMatch && bestTokenMatch.score >= 0.5) {
    return { category: bestTokenMatch.category, confidence: "token" };
  }

  return null;
}

function inferMealPlanHint(externalRatePlanName: string): "cp" | "ep" | "map" | null {
  const lower = externalRatePlanName.toLowerCase();
  if (lower.includes("half board") || /\bmap\b/.test(lower) || lower.includes("dinner")) {
    return "map";
  }
  if (lower.includes("breakfast") || /\bcp\b/.test(lower) || /\bbb\b/.test(lower)) {
    return "cp";
  }
  if (lower.includes("room only") || /\bep\b/.test(lower) || /\bro\b/.test(lower)) {
    return "ep";
  }
  return null;
}

/**
 * Picks the best active local rate plan for a matched room category based on
 * external rate plan name / meal plan hints, falling back to the first active plan.
 */
export function matchRatePlanForCategory(
  roomCategoryId: string,
  externalRatePlanName: string | null | undefined,
  ratePlans: readonly LocalRatePlanCandidate[],
): LocalRatePlanCandidate | null {
  const candidates = ratePlans.filter((p) => p.roomCategoryId === roomCategoryId);
  if (candidates.length === 0) return null;
  if (!externalRatePlanName) return candidates[0];

  const normExt = normalizeText(externalRatePlanName);
  const exact = candidates.find((p) => normalizeText(p.planName) === normExt);
  if (exact) return exact;

  const mealHint = inferMealPlanHint(externalRatePlanName);
  if (mealHint) {
    const mealMatch = candidates.find(
      (p) => p.defaultMealPlan.toLowerCase() === mealHint,
    );
    if (mealMatch) return mealMatch;
  }

  return candidates[0];
}

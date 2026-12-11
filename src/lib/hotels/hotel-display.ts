export function displayHotelName(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return "VConvention";
  if (trimmed.toLowerCase() === "vconvention sample hotel") return "VConvention";
  return trimmed;
}

export function pickDefaultVConventionHotelId<
  T extends { id: string; name: string; code?: string | null },
>(hotels: readonly T[]): string {
  const match = hotels.find((h) => {
    const compact = h.name.toLowerCase().replace(/\s+/g, "");
    const code = (h.code ?? "").toLowerCase();
    return compact.includes("vconvention") || code === "vch-demo";
  });
  return match?.id ?? hotels[0]?.id ?? "";
}

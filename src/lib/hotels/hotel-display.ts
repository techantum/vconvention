export function displayHotelName(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return "VConvention";
  if (trimmed.toLowerCase() === "vconvention sample hotel") return "VConvention";
  return trimmed;
}

export function pickDefaultVConventionHotelId<
  T extends { id: string; name: string; code?: string | null },
>(hotels: readonly T[]): string {
  const exactMatch = hotels.find((h) => {
    const compact = h.name.toLowerCase().replace(/\s+/g, "");
    const code = (h.code ?? "").toLowerCase();
    return compact === "vconvention" || compact === "vconventionsamplehotel" || code === "vch-demo";
  });
  if (exactMatch) return exactMatch.id;

  const partialMatch = hotels.find((h) =>
    h.name.toLowerCase().replace(/\s+/g, "").includes("vconvention"),
  );
  return partialMatch?.id ?? hotels[0]?.id ?? "";
}

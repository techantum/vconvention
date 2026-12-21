export function displayHotelName(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return "Hotel";
  return trimmed;
}

export function pickDefaultVConventionHotelId<
  T extends { id: string; name: string; code?: string | null },
>(hotels: readonly T[]): string {
  return hotels[0]?.id ?? "";
}

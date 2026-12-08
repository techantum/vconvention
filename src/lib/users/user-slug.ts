export type UserSlugSource = {
  id: string;
  name: string;
};

function baseUserSlug(name: string) {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug || "user";
}

export function createUserSlugMap(users: readonly UserSlugSource[]) {
  const baseSlugs = users.map((entry) => baseUserSlug(entry.name));
  const baseSlugCounts = new Map<string, number>();
  for (const slug of baseSlugs) {
    baseSlugCounts.set(slug, (baseSlugCounts.get(slug) ?? 0) + 1);
  }

  const suffixLengths = users.map((entry, index) =>
    (baseSlugCounts.get(baseSlugs[index]) ?? 0) > 1
      ? Math.min(6, entry.id.replace(/[^a-z0-9]/gi, "").length)
      : 0,
  );
  let slugs: string[] = [];

  while (true) {
    slugs = users.map((entry, index) => {
      const suffixLength = suffixLengths[index];
      if (!suffixLength) return baseSlugs[index];

      const idSuffix = entry.id.replace(/[^a-z0-9]/gi, "").slice(0, suffixLength).toLowerCase();
      return `${baseSlugs[index]}-${idSuffix}`;
    });

    const indexesBySlug = new Map<string, number[]>();
    slugs.forEach((slug, index) => {
      const indexes = indexesBySlug.get(slug) ?? [];
      indexes.push(index);
      indexesBySlug.set(slug, indexes);
    });

    const collisions = [...indexesBySlug.values()].filter((indexes) => indexes.length > 1);
    if (collisions.length === 0) break;

    for (const indexes of collisions) {
      for (const index of indexes) {
        const idLength = users[index].id.replace(/[^a-z0-9]/gi, "").length;
        const currentLength = suffixLengths[index];
        suffixLengths[index] = Math.min(currentLength ? currentLength + 2 : 6, idLength);
      }
    }
  }

  return new Map(users.map((entry, index) => [entry.id, slugs[index]]));
}

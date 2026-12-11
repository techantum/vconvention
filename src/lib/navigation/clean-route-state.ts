"use client";

export type RouteStatePayload = Record<string, string | undefined | null>;

export function setRouteState(key: string, value: RouteStatePayload): void {
  if (typeof window === "undefined") return;
  const cleaned: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === "string" && v.length > 0) {
      cleaned[k] = v;
    }
  }
  const serialized = JSON.stringify(cleaned);
  try {
    window.sessionStorage.setItem(`vc_route_${key}`, serialized);
  } catch {
    // Ignore storage quota errors
  }
  try {
    document.cookie = `vc_route_${key}=${encodeURIComponent(serialized)}; path=/; SameSite=Lax`;
  } catch {
    // Ignore cookie write errors
  }
}

export function getRouteState<T extends Record<string, string | undefined>>(key: string): Partial<T> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(`vc_route_${key}`);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object") {
        return parsed as Partial<T>;
      }
    }
  } catch {
    // Ignore parse errors
  }
  try {
    const prefix = `vc_route_${key}=`;
    const match = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(prefix));
    if (match) {
      const parsed = JSON.parse(decodeURIComponent(match.slice(prefix.length))) as unknown;
      if (parsed && typeof parsed === "object") {
        return parsed as Partial<T>;
      }
    }
  } catch {
    // Ignore cookie parse errors
  }
  return {};
}

import { cookies } from "next/headers";

export async function getServerRouteState<T extends Record<string, string | undefined>>(
  key: string,
): Promise<Partial<T>> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(`vc_route_${key}`)?.value;
    if (!raw) return {};
    const parsed = JSON.parse(decodeURIComponent(raw)) as unknown;
    if (parsed && typeof parsed === "object") {
      return parsed as Partial<T>;
    }
  } catch {
    // Ignore cookie parse errors
  }
  return {};
}

"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  hasPublicPermission,
  type PublicAccessContext,
} from "@/lib/permissions/access";
import { permissionKeyAliases } from "@/lib/permissions/catalog";

type AccessSnapshot =
  | { status: "loading"; access: null }
  | { status: "ready"; access: PublicAccessContext }
  | { status: "error"; access: null };

const serverSnapshot: AccessSnapshot = { status: "loading", access: null };
let accessSnapshot: AccessSnapshot = serverSnapshot;
let request: Promise<void> | null = null;
let lastLoadedPath: string | null = null;
const listeners = new Set<() => void>();

function notifyAccessListeners() {
  for (const listener of listeners) listener();
}

async function refreshAccess(force = false) {
  if (request) return request;
  if (!force && accessSnapshot.status !== "loading") return;

  request = (async () => {
    try {
      const response = await fetch("/api/me", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Unable to load user permissions.");

      const body = (await response.json()) as {
        ok?: boolean;
        data?: PublicAccessContext;
      };
      if (!body.ok || !body.data) throw new Error("User permissions response is invalid.");

      accessSnapshot = { status: "ready", access: body.data };
    } catch (error) {
      console.error("Failed to load permissions for edit controls.", error);
      accessSnapshot = { status: "error", access: null };
    } finally {
      request = null;
      notifyAccessListeners();
    }
  })();

  return request;
}

function handleFocus() {
  void refreshAccess(true);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1 && typeof window !== "undefined") {
    void refreshAccess(true);
    window.addEventListener("focus", handleFocus);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("focus", handleFocus);
    }
  };
}

function getSnapshot() {
  return accessSnapshot;
}

function getServerSnapshot() {
  return serverSnapshot;
}

export function PermissionGate({
  permission,
  hotelId,
  fallback = null,
  children,
}: {
  permission: string | readonly string[];
  hotelId?: string | null;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const pathname = usePathname();

  useEffect(() => {
    if (pathname === lastLoadedPath) return;
    lastLoadedPath = pathname;
    void refreshAccess(true);
  }, [pathname]);

  if (snapshot.status !== "ready") return <>{fallback}</>;

  const permissions = typeof permission === "string" ? [permission] : permission;
  const hasAccess = (key: string) => {
    if (hotelId !== undefined) {
      return hasPublicPermission(snapshot.access, key, hotelId);
    }
    if (snapshot.access.accountStatus !== "active") return false;
    if (snapshot.access.isSuperAdmin) return true;
    const aliases = permissionKeyAliases(key);
    return snapshot.access.assignments.some((assignment) =>
      aliases.some((alias) => assignment.permissions.includes(alias)),
    );
  };
  if (!permissions.some(hasAccess)) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
}

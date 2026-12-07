"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function RoleManagementHeader() {
  const router = useRouter();
  const [profileOpen, setProfileOpen] = useState(false);

  async function handleLogout() {
    try {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    } finally {
      router.replace("/login");
    }
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-surface-card px-4 sm:px-6">
      <div className="ml-auto flex items-center gap-3">
        <button
          type="button"
          aria-label="Notifications"
          className="relative inline-flex size-10 items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
        >
          <svg
            aria-hidden="true"
            className="size-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"
            />
          </svg>
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none text-on-primary"
          >
            4
          </span>
        </button>
        <div className="relative">
          <button
            type="button"
            aria-label="User profile menu"
            aria-expanded={profileOpen}
            onClick={() => setProfileOpen((current) => !current)}
            className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-primary-container text-sm font-medium text-primary"
          >
            SA
          </button>
          {profileOpen ? (
            <div className="absolute right-0 z-30 mt-2 w-48 rounded-card border border-border bg-surface-card py-1 shadow-sm">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center px-4 py-2 text-left text-sm text-error hover:bg-error-container/40"
              >
                Logout
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

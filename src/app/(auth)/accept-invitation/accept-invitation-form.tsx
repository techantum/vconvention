"use client";

import { useEffect, useState } from "react";

const fieldClassName =
  "h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface outline-none transition-colors duration-150 placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20";

export function AcceptInvitationForm({ token }: { token: string }) {
  const [invitationToken] = useState(() => {
    if (token || typeof window === "undefined") return token;
    return new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!invitationToken) {
      setError("This invitation link is invalid or has expired.");
      return;
    }

    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirmation = String(form.get("confirmation") ?? "");
    if (password.length < 12 || password.length > 128) {
      setError("Use a password between 12 and 128 characters.");
      return;
    }
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }

    setPending(true);
    try {
      const response = await fetch("/api/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: invitationToken, password }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setError(result.error?.message ?? "Unable to accept this invitation.");
        return;
      }
      setComplete(true);
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (complete) {
    return (
      <div className="grid gap-4">
        <p
          role="status"
          className="rounded-control bg-success-container px-3 py-2 text-sm text-on-success-container"
        >
          Your account is ready. Sign in with your work email and new password.
        </p>
        <a
          href="/login"
          className="flex h-10 items-center justify-center rounded-control bg-primary text-sm font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover"
        >
          Continue to sign in
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <label
        className="grid gap-1.5 text-[13px] leading-[18px] font-medium text-on-surface"
        htmlFor="password"
      >
        New password
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
          className={fieldClassName}
        />
      </label>
      <label
        className="grid gap-1.5 text-[13px] leading-[18px] font-medium text-on-surface"
        htmlFor="confirmation"
      >
        Confirm password
        <input
          id="confirmation"
          name="confirmation"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
          className={fieldClassName}
        />
      </label>
      {error ? (
        <p
          role="alert"
          className="rounded-control bg-error-container px-3 py-2 text-sm text-on-error-container"
        >
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="mt-1 h-10 rounded-control bg-primary text-sm font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Setting up account..." : "Set password"}
      </button>
    </form>
  );
}

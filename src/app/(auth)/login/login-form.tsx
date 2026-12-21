"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { loginSchema } from "@/lib/validations/auth";

const fieldClassName =
  "vc-dark-input h-11 w-full rounded-control border border-white/15 bg-black/25 px-3.5 text-sm !text-white outline-none transition-all duration-150 placeholder:!text-white/45 backdrop-blur-md focus:border-white/40 focus:bg-black/35 focus:ring-2 focus:ring-primary/40";

const recaptchaSiteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY?.trim();

declare global {
  interface Window {
    grecaptcha?: {
      ready: (callback: () => void) => void;
      execute: (siteKey: string, options: { action: string }) => Promise<string>;
    };
  }
}

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [recaptchaReady, setRecaptchaReady] = useState(!recaptchaSiteKey);

  useEffect(() => {
    if (!recaptchaSiteKey) return;

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-vconvention-recaptcha="true"]',
    );
    const script =
      existingScript ??
      Object.assign(document.createElement("script"), {
        src: `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(recaptchaSiteKey)}`,
        async: true,
        defer: true,
      });

    if (!existingScript) {
      script.dataset.vconventionRecaptcha = "true";
      document.head.appendChild(script);
    }

    const markReady = () => {
      window.grecaptcha?.ready(() => setRecaptchaReady(true));
    };

    if (window.grecaptcha) {
      markReady();
    } else {
      script.addEventListener("load", markReady, { once: true });
    }

    return () => script.removeEventListener("load", markReady);
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const form = new FormData(event.currentTarget);
    const parsed = loginSchema.safeParse({
      email: form.get("email"),
      password: form.get("password"),
    });

    if (!parsed.success) {
      setError("Enter a valid email and password.");
      return;
    }

    setPending(true);
    let captchaToken: string | undefined;

    if (recaptchaSiteKey) {
      if (!window.grecaptcha) {
        setPending(false);
        setError("Login verification is unavailable. Please try again.");
        return;
      }

      try {
        captchaToken = await window.grecaptcha.execute(recaptchaSiteKey, { action: "login" });
      } catch {
        setPending(false);
        setError("Unable to complete login verification.");
        return;
      }
    }

    const response = await fetch("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        email: parsed.data.email,
        password: parsed.data.password,
        rememberMe,
        captchaToken,
      }),
    });

    const result = await response.json().catch(() => null) as
      | { error?: { message?: string }; ok?: boolean }
      | null;
    setPending(false);

    if (!response.ok) {
      setError(result?.error?.message ?? "Invalid email or password.");
      return;
    }

    window.location.assign("/dashboard");
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <div className="grid gap-1.5">
        <label
          className="text-[13px] leading-[18px] font-medium !text-white/90"
          htmlFor="email"
        >
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          autoFocus
          required
          placeholder="name@hotel.com"
          className={fieldClassName}
        />
      </div>

      <div className="grid gap-1.5">
        <label
          className="text-[13px] leading-[18px] font-medium !text-white/90"
          htmlFor="password"
        >
          Password
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            placeholder="Enter your password"
            className={`${fieldClassName} pr-11`}
          />
          <button
            type="button"
            className="absolute top-1/2 right-2.5 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-control !text-white/70 transition-colors hover:bg-white/10 hover:!text-white cursor-pointer"
            onClick={() => setShowPassword((current) => !current)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
          >
            {showPassword ? (
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
            ) : (
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between pt-0.5 text-xs">
        <label className="inline-flex cursor-pointer items-center gap-2 !text-white/80 select-none">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-4 w-4 rounded border-white/25 bg-white/10 accent-[var(--color-primary-button)] cursor-pointer"
          />
          <span>Keep me signed in</span>
        </label>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-control border border-red-400/30 bg-red-500/15 px-3 py-2 text-sm text-red-200 backdrop-blur-md"
        >
          {error}
        </p>
      ) : null}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        disabled={pending || !recaptchaReady}
        className="mt-1 w-full"
      >
        {pending ? "Signing in..." : "Login"}
      </Button>
    </form>
  );
}

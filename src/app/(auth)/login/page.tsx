import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/app/(auth)/login/login-form";
import { auth } from "@/lib/auth/auth";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { getBrandingForTheme } from "@/server/services/branding-service";

const FEATURE_PILLS = [
  "Reservations",
  "Room Inventory",
  "Check-In / Out",
  "GST Billing",
] as const;

async function LoginContent() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user.status === "active") {
    redirect("/dashboard");
  }

  let branding: Awaited<ReturnType<typeof getBrandingForTheme>> | null = null;
  try {
    branding = await getBrandingForTheme();
  } catch {
    // Render login with defaults if branding lookup fails.
  }

  const companyName = branding?.companyName || "VCONVENTION";
  const initial = companyName.trim().charAt(0).toUpperCase() || "V";

  return (
    <>
      {branding ? (
        <>
          <link rel="stylesheet" href={googleFontsHref(branding.fontFamily)} />
          {branding.faviconUrl ? (
            <link id="vconvention-favicon" rel="icon" href={branding.faviconUrl} />
          ) : null}
          <style id="vconvention-branding">{brandingThemeCss(branding)}</style>
        </>
      ) : null}

      <section className="grid w-full max-w-[1040px] grid-cols-1 overflow-hidden rounded-[26px] border border-white/15 bg-white/[0.06] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_32px_90px_-20px_rgba(0,0,0,0.85)] backdrop-blur-2xl lg:min-h-[620px] lg:grid-cols-12">
        {/* Left Panel: Login Form */}
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-6">
          {/* Centered Form Block */}
          <div className="mx-auto my-4 w-full max-w-[360px]">
            <div className="mb-7 flex flex-col items-center text-center">
              <div
                aria-hidden="true"
                className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white shadow-xs backdrop-blur-md"
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 21h18" />
                  <path d="M5 21V7l7-4 7 4v14" />
                  <path d="M9 9h.01" />
                  <path d="M15 9h.01" />
                  <path d="M9 13h.01" />
                  <path d="M15 13h.01" />
                  <path d="M10 21v-4a2 2 0 0 1 4 0v4" />
                </svg>
              </div>
              <h1 className="font-title text-[28px] leading-9 font-semibold tracking-[-0.4px] !text-white">
                Welcome Back
              </h1>
              <p className="mt-1.5 font-body text-sm leading-5 !text-white/70">
                Enter your email and password to access your hotel workspace.
              </p>
            </div>

            <LoginForm />
          </div>

          {/* Subtle footer note */}
          <p className="mt-4 text-center font-supporting text-xs !text-white/55">
            Need access? Contact your property Super Admin.
          </p>
        </div>

        {/* Right Panel: Project-Themed Visual Showcase */}
        <div
          className="relative hidden flex-col justify-between overflow-hidden rounded-[18px] p-8 text-white lg:col-span-6 lg:flex"
          style={{
            background:
              "linear-gradient(155deg, color-mix(in srgb, var(--color-primary) 92%, #0f172a) 0%, var(--color-primary) 48%, color-mix(in srgb, var(--color-hover) 88%, #0f172a) 100%)",
          }}
        >
          {/* Ambient radial glow inspired by the reference */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full opacity-45 blur-3xl"
            style={{
              background:
                "radial-gradient(circle, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0) 70%)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -right-20 h-72 w-72 rounded-full opacity-30 blur-3xl"
            style={{
              background:
                "radial-gradient(circle, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0) 70%)",
            }}
          />

          {/* Center Orb & Headline */}
          <div className="relative z-10 my-auto flex flex-col items-center py-6 text-center">
            <div className="relative mb-6 flex items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-white/30 blur-xl"
              />
              {branding?.logoUrl ? (
                <div
                  className="relative flex h-24 w-48 items-center justify-center overflow-hidden rounded-2xl border border-white/35 px-4 py-3 shadow-[0_12px_36px_rgba(0,0,0,0.22)] backdrop-blur-md"
                  style={{
                    background:
                      "radial-gradient(circle at 30% 30%, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.16) 55%, rgba(15,23,42,0.18) 100%)",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={branding.logoUrl}
                    alt={companyName}
                    className="h-full w-full object-contain"
                  />
                </div>
              ) : (
                <div
                  className="relative flex h-20 w-20 items-center justify-center rounded-full border border-white/35 shadow-[0_12px_36px_rgba(0,0,0,0.22)] backdrop-blur-md"
                  style={{
                    background:
                      "radial-gradient(circle at 30% 30%, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.16) 55%, rgba(15,23,42,0.18) 100%)",
                  }}
                >
                  <span className="font-title text-2xl font-bold tracking-tight text-white">
                    {initial}
                  </span>
                </div>
              )}
            </div>

            <h2 className="font-title text-2xl leading-tight font-semibold tracking-tight text-white">
              Welcome to {companyName}
            </h2>
            <p className="mt-2 max-w-[340px] font-body text-sm leading-relaxed text-white/80">
              Streamline reservations, room availability, front-desk check-ins, and GST billing in
              one unified platform.
            </p>

            {/* Feature Pills */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              {FEATURE_PILLS.map((label) => (
                <span
                  key={label}
                  className="inline-flex items-center rounded-full border border-white/20 bg-white/12 px-3 py-1.5 text-xs font-medium text-white/95 backdrop-blur-md"
                >
                  {label}
                </span>
              ))}
            </div>
          </div>

          {/* Bottom Glass Operations Preview Card */}
          <div className="relative z-10 rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-md">
            <div className="mb-3 flex items-center justify-between text-xs text-white/80">
              <span className="font-medium text-white">Live Property Workspace</span>
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium text-white">
                Real-time Sync
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-white/15 bg-black/15 px-3 py-2.5">
                <p className="text-[11px] text-white/70">Front Desk</p>
                <p className="mt-0.5 text-xs font-semibold text-white">Walk-In &amp; OTA</p>
              </div>
              <div className="rounded-xl border border-white/15 bg-black/15 px-3 py-2.5">
                <p className="text-[11px] text-white/70">Operations</p>
                <p className="mt-0.5 text-xs font-semibold text-white">Room Audits</p>
              </div>
              <div className="rounded-xl border border-white/15 bg-black/15 px-3 py-2.5">
                <p className="text-[11px] text-white/70">Accounts</p>
                <p className="mt-0.5 text-xs font-semibold text-white">GST Invoices</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export default function LoginPage() {
  return (
    <main
      className="flex min-h-screen items-center justify-center bg-black px-4 py-8 sm:px-6"
      style={{
        backgroundImage:
          "radial-gradient(circle at 20% 20%, color-mix(in srgb, var(--color-primary) 34%, transparent) 0%, transparent 52%), radial-gradient(circle at 82% 80%, color-mix(in srgb, var(--color-hover) 38%, transparent) 0%, transparent 55%), linear-gradient(145deg, #050508 0%, color-mix(in srgb, var(--color-primary) 14%, #050508) 50%, #050508 100%)",
      }}
    >
      <Suspense
        fallback={
          <section className="h-[620px] w-full max-w-[1040px] rounded-[24px] border border-white/15 bg-white/[0.06] p-8 shadow-sm backdrop-blur-2xl" />
        }
      >
        <LoginContent />
      </Suspense>
    </main>
  );
}

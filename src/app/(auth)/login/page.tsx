import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/app/(auth)/login/login-form";
import { auth } from "@/lib/auth/auth";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { getBrandingForTheme } from "@/server/services/branding-service";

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
      <section className="w-full max-w-[420px] rounded-card border border-border bg-surface-card p-8 shadow-sm">
        <div className="mb-8">
          {branding?.logoUrl ? (
            <div className="mb-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={branding.logoUrl}
                alt={companyName}
                className="h-10 w-auto max-w-[200px] object-contain"
              />
            </div>
          ) : (
            <>
              <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-control bg-primary-container text-sm font-semibold text-on-primary-container">
                {initial}
              </div>
              <p className="text-lg font-semibold tracking-tight text-on-surface">{companyName}</p>
            </>
          )}
          <h1 className="mt-3 text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
            Sign in
          </h1>
          <p className="mt-1 text-sm leading-5 text-on-surface-muted">
            Use the hotel account created for you.
          </p>
        </div>
        <LoginForm />
      </section>
    </>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-6 py-12">
      <Suspense
        fallback={
          <section className="w-full max-w-[420px] rounded-card border border-border bg-surface-card p-8 shadow-sm">
            <div className="h-64" />
          </section>
        }
      >
        <LoginContent />
      </Suspense>
    </main>
  );
}

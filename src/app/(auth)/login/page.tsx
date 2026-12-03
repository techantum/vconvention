import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/app/(auth)/login/login-form";
import { auth } from "@/lib/auth/auth";

async function RedirectIfAuthenticated() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user.status === "active") {
    redirect("/dashboard");
  }
  return null;
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-6 py-12">
      <section className="w-full max-w-[420px] rounded-card border border-border bg-surface-card p-8 shadow-sm">
        <div className="mb-8">
          <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-control bg-primary-container text-sm font-semibold text-on-primary-container">
            V
          </div>
          <p className="text-lg font-semibold tracking-tight text-on-surface">VCONVENTION</p>
          <h1 className="mt-3 text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
            Sign in
          </h1>
          <p className="mt-1 text-sm leading-5 text-on-surface-muted">
            Use the hotel account created for you.
          </p>
        </div>
        <Suspense fallback={null}>
          <RedirectIfAuthenticated />
        </Suspense>
        <LoginForm />
      </section>
    </main>
  );
}

import { AcceptInvitationForm } from "@/app/(auth)/accept-invitation/accept-invitation-form";

export default function AcceptInvitationPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-6 py-12">
      <section className="w-full max-w-[420px] rounded-card border border-border bg-surface-card p-8 shadow-sm">
        <div className="mb-8">
          <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-control bg-primary-container text-sm font-semibold text-on-primary-container">
            V
          </div>
          <p className="text-lg font-semibold tracking-tight text-on-surface">VCONVENTION</p>
          <h1 className="mt-3 text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
            Set up your account
          </h1>
          <p className="mt-1 text-sm leading-5 text-on-surface-muted">
            Choose a password to accept your staff invitation.
          </p>
        </div>
        <AcceptInvitationForm token="" />
      </section>
    </main>
  );
}

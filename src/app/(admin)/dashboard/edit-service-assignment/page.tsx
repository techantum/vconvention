import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { AddEditServiceAssignmentClient } from "../add-edit-service-assignment/add-edit-service-assignment-client";

type EditServiceAssignmentPageProps = {
  searchParams: Promise<{ id?: string | string[] }>;
};

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getBrandingForTheme();
  return {
    title: `Edit Service Assignment — ${branding.companyName}`,
  };
}

async function EditServiceAssignmentContent({
  searchParams,
}: EditServiceAssignmentPageProps) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.status !== "active") {
    redirect("/login");
  }

  const query = await searchParams;
  const assignmentId = typeof query.id === "string" ? query.id : undefined;
  const branding = await getBrandingForTheme();
  const themeCss = brandingThemeCss({
    ...branding,
    primaryColor: branding.primaryButtonColor,
    secondaryColor: branding.secondaryButtonColor,
  });

  return (
    <>
      <link rel="stylesheet" href={googleFontsHref(branding.fontFamily)} />
      {branding.faviconUrl ? (
        <link id="vconvention-favicon" rel="icon" href={branding.faviconUrl} />
      ) : null}
      <style id="vconvention-branding">{themeCss}</style>
      <AddEditServiceAssignmentClient
        key={assignmentId ?? "edit"}
        assignmentId={assignmentId}
        companyName={branding.companyName}
        logoUrl={branding.logoUrl}
        userName={session.user.name}
        fixedMode="edit"
      />
    </>
  );
}

export default function EditServiceAssignmentPage({
  searchParams,
}: EditServiceAssignmentPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-on-surface-muted">
          Loading edit service assignment...
        </div>
      }
    >
      <EditServiceAssignmentContent searchParams={searchParams} />
    </Suspense>
  );
}

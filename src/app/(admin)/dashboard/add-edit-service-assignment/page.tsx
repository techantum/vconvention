import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { AddEditServiceAssignmentClient } from "./add-edit-service-assignment-client";

type AddEditServiceAssignmentPageProps = {
  searchParams: Promise<{ id?: string | string[]; mode?: string | string[] }>;
};

export async function generateMetadata({
  searchParams,
}: AddEditServiceAssignmentPageProps): Promise<Metadata> {
  const query = await searchParams;
  const isEditing = typeof query.id === "string" && query.id.length > 0;
  const pageTitle = isEditing ? "Edit Service Assignment" : "Add Service Assignment";

  return {
    title: `${pageTitle} — VCONVENTION Super Admin`,
  };
}

async function AddEditServiceAssignmentContent({
  searchParams,
}: AddEditServiceAssignmentPageProps) {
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
        key={assignmentId ?? "new"}
        assignmentId={assignmentId}
        companyName={branding.companyName}
        logoUrl={branding.logoUrl}
        userName={session.user.name}
      />
    </>
  );
}

export default function AddEditServiceAssignmentPage({
  searchParams,
}: AddEditServiceAssignmentPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-on-surface-muted">
          Loading service assignment...
        </div>
      }
    >
      <AddEditServiceAssignmentContent searchParams={searchParams} />
    </Suspense>
  );
}

import { Suspense } from "react";
import { UserManagementPage } from "@/app/(admin)/dashboard/add-edit-user/user-management-page";

type EditUserPageProps = {
  params: Promise<{ slug: string }>;
};

async function EditUserContent({ params }: EditUserPageProps) {
  const { slug } = await params;
  return <UserManagementPage userId={null} userSlug={slug} />;
}

export const instant = false;

export default function EditUserPage({ params }: EditUserPageProps) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading user...</p>}>
      <EditUserContent params={params} />
    </Suspense>
  );
}

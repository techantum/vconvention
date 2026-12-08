import { redirect } from "next/navigation";

type AddEditUserPageProps = {
  searchParams: Promise<{ userId?: string | string[] }>;
};

export const instant = false;

export default async function AddEditUserPage({ searchParams }: AddEditUserPageProps) {
  const query = await searchParams;
  const userId = Array.isArray(query.userId) ? query.userId[0] : query.userId;
  redirect(
    userId
      ? `/dashboard/users/${encodeURIComponent(userId)}/edit`
      : "/dashboard/users/create",
  );
}

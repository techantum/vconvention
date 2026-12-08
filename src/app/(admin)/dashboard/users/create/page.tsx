import { UserManagementPage } from "@/app/(admin)/dashboard/add-edit-user/user-management-page";

export const instant = false;

export default function CreateUserPage() {
  return <UserManagementPage userId={null} />;
}

export type ManagedRole = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  kind: "system" | "custom";
  isGlobal: boolean;
  isActive: boolean;
  permissions: string[];
  assignedUserCount: number;
};

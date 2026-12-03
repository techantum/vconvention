import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";

export async function HomeGate() {
  const session = await auth.api.getSession({ headers: await headers() });
  redirect(session?.user.status === "active" ? "/dashboard" : "/login");
  return null;
}

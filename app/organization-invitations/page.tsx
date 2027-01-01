import type { Metadata } from "next";
import { MyInvitationsPage } from "@/features/tenant-invitations/components/my-invitations-page";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = { title: "組織への招待" };

export default async function Page() {
  // 組織に所属していないゲストも承諾できるよう、業務画面の外に置く。
  const user = await requireUser({ returnTo: "/organization-invitations" });
  return <MyInvitationsPage userName={user.name} />;
}

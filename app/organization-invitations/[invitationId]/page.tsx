import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isTenantInvitationPath } from "@/lib/auth/return-path";
import { InvitationLinkPage } from "@/features/tenant-invitations/components/invitation-link-page";

export const metadata: Metadata = {
  title: "組織への招待",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function Page({
  params,
}: {
  params: Promise<{ invitationId: string }>;
}) {
  const { invitationId } = await params;
  if (!isTenantInvitationPath(`/organization-invitations/${invitationId}`))
    notFound();
  return <InvitationLinkPage invitationId={invitationId} />;
}

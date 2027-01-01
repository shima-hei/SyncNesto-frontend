"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Building2Icon } from "lucide-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { listMyInvitationsTenantsInvitationsGet } from "@/lib/api/generated/tenant-invitations/tenant-invitations";

/** メニューを開いたときだけ確認し、届いている招待があれば入口を出す。 */
export function TenantInvitationMenuItem() {
  const invitations = useQuery({
    queryKey: ["my-tenant-invitations"],
    queryFn: ({ signal }) => listMyInvitationsTenantsInvitationsGet({ signal }),
    retry: false,
  });
  if (!invitations.data?.length) return null;
  return (
    <DropdownMenuItem asChild>
      <Link href="/organization-invitations">
        <Building2Icon />
        組織への招待（{invitations.data.length}件）
      </Link>
    </DropdownMenuItem>
  );
}

"use client";

import { useRef } from "react";
import { useListReturnLinks } from "@/hooks/use-list-return-links";
import { TableDetailLink } from "@/components/shared/tables/table-detail-link";
import type { SystemUserMembershipRead } from "@/lib/api/generated/model";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { listColumns } from "@/components/shared/grids/list-columns";
import { listSystemUserMembershipsSystemUsersUserIdMembershipsGet } from "@/lib/api/generated/system-management/system-management";
import { TENANT_ROLE_LABELS } from "@/features/tenants/constants/roles";
import { MembershipList } from "@/features/tenants/components/membership-list";
import { useSystemQuery } from "../hooks/use-system-query";

type Membership = SystemUserMembershipRead & { id: number };
const tenantHref = (member: Membership) =>
  `/system/tenants/${member.tenant_id}`;
const membershipColumns = (returnLink: ReturnType<typeof useListReturnLinks>) =>
  listColumns<
    Membership,
    "name" | "organization" | "role" | "status" | "profile"
  >("all", {
    name: {
      label: "組織",
      width: 238,
      required: true,
      text: (member) => member.tenant_name,
      render: (member) => (
        <TableDetailLink
          href={tenantHref(member)}
          {...returnLink(`membership-${member.tenant_id}`)}
          className="w-full max-w-full"
          label={member.tenant_name}
        />
      ),
    },
    organization: {
      label: "組織の状態",
      width: 139,
      text: (member) => (member.tenant_status === "active" ? "有効" : "停止中"),
      render: (member) => (
        <Badge
          variant={member.tenant_status === "active" ? "secondary" : "outline"}
        >
          {member.tenant_status === "active" ? "有効" : "停止中"}
        </Badge>
      ),
    },
    role: {
      label: "組織内の役割",
      width: 152,
      text: (member) => TENANT_ROLE_LABELS[member.role_key],
    },
    status: {
      label: "所属状態",
      width: 127,
      text: (member) => (member.status === "active" ? "有効" : "停止中"),
      render: (member) => (
        <Badge variant={member.status === "active" ? "secondary" : "outline"}>
          {member.status === "active" ? "有効" : "停止中"}
        </Badge>
      ),
    },
    profile: {
      label: "組織内の氏名・部署・役職",
      width: 261,
      text: (member) =>
        [
          member.display_name,
          member.department ?? "-",
          "/",
          member.position ?? "-",
        ].join(" "),
      render: (member) => (
        <div className="whitespace-normal break-all">
          {member.display_name}
          <p className="text-xs text-muted-foreground">
            {member.department ?? "-"} / {member.position ?? "-"}
          </p>
        </div>
      ),
    },
  });

export function SystemUserMemberships({ userId }: { userId: number }) {
  const query = useSystemQuery(["user", userId, "memberships"], ({ signal }) =>
    listSystemUserMembershipsSystemUsersUserIdMembershipsGet(userId, {
      signal,
    }),
  );
  const root = useRef<HTMLElement>(null);
  const returnLink = useListReturnLinks(
    root,
    `system-user-memberships:${userId}`,
    query.isSuccess && !query.isFetching,
  );
  return (
    <section
      ref={root}
      id="user-memberships"
      tabIndex={-1}
      className="flex min-w-0 scroll-mt-20 flex-col gap-3"
      aria-labelledby="user-memberships-title"
    >
      <h2 id="user-memberships-title" className="text-base font-semibold">
        所属組織
      </h2>
      {query.isPending ? (
        <Skeleton className="h-24" />
      ) : query.isError ? (
        <DataLoadError
          error={query.error}
          isRetrying={query.isFetching}
          resourceName="所属組織"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <MembershipList view="organizations" rows={query.data}>
          {(rows, emptyMessage) => (
            <EntityListTable
              projectId="system"
              preference={`user-memberships:${userId}`}
              label="所属組織"
              identifier="name"
              title="name"
              pinnable="organization"
              rows={rows.map((member) => ({
                ...member,
                id: member.tenant_id,
              }))}
              {...membershipColumns(returnLink)}
              onNavigate={(member) =>
                returnLink(`membership-${member.tenant_id}`).onNavigate()
              }
              getHref={tenantHref}
              linkOnly
              emptyMessage={emptyMessage}
            />
          )}
        </MembershipList>
      )}
    </section>
  );
}

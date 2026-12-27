"use client";

import { useManagementNavigation } from "@/hooks/use-management-navigation";
import { useListReturnLinks } from "@/hooks/use-list-return-links";
import { useRef } from "react";

import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { useListSearchInput } from "@/hooks/use-list-search-input";
import Link from "next/link";
import { PageHeader } from "@/components/shared/layout/page-header";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { SearchFilterBar } from "@/components/shared/filters/search-filter-bar";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { listColumns } from "@/components/shared/grids/list-columns";
import {
  getSystemTenantSystemTenantsTenantIdGet,
  listSystemTenantMembersSystemTenantsTenantIdMembersGet,
} from "@/lib/api/generated/system-management/system-management";
import { TableDetailLink } from "@/components/shared/tables/table-detail-link";
import type {
  SystemTenantMemberRead,
  ListSystemTenantMembersSystemTenantsTenantIdMembersGetParams,
} from "@/lib/api/generated/model";
import { TENANT_ROLE_LABELS } from "@/features/tenants/constants/roles";
import { formatDateTime } from "@/lib/format/date";
import { useSystemQuery } from "../hooks/use-system-query";
import { SystemStatusFilter } from "./system-status-filter";

const PAGE_SIZE = 20;

function tenantMemberColumns(
  userHref: (id: number) => string,
  returnLink: ReturnType<typeof useListReturnLinks>,
) {
  return listColumns<
    SystemTenantMemberRead,
    "user" | "role" | "department" | "status" | "account" | "login"
  >("page", {
    user: {
      label: "ユーザー",
      width: 260,
      required: true,
      text: (member) => [member.display_name, member.email].join(" "),
      render: (member) => (
        <TableDetailLink
          href={userHref(member.user_id)}
          {...returnLink(`member-${member.user_id}`)}
          className="w-full max-w-full"
          label={member.display_name}
          secondary={member.email}
        />
      ),
    },
    role: {
      label: "組織内の役割",
      width: 145,
      text: (member) => TENANT_ROLE_LABELS[member.role_key],
    },
    department: {
      label: "部署・役職",
      width: 164,
      text: (member) =>
        [member.department ?? "-", member.position ?? "-"].join(" "),
      render: (member) => (
        <div className="whitespace-normal break-all">
          {member.department ?? "-"}
          <p className="text-xs text-muted-foreground">
            {member.position ?? "-"}
          </p>
        </div>
      ),
    },
    status: {
      label: "所属状態",
      width: 121,
      text: (member) => (member.status === "active" ? "有効" : "停止中"),
      render: (member) => (
        <Badge variant={member.status === "active" ? "secondary" : "outline"}>
          {member.status === "active" ? "有効" : "停止中"}
        </Badge>
      ),
    },
    account: {
      label: "アカウント全体",
      width: 161,
      text: (member) => (member.account_is_active ? "有効" : "全体停止"),
      render: (member) => (
        <Badge variant={member.account_is_active ? "secondary" : "outline"}>
          {member.account_is_active ? "有効" : "全体停止"}
        </Badge>
      ),
    },
    login: {
      label: "最終ログイン",
      width: 196,
      text: (member) => formatDateTime(member.last_login_at),
      sortBy: (member) => member.last_login_at ?? "",
    },
  });
}

export function SystemTenantDetailPage({ tenantId }: { tenantId: number }) {
  const query = useSystemQuery(["tenant", tenantId], ({ signal }) =>
    getSystemTenantSystemTenantsTenantIdGet(tenantId, { signal }),
  );
  const { to } = useManagementNavigation("/system/tenants/" + tenantId);
  const userHref = (id: number) =>
    to("/system/users/" + id + "?fromTenant=" + tenantId);
  const [page, setPage] = useUrlFilterState("page", 1);
  const [q, setQ] = useUrlFilterState("q", "");
  const [input, setInput] = useListSearchInput(q);
  const [rawStatus, setStatus] = useUrlFilterState("status", "all");
  const status =
    rawStatus === "active" || rawStatus === "suspended" ? rawStatus : "all";
  const params: ListSystemTenantMembersSystemTenantsTenantIdMembersGetParams = {
    page,
    page_size: PAGE_SIZE,
    q: q || undefined,
    status: status === "active" || status === "suspended" ? status : undefined,
  };
  const members = useSystemQuery(
    ["tenant", tenantId, "members", params],
    ({ signal }) =>
      listSystemTenantMembersSystemTenantsTenantIdMembersGet(tenantId, params, {
        signal,
      }),
  );
  const { returnTo } = useManagementNavigation("/system/tenants");
  const root = useRef<HTMLDivElement>(null);
  const returnLink = useListReturnLinks(
    root,
    `system-tenant-members:${tenantId}`,
    query.isSuccess && members.isSuccess && !members.isFetching,
    "member-",
  );
  if (query.isPending) return <Skeleton className="h-40" />;
  if (query.isError)
    return (
      <DataLoadError
        resourceName="組織情報"
        error={query.error}
        isRetrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  const tenant = query.data;
  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader
        title={tenant.name}
        description="組織の管理情報と所属ユーザーを確認します。"
        actions={
          <Button asChild variant="outline">
            <Link href={`${returnTo}#tenant-${tenantId}`}>組織一覧へ戻る</Link>
          </Button>
        }
      />
      <dl className="grid gap-4 border-y py-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1">
          <dt className="text-muted-foreground">識別子</dt>
          <dd className="break-all">{tenant.slug}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-muted-foreground">組織の状態</dt>
          <dd>
            <Badge
              variant={tenant.status === "active" ? "secondary" : "outline"}
            >
              {tenant.status === "active" ? "有効" : "停止中"}
            </Badge>
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-muted-foreground">所属ユーザー</dt>
          <dd>
            {tenant.member_count}人（有効 {tenant.active_member_count}人）
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-muted-foreground">Owner</dt>
          <dd>
            {tenant.owners.length
              ? tenant.owners.map((owner) => (
                  <div key={owner.user_id}>
                    <Link
                      className="text-primary underline underline-offset-4"
                      href={userHref(owner.user_id)}
                      {...returnLink(`owner-${owner.user_id}`)}
                    >
                      {owner.display_name}
                    </Link>
                  </div>
                ))
              : "有効なOwnerなし"}
          </dd>
        </div>
      </dl>
      <section
        className="flex flex-col gap-4"
        aria-labelledby="tenant-members-title"
      >
        <div className="flex flex-col gap-1">
          <h2 id="tenant-members-title" className="text-base font-semibold">
            所属ユーザー
          </h2>
          <p className="text-sm text-muted-foreground">
            組織での所属状態と、全組織に影響するアカウントの状態を分けて表示します。
          </p>
        </div>
        <SearchFilterBar
          variant="compact"
          applied={{
            query: q,
            clearQuery: () => {
              setPage(1);
              setQ("");
              setInput("");
            },
            filters:
              status === "all"
                ? []
                : [
                    {
                      key: "status",
                      label:
                        status === "active"
                          ? "組織への所属状態 有効"
                          : "組織への所属状態 停止中",
                      onRemove: () => {
                        setPage(1);
                        setStatus("all");
                      },
                    },
                  ],
          }}
          searchLabel="所属ユーザーを検索"
          searchValue={input}
          searchPlaceholder="氏名・メール・部署・役職で検索"
          onSearchValueChange={setInput}
          onSearch={() => {
            setQ(input.trim());
            setPage(1);
          }}
        >
          <SystemStatusFilter
            value={status}
            label="組織への所属状態"
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          />
        </SearchFilterBar>
        {members.isPending ? (
          <Skeleton className="h-40" />
        ) : members.isError ? (
          <DataLoadError
            resourceName="所属ユーザー"
            error={members.error}
            isRetrying={members.isFetching}
            onRetry={() => void members.refetch()}
          />
        ) : (
          <>
            <EntityListTable
              projectId="system"
              preference={`tenant-members:${tenantId}`}
              label="所属ユーザー"
              identifier="user"
              title="user"
              pinnable="role"
              rows={members.data.items}
              {...tenantMemberColumns(userHref, returnLink)}
              onNavigate={(member) =>
                returnLink(`member-${member.user_id}`).onNavigate()
              }
              getHref={(member) => userHref(member.user_id)}
              linkOnly
              emptyMessage="条件に一致する所属ユーザーがいません。"
            />
            <DataPagination
              page={page}
              pageSize={PAGE_SIZE}
              total={members.data.total}
              currentCount={members.data.items.length}
              isFetching={members.isFetching}
              onPageChange={setPage}
            />
          </>
        )}
      </section>
    </div>
  );
}

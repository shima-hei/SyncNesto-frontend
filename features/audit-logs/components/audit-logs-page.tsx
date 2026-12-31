"use client";

import { useDialogReturnFocus } from "@/components/shared/dialogs/use-dialog-return-focus";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { useProjectViewKey } from "@/hooks/use-project-view-preference";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/shared/layout/page-header";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { AppliedFilters } from "@/components/shared/filters/applied-filters";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { NameSelect } from "@/components/shared/forms/name-select";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { listColumns } from "@/components/shared/grids/list-columns";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  listAuditLogsTenantsCurrentAuditLogsGet,
  readAuditLogFilterOptionsTenantsCurrentAuditLogsFilterOptionsGet,
} from "@/lib/api/generated/audit-logs/audit-logs";
import type { AuditLogRead } from "@/lib/api/generated/model";
import {
  TenantAdminGuard,
  useTenant,
} from "@/features/tenants/providers/tenant-provider";
import {
  AUDIT_MAX_PAGE,
  applyAuditSearch,
  readAuditSearch,
  EMPTY_FILTERS,
  EVENT_LABELS,
  eventLabel,
  detailLabel,
  detailValue,
  type AuditFilters,
} from "../lib/audit-log";

const date = (value: string) => new Date(value).toLocaleString("ja-JP");
const actor = (row: AuditLogRead) =>
  row.actor_name ??
  (row.actor_user_id === null ? "システム" : `ユーザー ${row.actor_user_id}`);
const project = (row: AuditLogRead) =>
  row.project_name ??
  (row.project_id === null ? "組織全体" : `案件 ${row.project_id}`);

const fields = [
  ["from", "開始日", "date", ""],
  ["to", "終了日", "date", ""],
  ["actor", "操作者", "name", ""],
  ["project", "案件", "name", ""],
  ["event", "操作種別", "text", "例：task.updated"],
] as const;
const auditColumns = listColumns<
  AuditLogRead,
  "time" | "action" | "actor" | "project"
>("page", {
  time: {
    label: "日時",
    width: 183,
    required: true,
    text: (row) => date(row.created_at),
    sortBy: (row) => row.created_at,
    render: (row) => (
      <div className="whitespace-normal">
        <time dateTime={row.created_at}>{date(row.created_at)}</time>
      </div>
    ),
  },
  action: {
    label: "操作",
    width: 240,
    required: true,
    text: (row) =>
      [
        eventLabel(row.event_type),
        eventLabel(row.event_type) !== row.event_type && row.event_type,
        row.source === "mcp" ? "MCP" : "",
      ]
        .filter(Boolean)
        .join(" "),
    render: (row) => (
      <div className="whitespace-normal break-all">
        <div className="max-w-64 whitespace-normal break-words">
          {eventLabel(row.event_type)}
        </div>
        {eventLabel(row.event_type) !== row.event_type && (
          <div className="text-xs text-muted-foreground">{row.event_type}</div>
        )}
        {row.source === "mcp" ? <Badge variant="secondary">MCP</Badge> : null}
      </div>
    ),
  },
  actor: {
    label: "操作者",
    width: 160,
    text: (row) =>
      actor(row) +
      (row.actor_user_id !== null ? " ID " + row.actor_user_id : ""),
    render: (row) => (
      <>
        <div className="max-w-48 whitespace-normal break-words">
          {actor(row)}
        </div>
        {row.actor_user_id !== null ? (
          <div className="text-xs text-muted-foreground">
            ID {row.actor_user_id}
          </div>
        ) : null}
      </>
    ),
  },
  project: {
    label: "案件・対象",
    width: 246,
    text: (row) =>
      [
        project(row),
        row.project_id !== null ? "案件ID " + row.project_id : "",
        row.resource_type ?? "対象なし",
        row.resource_id !== null ? "#" + row.resource_id : "",
      ]
        .filter(Boolean)
        .join(" "),
    render: (row) => (
      <div className="whitespace-normal break-all">
        <div className="max-w-64 whitespace-normal break-words">
          {project(row)}
        </div>
        <div className="text-xs text-muted-foreground">
          {row.project_id !== null ? `案件ID ${row.project_id} · ` : ""}
          {row.resource_type ?? "対象なし"}
          {row.resource_id !== null ? ` #${row.resource_id}` : ""}
        </div>
      </div>
    ),
  },
});

export function AuditLogsPage() {
  const { key } = useProjectViewKey("organization", "audit-search");
  return (
    <TenantAdminGuard>
      <AuditLogsContent key={key} searchKey={key} />
    </TenantAdminGuard>
  );
}

function AuditLogsContent({ searchKey }: { searchKey: string }) {
  const { tenant } = useTenant();
  const id = useId();
  const [{ applied, params }, setSearch] = useState(() =>
    readAuditSearch(searchKey),
  );
  const [filters, setFilters] = useState<AuditFilters>(applied);
  const [error, setError] = useState("");
  const dialogFocus = useDialogReturnFocus();
  const [selected, setSelected] = useState<AuditLogRead | null>(null);
  const logs = useQuery({
    queryKey: ["audit-logs", tenant?.id, searchKey, params],
    queryFn: ({ signal }) =>
      listAuditLogsTenantsCurrentAuditLogsGet(params, { signal }),
    enabled: Boolean(tenant),
    retry: false,
  });
  const options = useQuery({
    queryKey: ["audit-logs", tenant?.id, "filter-options"],
    queryFn: ({ signal }) =>
      readAuditLogFilterOptionsTenantsCurrentAuditLogsFilterOptionsGet({
        signal,
      }),
    enabled: Boolean(tenant),
    retry: false,
  });
  const names = {
    actor: (options.data?.actors ?? []).map(({ id, name, is_active }) => ({
      id,
      name,
      note: is_active ? undefined : "退会済み",
    })),
    project: (options.data?.projects ?? []).map(({ id, name, is_active }) => ({
      id,
      name,
      note: is_active ? undefined : "削除済み",
    })),
  };
  const appliedText = (key: keyof AuditFilters) => {
    const value = applied[key].trim();
    if (key !== "actor" && key !== "project") return value;
    return (
      names[key].find((option) => String(option.id) === value)?.name ??
      `番号 ${value}`
    );
  };
  const page = params.page ?? 1;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setSearch(applyAuditSearch(searchKey, filters));
      setError("");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "検索条件を確認してください。",
      );
    }
  }
  function reset() {
    setFilters(EMPTY_FILTERS);
    setSearch(applyAuditSearch(searchKey, EMPTY_FILTERS));
    setError("");
  }
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title="監査ログ"
        description={`${tenant?.name ?? "現在の組織"}で記録された重要操作を確認します。`}
        actions={
          <Button asChild variant="outline">
            <Link href="/organization">組織管理へ戻る</Link>
          </Button>
        }
      />
      <form onSubmit={submit} className="flex flex-col gap-3">
        <FieldGroup className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {fields.map(([key, label, type, placeholder]) => (
            <Field key={key}>
              <FieldLabel htmlFor={`${id}-${key}`}>{label}</FieldLabel>
              {type === "name" ? (
                <NameSelect
                  id={`${id}-${key}`}
                  label={label}
                  value={filters[key]}
                  options={names[key]}
                  isLoading={options.isPending}
                  onChange={(value) =>
                    setFilters((current) => ({ ...current, [key]: value }))
                  }
                />
              ) : (
                <Input
                  id={`${id}-${key}`}
                  type={type}
                  placeholder={placeholder}
                  value={filters[key]}
                  maxLength={key === "event" ? 100 : undefined}
                  list={key === "event" ? `${id}-events` : undefined}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      [key]: event.target.value,
                    }))
                  }
                />
              )}
            </Field>
          ))}
        </FieldGroup>
        <datalist id={`${id}-events`}>
          {Object.entries(EVENT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </datalist>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit">絞り込む</Button>
          <Button type="button" variant="outline" onClick={reset}>
            条件をクリア
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={logs.isFetching}
            onClick={() => void logs.refetch()}
          >
            再読み込み
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          日付は端末のタイムゾーンで、終了日まで含めて検索します。
        </p>
        {options.isError ? (
          <DataLoadError
            resourceName="操作者と案件の候補"
            error={options.error}
            onRetry={() => void options.refetch()}
            isRetrying={options.isFetching}
          />
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </form>
      <AppliedFilters
        onReset={reset}
        returnFocus={() => document.getElementById(id + "-from")?.focus()}
        filters={fields.flatMap(([key, label]) =>
          applied[key].trim()
            ? [
                {
                  key,
                  label: label + " " + appliedText(key),
                  onRemove: () => {
                    const next = { ...applied, [key]: "" };
                    setSearch(applyAuditSearch(searchKey, next));
                    setFilters((current) => ({ ...current, [key]: "" }));
                    setError("");
                  },
                },
              ]
            : [],
        )}
      />
      <p className="text-sm text-muted-foreground">
        本文・接続情報は表示しません。組織に紐づかないログイン記録などは、この一覧の対象外です。
      </p>
      {logs.isPending ? (
        <Skeleton className="h-64" />
      ) : logs.isError ? (
        <DataLoadError
          resourceName="監査ログ"
          error={logs.error}
          onRetry={() => void logs.refetch()}
          isRetrying={logs.isFetching}
        />
      ) : logs.data.items.length === 0 ? (
        <EmptyState message="条件に一致する監査ログはありません。" />
      ) : (
        <div className="flex min-w-0 flex-col gap-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {logs.data.total}件 · 既定は新しい記録から表示
          </p>
          <EntityListTable
            projectId="organization"
            preference="audit"
            label="監査ログ"
            rows={logs.data.items}
            {...auditColumns}
            identifier="time"
            title="action"
            pinnable="action"
            actionLabel="詳細"
            rowActions={(row) => (
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`監査ログ ${row.id} の詳細`}
                onClick={(event) => {
                  dialogFocus.remember(event.currentTarget);
                  setSelected(row);
                }}
              >
                詳細
              </Button>
            )}
            emptyMessage="条件に一致する監査ログはありません。"
          />
        </div>
      )}
      <nav aria-label="監査ログのページ">
        <fieldset disabled={logs.isFetching} className="min-w-0">
          <DataPagination
            page={page}
            pageSize={params.page_size ?? 25}
            maxPage={AUDIT_MAX_PAGE}
            currentCount={logs.data?.items.length ?? 0}
            showCount={false}
            {...(logs.data ? { total: logs.data.total } : { hasMore: false })}
            onPageChange={(next) =>
              setSearch(applyAuditSearch(searchKey, applied, next))
            }
          />
        </fieldset>
      </nav>
      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent onCloseAutoFocus={dialogFocus.onCloseAutoFocus}>
          <DialogHeader>
            <DialogTitle>監査ログの詳細</DialogTitle>
            <DialogDescription>
              記録ID {selected?.id} ·
              表示する補足情報は項目名・権限・数値に限定しています。
            </DialogDescription>
          </DialogHeader>
          {selected ? (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
              <dt className="text-muted-foreground">日時</dt>
              <dd>{date(selected.created_at)}</dd>
              <dt className="text-muted-foreground">操作</dt>
              <dd className="break-words">
                {eventLabel(selected.event_type)}
                {eventLabel(selected.event_type) !== selected.event_type && (
                  <>
                    <br />
                    {selected.event_type}
                  </>
                )}
              </dd>
              <dt className="text-muted-foreground">操作者</dt>
              <dd className="break-words">
                {actor(selected)}
                {selected.actor_user_id !== null
                  ? `（ID ${selected.actor_user_id}）`
                  : ""}
              </dd>
              <dt className="text-muted-foreground">案件</dt>
              <dd className="break-words">{project(selected)}</dd>
              <dt className="text-muted-foreground">対象</dt>
              <dd>
                {selected.resource_type ?? "なし"}
                {selected.resource_id !== null
                  ? ` #${selected.resource_id}`
                  : ""}
              </dd>
              <dt className="text-muted-foreground">実行元</dt>
              <dd>{selected.source === "mcp" ? "MCP" : "アプリ・運用処理"}</dd>
              {Object.entries(selected.details).map(([key, value]) => (
                <div key={key} className="contents">
                  <dt className="text-muted-foreground">{detailLabel(key)}</dt>
                  <dd className="break-words">{detailValue(value)}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

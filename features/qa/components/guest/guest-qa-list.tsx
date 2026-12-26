"use client";

import { MessageCircleQuestionIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";

import { StatusIndicator } from "@/components/shared/display/status-badge";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useFreshShared } from "@/features/artifact-publications/hooks/use-fresh-shared";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import {
  listSharedQaItemsSharedProjectsParticipationIdQaItemsGet as listItems,
  summarizeSharedQaItemsSharedProjectsParticipationIdQaItemsSummaryGet as summarize,
} from "@/lib/api/generated/shared-qa/shared-qa";
import type { QaItemRead } from "@/lib/api/generated/model";
import { formatDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";

import {
  QA_SCOPES,
  QA_STATUS_LABELS,
  QA_STATUS_TONES,
  guestQaDetailHref,
  parseQaStatuses,
  type QaScope,
} from "../../lib/qa";
import { QaExportMenu } from "../sections/qa-export-menu";
import { GuestQaCreateDialog } from "./guest-qa-create-dialog";

const PAGE_SIZE = 20;
const STATUS_FILTERS = [
  { value: "open", label: "未解決" },
  { value: "all", label: "すべて" },
  { value: "resolved", label: "解決済み" },
  { value: "withdrawn", label: "取り下げ" },
] as const;

function isScope(value: string): value is QaScope {
  return QA_SCOPES.some((scope) => scope.value === value);
}

// 招待ゲストのQ&A一覧。顧客公開の質問だけがサーバーから返る。
export function GuestQaList({
  participationId,
  embedded = false,
}: {
  participationId: string;
  embedded?: boolean;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [rawScope, setScope] = useUrlFilterState("qaScope", "all");
  const [status, setStatus] = useUrlFilterState("qaStatus", "open");
  const [q, setQ] = useUrlFilterState("qaQ", "", 200);
  const [page, setPage] = useUrlFilterState("qaPage", 1);
  const [creating, setCreating] = useState(false);
  const scope: QaScope = isScope(rawScope) ? rawScope : "all";
  const root = useRef<HTMLDivElement>(null);
  const load = useCallback(
    async (signal: AbortSignal) => {
      const statuses = status === "all" ? undefined : parseQaStatuses(status);
      const [list, summary] = await Promise.all([
        listItems(
          participationId,
          {
            scope,
            q: q || undefined,
            status: statuses,
            page,
            page_size: PAGE_SIZE,
          },
          { signal },
        ),
        summarize(participationId, { scope, q: q || undefined }, { signal }),
      ]);
      return { list, summary };
    },
    [participationId, scope, status, q, page],
  );
  const mask = useCallback((hidden: boolean) => {
    if (root.current) root.current.hidden = hidden;
  }, []);
  const { value, error, refresh } = useFreshShared(
    JSON.stringify(["guest-qa", participationId, scope, status, q, page]),
    load,
    mask,
  );
  return (
    <div ref={root} className="grid min-w-0 grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {embedded ? (
          <p className="text-sm text-muted-foreground">
            プロジェクトの担当者との質問と回答です。
          </p>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-start justify-end gap-2">
          <QaExportMenu
            path={`/shared/projects/${participationId}/qa-items/export`}
            params={{
              scope,
              q: q || undefined,
              status: status === "all" ? undefined : parseQaStatuses(status),
            }}
            label=""
          />
          <Button onClick={() => setCreating(true)}>
            <MessageCircleQuestionIcon data-icon="inline-start" />
            質問する
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          className="max-w-full flex-wrap"
          aria-label="表示範囲"
          value={scope}
          onValueChange={(next) => {
            if (!next) return;
            setScope(next);
            setPage(1);
          }}
        >
          {QA_SCOPES.map((item) => (
            <ToggleGroupItem key={item.value} value={item.value}>
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <form
          role="search"
          className="flex min-w-0 flex-[1_1_12rem] items-center gap-2 sm:max-w-sm"
          onSubmit={(event) => {
            event.preventDefault();
            const keyword = new FormData(event.currentTarget).get("q");
            setQ(String(keyword ?? "").trim());
            setPage(1);
          }}
        >
          <Input
            key={q}
            name="q"
            aria-label="件名・本文で探す"
            placeholder="件名・本文で探す"
            defaultValue={q}
            maxLength={200}
          />
          <Button type="submit" variant="outline" size="icon" title="探す">
            <SearchIcon />
            <span className="sr-only">探す</span>
          </Button>
        </form>
      </div>
      <nav aria-label="状態" className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((item) => {
          const count =
            value &&
            (item.value === "open"
              ? value.summary.awaiting_answer +
                value.summary.awaiting_confirmation
              : item.value === "all"
                ? value.summary.total
                : value.summary[item.value]);
          return (
            <Button
              key={item.value}
              size="sm"
              variant={status === item.value ? "secondary" : "ghost"}
              aria-pressed={status === item.value}
              onClick={() => {
                setStatus(item.value);
                setPage(1);
              }}
            >
              {item.label}
              {typeof count === "number" ? (
                <span className="tabular-nums text-muted-foreground">
                  {count}
                </span>
              ) : null}
            </Button>
          );
        })}
      </nav>
      {error ? (
        <DataLoadError
          error={error}
          resourceName="Q&A"
          onRetry={() => void refresh()}
        />
      ) : !value ? (
        <Skeleton className="h-40" />
      ) : value.list.items.length ? (
        <>
          <ul
            aria-label="Q&A一覧"
            className="grid grid-cols-1 divide-y rounded-md border"
          >
            {value.list.items.map((item) => (
              <GuestQaRow
                key={item.id}
                item={item}
                href={guestQaDetailHref(participationId, item.id)}
                userId={user?.id}
              />
            ))}
          </ul>
          {value.list.total > PAGE_SIZE ? (
            <DataPagination
              page={page}
              pageSize={PAGE_SIZE}
              total={value.list.total}
              currentCount={value.list.items.length}
              onPageChange={setPage}
            />
          ) : null}
        </>
      ) : (
        <EmptyState
          className="rounded-md border border-dashed p-6 text-center"
          message={
            q || status !== "all" || scope !== "all"
              ? "条件に合うQ&Aはありません。"
              : "まだQ&Aはありません。確認したいことは「質問する」から送れます。"
          }
        />
      )}
      <GuestQaCreateDialog
        participationId={participationId}
        open={creating}
        onOpenChange={setCreating}
        onCreated={(item) =>
          router.push(guestQaDetailHref(participationId, item.id))
        }
      />
    </div>
  );
}

function GuestQaRow({
  item,
  href,
  userId,
}: {
  item: QaItemRead;
  href: string;
  userId?: number;
}) {
  const needsAnswer =
    item.status === "awaiting_answer" && item.answerer?.id === userId;
  const needsConfirmation =
    item.status === "awaiting_confirmation" && item.asker?.id === userId;
  return (
    <li className="grid gap-1.5 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
      <div className="grid min-w-0 gap-1">
        <Link
          href={href}
          prefetch={false}
          className="min-w-0 font-medium [overflow-wrap:anywhere] underline-offset-4 hover:underline"
        >
          <span className="me-2 font-mono text-xs text-muted-foreground">
            {item.qa_code}
          </span>
          {item.title}
        </Link>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>質問者：{item.asker?.name ?? "—"}</span>
          <span>回答者：{item.answerer?.name ?? "未定"}</span>
          {item.due_date ? (
            <span className={cn(item.is_overdue && "text-destructive")}>
              回答希望日：{formatDate(item.due_date)}
              {item.is_overdue ? "（期限超過）" : null}
            </span>
          ) : null}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {needsAnswer ? <Badge>あなたの回答待ち</Badge> : null}
        {needsConfirmation ? <Badge>あなたの確認待ち</Badge> : null}
        <StatusIndicator tone={QA_STATUS_TONES[item.status]}>
          {QA_STATUS_LABELS[item.status]}
        </StatusIndicator>
      </div>
    </li>
  );
}

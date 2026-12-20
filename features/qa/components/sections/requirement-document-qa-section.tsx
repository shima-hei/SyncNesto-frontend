"use client";

import Link from "next/link";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { useRef, useState } from "react";

import {
  InspectorFormRegistration,
  useInspectorFormGuard,
} from "@/components/shared/detail/inspector-form-guard";
import { ResponsiveInspector } from "@/components/shared/detail/responsive-inspector";
import { StatusIndicator } from "@/components/shared/display/status-badge";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { Button } from "@/components/ui/button";
import {
  canCreateQa,
  canLinkQaRequirement,
  canManageQa,
} from "@/features/auth/utils/authorization";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { usePageCorrection } from "@/hooks/use-page-correction";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { formatDate } from "@/lib/format/date";
import type { QaItemRead, QaItemReadStatus } from "@/lib/api/generated/model";
import { listQaItemsProjectsProjectIdQaItemsGet as listQaItems } from "@/lib/api/generated/qa/qa";

import {
  QA_OPEN_STATUSES,
  QA_STATUS_LABELS,
  QA_STATUS_TONES,
  qaDetailHref,
} from "../../lib/qa";
import { qaKeys } from "../../lib/qa-keys";
import { QaCreateForm } from "../forms/qa-create-form";
import { emptyQaItemValues } from "../forms/qa-item-fields";

const PAGE_SIZE = 10;
const CLOSED_STATUSES: QaItemReadStatus[] = ["resolved", "withdrawn"];

// 要件定義書の未決事項欄（OI-002）。紐付いたQ&A（移行した未決事項を含む）から作る。
// 追加は、この要件定義書を選び「承認前に解決が必要」をオンにしたQ&Aの登録になる。
export function RequirementDocumentQaSection({
  projectId,
  documentId,
  resolved,
  readOnly = false,
  onChanged,
}: {
  projectId: number;
  documentId: number;
  resolved?: boolean;
  // ゲスト種別は閲覧だけ（顧客公開のQ&AだけがAPIから返る）。
  readOnly?: boolean;
  onChanged?: () => void;
}) {
  const cache = useQueryClient();
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const [page, setPage] = useUrlFilterState(
    resolved === undefined
      ? "allQaPage"
      : resolved
        ? "resolvedQaPage"
        : "openQaPage",
    1,
  );
  const params = {
    requirement_document_id: documentId,
    status:
      resolved === undefined
        ? undefined
        : resolved
          ? CLOSED_STATUSES
          : QA_OPEN_STATUSES,
    sort: "code" as const,
    page,
    page_size: PAGE_SIZE,
  };
  const query = useQuery({
    queryKey: qaKeys.list(projectId, params),
    queryFn: ({ signal }) => listQaItems(projectId, params, { signal }),
    placeholderData: keepPreviousData,
  });
  usePageCorrection(page, setPage, PAGE_SIZE, {
    total: query.data?.total,
    isFetching: query.isFetching,
    isPlaceholderData: query.isPlaceholderData,
    error: query.error,
  });
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const guard = useInspectorFormGuard();
  const canLinkRequirement = canLinkQaRequirement(currentProjectRole);
  const canAdd =
    !readOnly && canCreateQa(currentProjectRole) && canLinkRequirement;
  const permissions = {
    canEditQuestion: true,
    canManage: canManageQa(currentProjectRole),
    canLinkRequirement,
  };
  const items = query.data?.items ?? [];

  return (
    <InspectorFormRegistration value={guard.register}>
      <section aria-label="未決事項" className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">
            未決事項
            {query.data ? (
              <span className="ml-2 font-normal text-muted-foreground tabular-nums">
                {query.data.total}件
              </span>
            ) : null}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            {readOnly ? null : (
              <Link
                className="rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                href={`/projects/joined/${projectId}/qa?requirementDocument=${documentId}`}
              >
                Q&Aで開く
              </Link>
            )}
            {canAdd ? (
              <Button
                ref={trigger}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setOpen(true)}
              >
                <PlusIcon data-icon="inline-start" />
                未決事項を追加
              </Button>
            ) : null}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          この要件定義書に紐付いたQ&Aです。回答・確認・解決はQ&Aで行います。
        </p>
        {query.isPending ? (
          <p className="text-sm text-muted-foreground">読み込み中…</p>
        ) : query.isError ? (
          <DataLoadError
            error={query.error}
            resourceName="未決事項"
            isRetrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        ) : items.length ? (
          <ul className="divide-y rounded-md border">
            {items.map((item) => (
              <QaRow key={item.id} projectId={projectId} item={item} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            {resolved === undefined
              ? "未決事項はありません。"
              : resolved
                ? "解決済みの未決事項はありません。"
                : "未解決の未決事項はありません。"}
          </p>
        )}
        {query.data && query.data.total > PAGE_SIZE ? (
          <DataPagination
            page={page}
            pageSize={PAGE_SIZE}
            total={query.data.total}
            currentCount={items.length}
            isFetching={query.isFetching}
            onPageChange={setPage}
          />
        ) : null}
      </section>
      <ResponsiveInspector
        projectId={projectId}
        preference="qa-pane"
        title="未決事項を追加"
        open={open}
        availableWidth={1}
        trigger={trigger}
        onOpenChange={(next) => {
          if (next) return;
          if (!guard.allowLeave()) return false;
          setOpen(false);
        }}
      >
        <QaCreateForm
          projectId={projectId}
          permissions={permissions}
          initialValues={{
            ...emptyQaItemValues,
            requirementDocumentId: documentId,
            blocksApproval: true,
          }}
          onCreated={async () => {
            await cache.invalidateQueries({ queryKey: qaKeys.all(projectId) });
            onChanged?.();
          }}
        />
      </ResponsiveInspector>
    </InspectorFormRegistration>
  );
}

function QaRow({ projectId, item }: { projectId: number; item: QaItemRead }) {
  return (
    <li className="grid gap-1 px-3 py-2 text-sm">
      <div className="flex min-w-0 items-start gap-2">
        <Link
          href={qaDetailHref(projectId, item.id)}
          className="min-w-0 flex-1 break-words underline-offset-2 hover:underline"
        >
          <span className="mr-2 text-muted-foreground tabular-nums">
            {item.qa_code}
          </span>
          {item.title}
        </Link>
        <StatusIndicator tone={QA_STATUS_TONES[item.status]}>
          {QA_STATUS_LABELS[item.status]}
        </StatusIndicator>
      </div>
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {item.blocks_approval ? (
          <span className="font-medium text-(--status-warning-fg)">
            承認前に解決が必要
          </span>
        ) : null}
        <span>回答者：{item.answerer?.name ?? "未割り当て"}</span>
        {item.due_date ? (
          <span className={item.is_overdue ? "text-destructive" : undefined}>
            回答希望日：{formatDate(item.due_date)}
          </span>
        ) : null}
        {item.legacy_open_issue_code ? (
          <span>移行元の未決事項：{item.legacy_open_issue_code}</span>
        ) : null}
      </p>
    </li>
  );
}

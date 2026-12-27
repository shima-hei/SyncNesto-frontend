"use client";
import { OverviewReturn } from "@/components/shared/navigation/overview-return";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useListReturnFocus } from "@/hooks/use-list-return-focus";
import { ChevronRightIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { RequirementProjectInbox } from "@/features/requirements/components/review/requirement-project-inbox";
import {
  useUrlFilterState,
  useViewDetailHref,
} from "@/hooks/use-url-filter-state";
import { PageHeader } from "@/components/shared/layout/page-header";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { listColumns } from "@/components/shared/grids/list-columns";
import type { FixedApprovalHistoryItem } from "@/lib/api/generated/model";
import { approvalKindLabels } from "@/features/guest-fixed-approvals/lib/display";
import { formatDateTime } from "@/lib/format/date";
import { listApprovals } from "../lib/api";
import {
  approvalPath,
  approvalUserLabel,
  evidenceIssues,
  statusLabels,
} from "../lib/display";
import { LegacyMigrationPanel } from "./legacy-migration-panel";
import { ChoiceField } from "./choice-field";
import { GridFilterChip } from "@/components/shared/grids/grid-filter-panel";
import { GridFilterPopover } from "@/components/shared/grids/grid-filter-popover";
import { GridToolbar } from "@/components/shared/grids/grid-toolbar";

const statusLabel = (item: FixedApprovalHistoryItem) =>
  item.migrated_to
    ? "新方式へ切替済み"
    : `${item.scheme === "legacy" ? "従来：" : ""}${statusLabels[item.status] ?? item.status}`;
const hasMismatch = (item: FixedApprovalHistoryItem) =>
  item.scheme === "legacy" &&
  evidenceIssues(item.evidence).some((issue) => issue.includes("異なり"));
const targetLabel = (item: FixedApprovalHistoryItem) =>
  (item.scheme === "legacy"
    ? "従来承認・対象版未固定"
    : (approvalKindLabels[item.target_kind] ?? "固定内容への判断")) +
  "・" +
  (item.audience === "guest" ? "外部依頼" : "社内記録");

export function ApprovalWorkspace({
  projectId,
  releaseId,
  legacyId,
  originImport,
  targetKind,
  sourceId,
}: {
  projectId: number;
  releaseId?: string;
  legacyId?: number;
  originImport?: string;
  targetKind?: string;
  sourceId?: number;
}) {
  const { user } = useAuth();
  const role = useCurrentProjectRole(projectId);
  const canManage =
    user?.user_type === "internal" &&
    !user.demo &&
    ["project_admin", "manager"].includes(
      role.currentProjectRole?.role?.key ?? "",
    );
  const [audience] = useUrlFilterState("audience", "");
  const [publicationId] = useUrlFilterState("publication_id", "");
  const [page, setPage] = useUrlFilterState("page", 1);
  const [status, setStatus] = useUrlFilterState("status", "");
  const [mine, setMine] = useUrlFilterState("mine", "");
  const [selectedLegacy] = useUrlFilterState("legacy", 0);
  const legacyHref = useViewDetailHref("legacy");
  const targetHref = (item: FixedApprovalHistoryItem) =>
    item.scheme === "legacy"
      ? legacyHref(item.id)
      : approvalPath(projectId, item.id);
  const archive = useRef<HTMLDetailsElement>(null);
  const preview = useRef<HTMLElement>(null);
  const previous = useRef(0);
  useEffect(() => {
    const lastId = previous.current;
    previous.current = selectedLegacy;
    if (!selectedLegacy && !lastId) return;
    const target = selectedLegacy
      ? preview.current
      : archive.current?.querySelector<HTMLAnchorElement>(
          `a[data-legacy-approval="${lastId}"]`,
        );
    if (!target) return;
    if (!selectedLegacy && archive.current) archive.current.open = true;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selectedLegacy]);
  const showWorkflow =
    user?.user_type === "internal" &&
    !user.demo &&
    !releaseId &&
    !legacyId &&
    !originImport &&
    !audience &&
    !publicationId &&
    (!targetKind || targetKind === "requirement_document");
  const documentHref =
    targetKind === "requirement_document" && sourceId
      ? `/projects/joined/${projectId}/requirements/${sourceId}?tab=approvals`
      : undefined;
  const history = useQuery({
    queryKey: [
      "approval-history",
      projectId,
      page,
      status,
      mine,
      targetKind,
      sourceId,
      audience,
      publicationId,
    ],
    queryFn: () =>
      listApprovals(projectId, {
        page,
        page_size: 20,
        status: status || undefined,
        mine: mine === "true",
        target_kind: targetKind,
        source_id: sourceId,
        audience:
          audience === "guest" || audience === "internal"
            ? audience
            : undefined,
        publication_id: publicationId || undefined,
      }),
    retry: false,
  });
  const remember = useListReturnFocus(
    archive,
    "approval-history",
    history.isSuccess && !history.isFetching,
  );
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <OverviewReturn projectId={projectId} />
      <PageHeader
        title="レビュー・承認一覧"
        description={documentHref ? "この要件定義書の承認依頼" : undefined}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link
                href={
                  documentHref ?? `/projects/joined/${projectId}/requirements`
                }
              >
                {documentHref ? "定義書に戻る" : "要件定義書"}
              </Link>
            </Button>
          </div>
        }
      />
      {showWorkflow ? (
        <RequirementProjectInbox
          projectId={projectId}
          documentId={documentHref ? sourceId : undefined}
        />
      ) : null}
      <details
        ref={archive}
        open={!showWorkflow || selectedLegacy > 0}
        className="min-w-0 rounded-md border px-3 py-2"
      >
        <summary className="cursor-pointer rounded-sm py-1 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
          従来の承認・その他の成果物
        </summary>
        <section
          aria-label="従来の承認依頼"
          className="mt-3 flex min-w-0 flex-col gap-4"
        >
          <GridToolbar label="承認依頼の絞り込み">
            <GridFilterPopover
              count={Number(mine === "true") + Number(Boolean(status))}
              conditions={[
                {
                  label: "表示する依頼",
                  controls: (close) => (
                    <ChoiceField
                      label="表示する依頼"
                      compact
                      value={mine || "all"}
                      onChange={(value) => {
                        setMine(value === "all" ? "" : value);
                        setPage(1);
                        close();
                      }}
                      choices={[
                        { value: "all", label: "すべての依頼" },
                        { value: "true", label: "自分への依頼・申請" },
                      ]}
                    />
                  ),
                },
                {
                  label: "状態",
                  controls: (close) => (
                    <ChoiceField
                      label="状態"
                      value={status || "all"}
                      onChange={(value) => {
                        setStatus(value === "all" ? "" : value);
                        setPage(1);
                        close();
                      }}
                      choices={[
                        { value: "all", label: "すべての状態" },
                        ...Object.entries(statusLabels).map(
                          ([value, label]) => ({
                            value,
                            label,
                          }),
                        ),
                      ]}
                    />
                  ),
                },
              ]}
            />
            {mine === "true" && (
              <GridFilterChip
                label="自分への依頼・申請"
                onClear={() => {
                  setMine("");
                  setPage(1);
                }}
              />
            )}
            {status && (
              <GridFilterChip
                label={statusLabels[status] ?? status}
                onClear={() => {
                  setStatus("");
                  setPage(1);
                }}
              />
            )}
            {mine === "true" && status && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setMine("");
                  setStatus("");
                  setPage(1);
                }}
              >
                フィルタをすべて解除
              </Button>
            )}
          </GridToolbar>
          {history.error ? (
            <DataLoadError
              error={history.error}
              isRetrying={history.isFetching}
              resourceName="承認依頼"
              onRetry={() => void history.refetch()}
            />
          ) : history.isPending ? (
            <p>依頼を読み込んでいます…</p>
          ) : history.data?.items.length ? (
            <>
              <EntityListTable
                projectId={projectId}
                preference="approval-history"
                sortParam="approvalSort"
                label="従来の承認・その他の成果物"
                getHref={({ item }) => targetHref(item)}
                onNavigate={({ item }) => {
                  if (item.scheme === "fixed") remember(item.id);
                }}
                linkOnly
                identifier="target"
                title="target"
                pinnable="state"
                rows={history.data.items.map((item) => ({
                  id: `${item.scheme}:${item.id}`,
                  item,
                }))}
                {...listColumns<
                  { id: string; item: FixedApprovalHistoryItem },
                  "target" | "state" | "approver" | "created"
                >("page", {
                  target: {
                    label: "対象",
                    width: 328,
                    required: true,
                    sortBy: ({ item }) => item.title,
                    text: ({ item }) => item.title + " " + targetLabel(item),
                    render: ({ item }) => (
                      <div className="whitespace-normal break-words">
                        <Link
                          href={targetHref(item)}
                          data-list-return={
                            item.scheme === "fixed" ? item.id : undefined
                          }
                          onNavigate={() => {
                            if (item.scheme === "fixed") remember(item.id);
                          }}
                          scroll={item.scheme !== "legacy"}
                          data-legacy-approval={
                            item.scheme === "legacy" ? item.id : undefined
                          }
                          aria-current={
                            item.scheme === "legacy" &&
                            Number(item.id) === selectedLegacy
                              ? "true"
                              : undefined
                          }
                          className="inline-flex max-w-full items-baseline gap-1 rounded-sm font-medium whitespace-normal break-words underline decoration-border underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          <span className="min-w-0">{item.title}</span>
                          <ChevronRightIcon
                            aria-hidden="true"
                            className="size-3 shrink-0 text-muted-foreground"
                          />
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {targetLabel(item)}
                        </p>
                        {item.migrated_to ? (
                          <Link
                            href={approvalPath(projectId, item.migrated_to)}
                            className="rounded-sm text-xs underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
                          >
                            切替先を確認
                          </Link>
                        ) : null}
                      </div>
                    ),
                  },
                  state: {
                    label: "状態",
                    width: 211,
                    required: true,
                    text: ({ item }) =>
                      statusLabel(item) +
                      (hasMismatch(item)
                        ? " 実操作者と指定先が異なります"
                        : ""),
                    render: ({ item }) => (
                      <div className="whitespace-normal">
                        <Badge
                          variant="outline"
                          className={
                            item.migrated_to
                              ? undefined
                              : item.status === "requested"
                                ? "border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]"
                                : undefined
                          }
                        >
                          {statusLabel(item)}
                        </Badge>
                        {hasMismatch(item) ? (
                          <p className="text-xs text-muted-foreground">
                            実操作者と指定先が異なります
                          </p>
                        ) : null}
                      </div>
                    ),
                  },
                  approver: {
                    label: "承認者",
                    width: 190,
                    text: ({ item }) =>
                      approvalUserLabel(
                        item.approver_name,
                        item.approver_id,
                        user?.id,
                      ),
                    render: ({ item }) => (
                      <p className="max-w-64 whitespace-normal break-words text-sm">
                        {approvalUserLabel(
                          item.approver_name,
                          item.approver_id,
                          user?.id,
                        )}
                      </p>
                    ),
                  },
                  created: {
                    label: "申請日時",
                    width: 188,
                    text: ({ item }) => formatDateTime(item.created_at),
                    sortBy: ({ item }) => item.created_at,
                  },
                })}
                emptyMessage="この条件に該当する依頼はありません。"
              />
              <DataPagination
                page={page}
                pageSize={20}
                total={history.data.total}
                currentCount={history.data.items.length}
                isFetching={history.isFetching}
                onPageChange={setPage}
              />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              この条件に該当する依頼はありません。
            </p>
          )}
        </section>
      </details>
      <details>
        <summary className="cursor-pointer rounded-sm text-sm text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          合意・承認の対象と従来記録について
        </summary>
        <Alert className="mt-3">
          <AlertTitle>
            要件・文書・設計・テスト設計への判断を区別します
          </AlertTitle>
          <AlertDescription>
            元の内容が更新されても、判断は保存時の内容に残ります。タスク完了・テスト合格・顧客公開を自動的に確定するものではありません。従来の記録は対象版が未固定で、詳細から元の記録と移行先を確認できます。
          </AlertDescription>
        </Alert>
      </details>
      {selectedLegacy > 0 ? (
        <section
          ref={preview}
          tabIndex={-1}
          aria-label={`従来承認 #${selectedLegacy}`}
          className="min-w-0 scroll-mt-20 rounded-md focus-visible:outline-2 focus-visible:outline-ring"
        >
          <LegacyMigrationPanel
            key={selectedLegacy}
            projectId={projectId}
            legacyId={selectedLegacy}
            canManage={!!canManage}
            importId={
              history.data?.items.find(
                (item) =>
                  item.scheme === "legacy" &&
                  Number(item.id) === selectedLegacy,
              )?.import_id
            }
          />
        </section>
      ) : null}
    </div>
  );
}

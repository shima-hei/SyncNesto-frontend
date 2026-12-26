import { useRef } from "react";
import { useGuestHistoryReturn } from "../hooks/use-guest-history-return";
import { guestHistoryKey } from "../lib/guest-history";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { PaginatedEmptyState } from "@/components/shared/navigation/paginated-empty-state";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { listColumns } from "@/components/shared/grids/list-columns";
import { displayDate } from "@/features/artifact-releases/lib/display";
import {
  approvalPath,
  statusLabels,
} from "@/features/fixed-approvals/lib/display";
import {
  requirementWorkflowHref,
  reviewRequestStatus,
} from "@/features/requirements/lib/requirement-workflow-review";
import type { GuestParticipationDecisionRead } from "@/lib/api/generated/model";
import { formatDateTime } from "@/lib/format/date";
import { listParticipationDecisions } from "../lib/access-api";

const pageSize = 20;
const states: Record<string, string> = {
  ...statusLabels,
  ...reviewRequestStatus,
  pending: "回答待ち",
  confirmed: "確認済み",
  changes_requested: "修正依頼",
};

function requestLabel(item: GuestParticipationDecisionRead) {
  if (item.kind === "review") return "認識合わせ";
  if (item.target_kind === "requirement") return "個別要件の合意";
  if (item.target_kind === "specification") return "設計書の正式承認";
  if (item.target_kind === "test_design") return "テスト設計書の正式承認";
  return "要件定義書の正式承認";
}

export function ParticipationDecisions({
  projectId,
  participationId,
  page,
  onPageChange,
}: {
  projectId: number;
  participationId: string;
  page: number;
  onPageChange: (page: number) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const query = useQuery({
    queryKey: [
      "guest-participation-decisions",
      projectId,
      participationId,
      page,
    ],
    queryFn: ({ signal }) =>
      listParticipationDecisions(
        projectId,
        participationId,
        { page, page_size: pageSize },
        { signal },
      ),
    retry: false,
    gcTime: 0,
  });
  const remember = useGuestHistoryReturn(
    root,
    projectId,
    participationId,
    "decisions",
    page,
    query.isSuccess && !query.isFetching,
  );
  const keyFor = (item: GuestParticipationDecisionRead) =>
    guestHistoryKey(
      participationId,
      "decisions",
      page,
      item.kind + ":" + item.id,
    );
  if (query.isError)
    return (
      <DataLoadError
        resourceName="判断依頼"
        error={query.error}
        isRetrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  if (!query.data) return <Skeleton className="h-16" />;
  if (!query.data.items.length)
    return (
      <PaginatedEmptyState
        page={page}
        total={query.data.total}
        message="閲覧できる判断依頼はありません。"
        isFetching={query.isFetching}
        onPageChange={onPageChange}
      />
    );
  return (
    <div ref={root} className="grid min-w-0 gap-3">
      <EntityListTable
        projectId={projectId}
        preference="guest-decisions"
        onNavigate={({ item }) => remember(keyFor(item))}
        label="判断依頼"
        sortParam="decisionSort"
        rows={query.data.items.map((item) => {
          const href =
            item.kind === "fixed_approval"
              ? approvalPath(projectId, item.id)
              : requirementWorkflowHref(projectId, item.id);
          const state =
            item.state === "cancelled"
              ? item.state
              : (item.response_state ?? item.state);
          const response =
            state === "requested" ? "回答待ち" : (states[state] ?? state);
          const access =
            item.access_state === "revoked"
              ? "共有取消済み"
              : item.access_state === "expired"
                ? "共有期限切れ"
                : undefined;

          return {
            id: `${item.kind}:${item.id}`,
            item,
            href,
            response,
            access,
          };
        })}
        identifier="title"
        title="title"
        pinnable="answer"
        {...listColumns<
          {
            id: string;
            item: GuestParticipationDecisionRead;
            href: string;
            response: string;
            access?: string;
          },
          "title" | "answer" | "due"
        >("page", {
          title: {
            label: "依頼・対象版",
            width: 227,
            required: true,
            text: ({ item }) =>
              [
                requestLabel(item),
                item.title,
                displayDate(item.captured_at) + "の版",
              ].join(" "),
            render: ({ item, href }) => (
              <div className="whitespace-normal break-words">
                <p className="text-xs text-muted-foreground">
                  {requestLabel(item)}
                </p>
                <Link
                  href={href}
                  data-list-return={keyFor(item)}
                  onNavigate={() => remember(keyFor(item))}
                  prefetch={false}
                  className="underline underline-offset-4"
                >
                  {item.title}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {displayDate(item.captured_at)}の版
                </p>
              </div>
            ),
          },
          answer: {
            label: "本人の回答",
            width: 192,
            required: true,
            text: ({ response, access, item }) =>
              [
                response,
                access,
                item.responded_at && formatDateTime(item.responded_at),
              ]
                .filter(Boolean)
                .join(" "),
            render: ({ response, access, item }) => (
              <div className="whitespace-normal">
                {response}
                {access && (
                  <p className="text-xs text-muted-foreground">{access}</p>
                )}
                {item.responded_at && (
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(item.responded_at)}
                  </p>
                )}
              </div>
            ),
          },
          due: {
            label: "回答期限",
            width: 180,
            text: ({ item }) =>
              item.decision_expires_at
                ? formatDateTime(item.decision_expires_at)
                : item.due_on
                  ? displayDate(item.due_on)
                  : "期限なし",
            sortBy: ({ item }) => item.decision_expires_at ?? item.due_on ?? "",
          },
        })}
        getHref={(row) => row.href}
        linkOnly
        emptyMessage="閲覧できる判断依頼はありません。"
      />
      {query.data.total > pageSize && (
        <DataPagination
          page={page}
          pageSize={pageSize}
          total={query.data.total}
          currentCount={query.data.items.length}
          onPageChange={onPageChange}
        />
      )}
    </div>
  );
}

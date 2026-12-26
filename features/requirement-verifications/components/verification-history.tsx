"use client";

import { ActivityTimelineItem } from "@/components/shared/detail/activity-timeline-item";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useTenant } from "@/features/tenants/providers/tenant-provider";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { formatDateTime } from "@/lib/format/date";
import { listRevisions } from "../lib/api";

export function VerificationHistory({
  projectId,
  planId,
  version,
}: {
  projectId: number;
  planId: string;
  version: number;
}) {
  const { user } = useAuth();
  const { tenant } = useTenant();
  const query = useInfiniteQuery({
    queryKey: [
      "verification-history",
      tenant?.id,
      user?.id,
      projectId,
      planId,
      version,
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      listRevisions(projectId, planId, { cursor: pageParam, page_size: 5 }),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    retry: false,
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>確認表の保存履歴</CardTitle>
        <CardDescription>
          誰が、いつ、どの確認項目を保存したかを確認できます。過去版は編集できません。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {query.isError ? (
          <DataLoadError
            error={query.error}
            isRetrying={query.isFetching}
            resourceName="確認表の保存履歴"
            onRetry={() => void query.refetch()}
          />
        ) : query.isPending ? (
          <p className="text-sm text-muted-foreground">保存履歴を読込中…</p>
        ) : (
          <ol aria-label="確認表の版別履歴" className="min-w-0 ps-1">
            {query.data.pages
              .flatMap((page) => page.items)
              .map((revision) => (
                <ActivityTimelineItem
                  key={revision.version}
                  actorLabel={revision.actor_name?.trim() || "操作者不明"}
                  occurredAt={revision.created_at}
                  timeLabel={formatDateTime(revision.created_at)}
                  actionLabel={
                    <>
                      確認表 {revision.version}版{" "}
                      <Badge variant="outline">
                        {revision.checklist.coverage ? "対応を確認" : "下書き"}
                      </Badge>
                    </>
                  }
                  detailLabel={
                    revision.version +
                    "版の確認項目（" +
                    (revision.checklist.rows?.length ?? 0) +
                    "件）"
                  }
                >
                  <div className="flex flex-col gap-3">
                    {revision.checklist.rows?.length ? (
                      revision.checklist.rows.map((row, index) => (
                        <section key={row.id} className="flex flex-col gap-1">
                          <p className="text-sm font-medium">
                            {index + 1}. {row.description || "確認内容は未入力"}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {row.method === "test"
                              ? "テスト"
                              : row.method === "manual"
                                ? "手動確認"
                                : row.method === "not_applicable"
                                  ? "対象外候補"
                                  : "方法は未設定"}
                          </p>
                          {row.reference?.text ? (
                            <blockquote className="border-l-2 pl-3 text-sm">
                              {row.reference.text}
                            </blockquote>
                          ) : null}
                          <p className="whitespace-pre-wrap break-words text-sm">
                            {row.manual_plan ||
                              row.not_applicable_reason ||
                              row.notes}
                          </p>
                          {row.targets?.length ? (
                            <p className="text-xs text-muted-foreground">
                              関連するテスト項目 {row.targets.length}件
                            </p>
                          ) : null}
                        </section>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        固定対象だけを指定した初版です。
                      </p>
                    )}
                  </div>
                </ActivityTimelineItem>
              ))}
          </ol>
        )}
        {query.hasNextPage ? (
          <Button
            variant="outline"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            続きの保存履歴を表示
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

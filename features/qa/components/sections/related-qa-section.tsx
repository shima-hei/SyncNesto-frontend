"use client";

import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircleQuestionIcon } from "lucide-react";
import { useRef, useState } from "react";

import {
  InspectorFormRegistration,
  useInspectorFormGuard,
} from "@/components/shared/detail/inspector-form-guard";
import { ResponsiveInspector } from "@/components/shared/detail/responsive-inspector";
import { StatusIndicator } from "@/components/shared/display/status-badge";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { Button } from "@/components/ui/button";
import {
  canCreateQa,
  canLinkQaRequirement,
  canManageQa,
} from "@/features/auth/utils/authorization";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { reverseQaLinksProjectsProjectIdQaLinksGet as reverseQaLinks } from "@/lib/api/generated/qa/qa";
import type { QaLinkCreate } from "@/lib/api/generated/model";

import { QA_STATUS_LABELS, QA_STATUS_TONES, qaDetailHref } from "../../lib/qa";
import { qaKeys } from "../../lib/qa-keys";
import { QaCreateForm } from "../forms/qa-create-form";

type Target = QaLinkCreate;

export const relatedQaKey = (projectId: number, target: Target) =>
  [...qaKeys.all(projectId), "related", target.kind, target.id] as const;

// 対象に関連付いたQ&Aと未解決件数（解決済み・取り下げ以外）。
export function useRelatedQa(projectId: number, target: Target) {
  return useQuery({
    queryKey: relatedQaKey(projectId, target),
    queryFn: ({ signal }) =>
      reverseQaLinks(
        projectId,
        { target_kind: target.kind, target_id: target.id },
        { signal },
      ),
    staleTime: 30_000,
  });
}

// 未解決件数を見出しなどに出す小さなボタン。押すと関連の表示へ移る。
export function RelatedQaCountButton({
  projectId,
  target,
  onClick,
}: {
  projectId: number;
  target: Target;
  onClick: () => void;
}) {
  const query = useRelatedQa(projectId, target);
  const unresolved = query.data?.unresolved_count ?? 0;
  return (
    <Button size="sm" variant="ghost" onClick={onClick}>
      <MessageCircleQuestionIcon data-icon="inline-start" />
      Q&A
      {unresolved ? (
        <span className="rounded-full bg-(--status-info-bg) px-1.5 text-xs text-(--status-info-fg) tabular-nums">
          未解決{unresolved}
        </span>
      ) : null}
    </Button>
  );
}

// 設計・タスクなどの詳細に置く関連Q&A。「質問する」はその項目を関連付けて登録する。
export function RelatedQaSection({
  projectId,
  target,
  targetLabel,
  heading = "関連Q&A",
}: {
  projectId: number;
  target: Target;
  targetLabel: string;
  heading?: string;
}) {
  const cache = useQueryClient();
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const query = useRelatedQa(projectId, target);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const guard = useInspectorFormGuard();
  const canAsk = canCreateQa(currentProjectRole);
  const permissions = {
    canEditQuestion: true,
    canManage: canManageQa(currentProjectRole),
    canLinkRequirement: canLinkQaRequirement(currentProjectRole),
  };

  return (
    <InspectorFormRegistration value={guard.register}>
      <section className="space-y-2 border-t pt-4">
        <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            {heading}
            {query.data ? (
              <span className="ml-2 font-normal text-muted-foreground">
                未解決 {query.data.unresolved_count}件
              </span>
            ) : null}
          </h2>
          {canAsk ? (
            <Button
              ref={trigger}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setOpen(true)}
            >
              <MessageCircleQuestionIcon data-icon="inline-start" />
              質問する
            </Button>
          ) : null}
        </div>
        {query.isPending ? (
          <p className="text-sm text-muted-foreground">読み込み中…</p>
        ) : query.isError ? (
          <DataLoadError
            error={query.error}
            resourceName="関連Q&A"
            isRetrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        ) : query.data.items.length ? (
          <ul className="divide-y">
            {query.data.items.map((item) => (
              <li key={item.id} className="flex items-start gap-2 py-2 text-sm">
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
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            関連するQ&Aはありません。
          </p>
        )}
      </section>
      {/* 詳細画面の中から開くため、横に並べず登録用のシートで開く。 */}
      <ResponsiveInspector
        projectId={projectId}
        preference="qa-pane"
        title="Q&Aを登録"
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
          link={{ target, label: targetLabel }}
          onCreated={() =>
            cache.invalidateQueries({ queryKey: qaKeys.all(projectId) })
          }
        />
      </ResponsiveInspector>
    </InspectorFormRegistration>
  );
}

"use client";

import Link from "next/link";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { LoadingState } from "@/components/shared/feedback/loading-state";
import { MarkdownPreview } from "@/components/shared/forms/markdown-textarea";

import { useQaItem } from "../../hooks/use-qa-item";
import { qaDetailHref } from "../../lib/qa";
import { QaAttributes } from "./qa-attributes";

// 一覧の右ペイン。読むための補助で、編集と状態操作は詳細ページで行う。
export function QaPreview({
  projectId,
  qaId,
}: {
  projectId: number;
  qaId: number;
}) {
  const query = useQaItem(projectId, qaId);
  if (query.error)
    return (
      <div className="p-4 pt-12">
        <DataLoadError
          error={query.error}
          resourceName="Q&A"
          isRetrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  const item = query.data;
  if (!item) return <LoadingState message="Q&Aを読み込み中です。" />;
  return (
    <div className="grid min-h-0 min-w-0 grid-cols-1 content-start gap-4 overflow-y-auto p-4 pt-12">
      <div className="grid gap-1">
        <p className="text-xs text-muted-foreground tabular-nums">
          {item.qa_code}
        </p>
        <h2 className="text-base font-semibold [overflow-wrap:anywhere]">
          <Link
            className="underline-offset-4 hover:underline"
            href={qaDetailHref(projectId, item.id)}
          >
            {item.title}
          </Link>
        </h2>
      </div>
      <QaAttributes projectId={projectId} item={item} />
      <section className="grid grid-cols-1 gap-2 border-t pt-4">
        <h3 className="text-sm font-semibold">質問内容</h3>
        {item.question.trim() ? (
          <MarkdownPreview value={item.question} className="min-h-0" />
        ) : (
          <p className="text-sm text-muted-foreground">
            質問内容はありません。
          </p>
        )}
      </section>
      <section className="grid grid-cols-1 gap-2 border-t pt-4">
        <h3 className="text-sm font-semibold">回答</h3>
        {item.answer?.trim() ? (
          <MarkdownPreview value={item.answer} className="min-h-0" />
        ) : (
          <p className="text-sm text-muted-foreground">
            まだ回答はありません。
          </p>
        )}
      </section>
      <Link
        className="w-fit text-sm font-medium text-primary underline-offset-4 hover:underline"
        href={qaDetailHref(projectId, item.id)}
      >
        詳細ページで回答・コメントする
      </Link>
    </div>
  );
}

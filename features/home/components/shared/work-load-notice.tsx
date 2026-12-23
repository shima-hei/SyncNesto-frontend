import { Button } from "@/components/ui/button";

import type { HomeWork } from "../../hooks/use-home-work";

// 取得できなかった種類を0件と見せないための案内。
export function WorkLoadNotice({ work }: { work: HomeWork }) {
  if (work.missing.length === 0 && !work.isStale) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-sm text-[var(--status-danger-fg)]"
    >
      <p className="min-w-0 wrap-anywhere">
        {work.missing.length > 0
          ? `${work.missing.join("、")}を読み込めませんでした。ここには含まれていません。`
          : "最新の情報を読み込めませんでした。前回の内容を表示しています。"}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="text-foreground"
        disabled={work.isRetrying}
        onClick={work.retry}
      >
        {work.isRetrying ? "再試行中…" : "再試行"}
      </Button>
    </div>
  );
}

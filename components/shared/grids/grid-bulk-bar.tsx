import type { ReactNode } from "react";

export function GridBulkBar({
  count,
  children,
  persistentAction,
  afterActions,
  idle,
  hideIdle = false,
  label = "一括操作",
}: {
  count: number;
  children?: ReactNode;
  persistentAction?: ReactNode;
  afterActions?: ReactNode;
  idle?: string;
  hideIdle?: boolean;
  label?: string;
}) {
  const showSelection = count > 0 || !hideIdle;
  const showRow = showSelection || Boolean(idle || afterActions);
  const status = idle ?? "行のチェックで一括操作";
  return (
    <div
      className={
        showRow
          ? "flex h-9 min-w-0 shrink-0 items-center gap-1 overflow-x-auto rounded-sm bg-muted/40 px-1.5 text-xs whitespace-nowrap [&>*]:shrink-0"
          : "contents"
      }
      aria-label={showSelection ? label : undefined}
    >
      {count ? (
        <>
          <strong role="status">{count}件選択中</strong>
          <span className="mr-1 text-muted-foreground">表示範囲のみ</span>
        </>
      ) : showSelection || idle ? (
        <span
          className="min-w-0 !shrink truncate text-muted-foreground"
          title={status}
          role={hideIdle ? "status" : undefined}
        >
          {status}
        </span>
      ) : null}
      {persistentAction}
      {!!count && children}
      {afterActions}
    </div>
  );
}

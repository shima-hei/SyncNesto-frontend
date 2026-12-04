import type { ReactNode } from "react";

export function GridBulkBar({
  count,
  children,
  persistentAction,
  afterActions,
  idle = "行のチェックで一括操作",
  label = "一括操作",
}: {
  count: number;
  children?: ReactNode;
  persistentAction?: ReactNode;
  afterActions?: ReactNode;
  idle?: string;
  label?: string;
}) {
  return (
    <div
      className="flex h-9 min-w-0 shrink-0 items-center gap-1 overflow-x-auto rounded-sm bg-muted/40 px-1.5 text-xs whitespace-nowrap [&>*]:shrink-0"
      aria-label={label}
    >
      {count ? (
        <>
          <strong role="status">{count}件選択中</strong>
          <span className="mr-1 text-muted-foreground">表示範囲のみ</span>
        </>
      ) : (
        <span
          className="min-w-0 !shrink truncate text-muted-foreground"
          title={idle}
        >
          {idle}
        </span>
      )}
      {persistentAction}
      {!!count && children}
      {afterActions}
    </div>
  );
}

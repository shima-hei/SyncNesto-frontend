import { cn } from "@/lib/utils";

export function SaveStatus({
  readOnly = false,
  saving = false,
  conflict = false,
  failed = false,
  dirty = false,
  version,
}: {
  readOnly?: boolean;
  saving?: boolean;
  conflict?: boolean;
  failed?: boolean;
  dirty?: boolean;
  version?: number;
}) {
  const label = readOnly
    ? "閲覧専用"
    : saving
      ? "保存中…"
      : conflict
        ? "版の競合"
        : failed
          ? "保存失敗"
          : dirty
            ? "未保存"
            : version === undefined
              ? "保存済み"
              : `保存済み v${version}`;

  return (
    <span
      role="status"
      className={cn(
        "shrink-0 text-xs text-muted-foreground",
        !readOnly && !saving && (conflict || failed)
          ? "text-[var(--status-danger-fg)]"
          : !readOnly && !saving && dirty && "text-[var(--status-warning-fg)]",
      )}
    >
      {label}
    </span>
  );
}

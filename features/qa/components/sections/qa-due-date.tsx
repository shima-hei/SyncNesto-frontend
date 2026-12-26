import { StatusIndicator } from "@/components/shared/display/status-badge";
import type { QaItemRead } from "@/lib/api/generated/model";
import { formatDate } from "@/lib/format/date";

// 未解決で期限を過ぎた質問だけを強調する（解決済み・取り下げは強調しない）。
export function QaDueDate({
  item,
}: {
  item: Pick<QaItemRead, "due_date" | "is_overdue">;
}) {
  if (!item.due_date) return <span className="text-muted-foreground">—</span>;
  if (!item.is_overdue)
    return <span className="tabular-nums">{formatDate(item.due_date)}</span>;
  return (
    <StatusIndicator tone="warning">
      <span className="tabular-nums">{formatDate(item.due_date)}</span>
      <span>期限超過</span>
    </StatusIndicator>
  );
}

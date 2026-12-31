import {
  StatusBadge,
  StatusIndicator,
} from "@/components/shared/display/status-badge";

import { formatCalendarDate } from "@/features/home/lib/home-display";
import { daysUntil } from "../../lib/my-work";

export function DueLabel({
  dueDate,
  today,
}: {
  dueDate: string | null;
  today: string;
}) {
  if (dueDate === null)
    return <StatusBadge tone="neutral">期限なし</StatusBadge>;
  const days = daysUntil(dueDate, today);
  if (days < 0)
    return <StatusIndicator tone="warning">{-days}日超過</StatusIndicator>;
  return (
    <StatusBadge tone="neutral">
      {days === 0 ? "今日まで" : `期限 ${formatCalendarDate(dueDate, true)}`}
    </StatusBadge>
  );
}

import type {
  OverviewAttentionGroup,
  OverviewAttentionItem,
} from "@/lib/api/generated/model";

type AttentionKind = {
  label: string;
  // 絞り込んだ一覧。URLで絞れない一覧は filtered を false にして表記を分ける。
  path: string;
  filtered: boolean;
  // 期限を過ぎたことが条件の種類。件数の横に一番古い期限からの日数を出す。
  overdue?: boolean;
  // 担当者の考え方がある種類だけ、担当者を表示する。
  owned?: boolean;
  note?: string;
};

const taskNote = "一覧にはIssueも含まれます。";

export const attentionKinds: Record<string, AttentionKind> = {
  qa_blocks_approval: {
    label: "承認前に解決するQ&A",
    path: "/qa?status=open&blocksApproval=true",
    filtered: true,
    owned: true,
  },
  task_blocked: {
    label: "ブロック中のタスク",
    path: "/tasks?statuses=blocked",
    filtered: true,
    owned: true,
    note: taskNote,
  },
  task_overdue: {
    label: "期限超過のタスク",
    path: "/tasks?overdue=overdue",
    filtered: true,
    overdue: true,
    owned: true,
    note: taskNote,
  },
  test_failed_no_issue: {
    label: "Issue未登録のNG",
    path: "/test-cases",
    filtered: false,
  },
  qa_overdue: {
    label: "期限超過のQ&A",
    path: "/qa?overdue=true",
    filtered: true,
    overdue: true,
    owned: true,
  },
  issue_open: {
    label: "未解決のIssue",
    path: "/tasks?taskType=bug&excludeStatuses=done&excludeStatuses=cancelled",
    filtered: true,
    owned: true,
  },
  test_failed: {
    label: "Issue登録済みのNG",
    path: "/test-cases",
    filtered: false,
  },
  requirement_uncovered: {
    label: "テスト項目が未紐付けの要件",
    path: "/requirements",
    filtered: false,
  },
};

const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
const shortDate = (date: string) => {
  const [, month, date_] = date.split("-");
  return `${Number(month)}/${Number(date_)}`;
};

export type DueLabel = { text: string; overdue: boolean };

export function itemDue(
  item: Pick<OverviewAttentionItem, "due_date">,
  today: string,
): DueLabel | null {
  if (!item.due_date) return null;
  const late = day(today) - day(item.due_date);
  return late > 0
    ? { text: `${late}日超過`, overdue: true }
    : { text: `期限 ${shortDate(item.due_date)}`, overdue: false };
}

// 種類の枠に出す期限。期限超過の種類は全件で一番古い期限、ほかは代表の1件。
export function groupDue(
  group: Pick<
    OverviewAttentionGroup,
    "kind" | "total" | "oldest_due_date" | "items"
  >,
  today: string,
): DueLabel | null {
  if (attentionKinds[group.kind]?.overdue && group.oldest_due_date) {
    const late = day(today) - day(group.oldest_due_date);
    return {
      text: group.total === 1 ? `${late}日超過` : `最長${late}日`,
      overdue: true,
    };
  }
  return group.items[0] ? itemDue(group.items[0], today) : null;
}

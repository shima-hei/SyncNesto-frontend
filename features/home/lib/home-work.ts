import type { HomeDueCounts } from "@/lib/api/generated/model";

export type HomeWorkKind = "review" | "qa" | "task" | "todo";

export type HomeWorkItem = {
  key: string;
  kind: HomeWorkKind;
  kindLabel: string;
  code: string | null;
  title: string;
  projectId: number;
  projectName: string;
  dueDate: string | null;
  statusLabel: string | null;
  // 自分の対応を待っている人（例：「鈴木さんが回答待ち」）。
  waitingLabel: string | null;
  href: string;
  actionLabel: string;
  // 一覧から完了にできるToDoだけが持つ。
  completable: { id: number; version: number } | null;
};

export const HOME_WORK_FILTERS = [
  "all",
  "task",
  "todo",
  "qa",
  "review",
] as const;
export type HomeWorkFilter = (typeof HOME_WORK_FILTERS)[number];

// 同じ期限では、人を待たせている作業を先にする。
const kindOrder: Record<HomeWorkKind, number> = {
  review: 0,
  qa: 1,
  task: 2,
  todo: 3,
};

// 各APIは期限順（期限なしは最後）で返すため、合わせた上位limit件は正しい。
export function mergeHomeWork(lists: HomeWorkItem[][], limit: number) {
  return lists
    .flat()
    .sort((a, b) => {
      if (a.dueDate !== b.dueDate) {
        if (a.dueDate === null) return 1;
        if (b.dueDate === null) return -1;
        return a.dueDate < b.dueDate ? -1 : 1;
      }
      return kindOrder[a.kind] - kindOrder[b.kind];
    })
    .slice(0, limit);
}

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86400000;

// 今日から期限までの日数。超過は負の数。
export const daysUntil = (dueDate: string, today: string) =>
  dayNumber(dueDate) - dayNumber(today);

export function groupHomeWork(items: HomeWorkItem[], today: string) {
  const groups = [
    { id: "overdue", label: "期限超過", items: [] as HomeWorkItem[] },
    { id: "today", label: "今日まで", items: [] as HomeWorkItem[] },
    { id: "soon", label: "7日以内", items: [] as HomeWorkItem[] },
    { id: "later", label: "期限が先・期限なし", items: [] as HomeWorkItem[] },
  ];
  for (const item of items) {
    const days = item.dueDate === null ? null : daysUntil(item.dueDate, today);
    const index =
      days === null || days > 7 ? 3 : days > 0 ? 2 : days === 0 ? 1 : 0;
    groups[index].items.push(item);
  }
  return groups.filter((group) => group.items.length > 0);
}

export function sumDueCounts(counts: HomeDueCounts[]): HomeDueCounts {
  const days = new Map<string, number>();
  let overdue = 0;
  let laterOrNone = 0;
  for (const count of counts) {
    overdue += count.overdue;
    laterOrNone += count.later_or_none;
    for (const day of count.days)
      days.set(day.date, (days.get(day.date) ?? 0) + day.count);
  }
  return {
    overdue,
    days: [...days]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([date, count]) => ({ date, count })),
    later_or_none: laterOrNone,
  };
}

export function homeGreeting(hour: number) {
  if (hour >= 5 && hour < 11) return "おはようございます";
  if (hour >= 11 && hour < 18) return "こんにちは";
  return "お疲れさまです";
}

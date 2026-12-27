"use client";

import {
  mergeHomeWork,
  sumDueCounts,
  type HomeWorkFilter,
  type HomeWorkItem,
} from "../lib/home-work";
import {
  qaTodoWorkItem,
  requirementWorkItem,
  taskWorkItem,
} from "../lib/home-work-items";
import {
  HOME_WORK_LIMIT,
  useHomeQaTodo,
  useHomeRequirementWork,
  useHomeTasks,
} from "./use-home";

type Source = {
  label: string;
  items: HomeWorkItem[];
  query: {
    data: unknown;
    isError: boolean;
    isFetching: boolean;
    failureCount: number;
    errorUpdateCount: number;
    refetch: () => Promise<unknown>;
  };
};

// 3つのAPIの作業を期限順に合わせる。取得できない種類は0件とせず、missingで示す。
export function useHomeWork(timezone: string, canReview: boolean) {
  const tasks = useHomeTasks(timezone);
  const qaTodo = useHomeQaTodo(timezone);
  const review = useHomeRequirementWork(timezone, 1, canReview);

  const sources: Source[] = [
    {
      label: "タスク",
      items: tasks.data?.items.map(taskWorkItem) ?? [],
      query: tasks,
    },
    {
      label: "ToDo・Q&A",
      items: qaTodo.data?.items.map(qaTodoWorkItem) ?? [],
      query: qaTodo,
    },
    ...(canReview
      ? [
          {
            label: "レビュー・承認",
            items: review.data?.items.map(requirementWorkItem) ?? [],
            query: review,
          },
        ]
      : []),
  ];
  const missing = sources.filter(({ query }) => query.data === undefined);
  const failed = sources.filter(({ query }) => query.isError);

  const qaSummary = qaTodo.data?.summary;
  const counts: Record<HomeWorkFilter, number | null> = {
    all: null,
    task: tasks.data?.summary.total ?? null,
    todo: qaSummary?.todo_due ?? null,
    qa: qaSummary
      ? qaSummary.qa_awaiting_answer + qaSummary.qa_awaiting_confirmation
      : null,
    review: canReview ? (review.data?.total ?? null) : 0,
  };
  const dueCounts = [
    tasks.data?.due_counts,
    qaTodo.data?.due_counts,
    canReview ? review.data?.due_counts : undefined,
  ].filter((value) => value !== undefined);
  if (missing.length === 0)
    counts.all =
      (counts.task ?? 0) +
      (counts.todo ?? 0) +
      (counts.qa ?? 0) +
      (counts.review ?? 0);

  return {
    today: tasks.data?.today ?? qaTodo.data?.today ?? review.data?.today,
    // 届くたびに並びが動くと押し間違えるため、全種類の結果か失敗が出るまで待つ。
    // failureCountは再試行で0に戻るため、一度失敗した種類はerrorUpdateCountで見分ける。
    isReady: sources.every(
      ({ query }) =>
        query.data !== undefined ||
        query.failureCount > 0 ||
        query.errorUpdateCount > 0,
    ),
    items: mergeHomeWork(
      sources.map((source) => source.items),
      HOME_WORK_LIMIT,
    ),
    taskItems: sources[0].items,
    counts,
    dueCounts: sumDueCounts(dueCounts),
    // 一覧に出す範囲（7日以内）に入らないToDo。
    hiddenTodoCount: qaSummary ? qaSummary.todo_open - qaSummary.todo_due : 0,
    missing: missing.map((source) => source.label),
    isStale: failed.some(({ query }) => query.data !== undefined),
    isRetrying: [...missing, ...failed].some(({ query }) => query.isFetching),
    retry: () => {
      for (const { query } of new Set([...missing, ...failed]))
        void query.refetch();
    },
  };
}

export type HomeWork = ReturnType<typeof useHomeWork>;

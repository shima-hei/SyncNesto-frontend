"use client";

import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  SaveResultCheck,
  CreationMatches,
} from "@/components/shared/forms/save-result-check";
import { listTasksProjectsProjectIdTasksGet as listTasks } from "@/lib/api/generated/tasks/tasks";

export function TaskDuplicateCheck({
  projectId,
  title,
  storageError,
  onResume,
  intent = "duplicate",
}: {
  projectId: number;
  title: string;
  storageError: boolean;
  onResume: () => void;
  intent?: "duplicate" | "case-issue";
}) {
  const id = useId();
  const root = "/projects/joined/" + projectId + "/tasks";
  const lookup = useQuery({
    queryKey: ["task-duplicate-check", projectId, id, title],
    queryFn: ({ signal }) =>
      listTasks(projectId, { q: title, page: 1, page_size: 20 }, { signal }),
    refetchOnWindowFocus: false,
    retry: false,
    gcTime: 0,
  });
  const data = lookup.data;
  return (
    <SaveResultCheck
      fetching={lookup.isFetching}
      failed={lookup.isError}
      onRead={() => void lookup.refetch()}
      onResume={data ? onResume : undefined}
      resumeLabel={
        intent === "case-issue" ? "確認して編集に戻る" : "結果を確認して閉じる"
      }
      message={
        intent === "case-issue"
          ? storageError
            ? "Issue作成の応答を確認できません。確認状態を保存できないため、移動前にタスク一覧を確認してください。"
            : "Issue作成の応答を確認できません。作成済みなら、この画面を閉じて「既存Issueを紐付け」から選択してください。"
          : storageError
            ? "複製結果が不明です。確認状態をこの端末に保存できないため、移動前にタスク一覧を確認してください。"
            : "複製の応答を確認できませんでした。重複登録を防ぐため、複製を停止しています。"
      }
    >
      {data && (
        <>
          <p>
            「{title}
            」を検索しました。同名のタスクがある場合は、内容と作成日時を確認してください。
          </p>
          <CreationMatches
            matches={data.items.filter(
              (row) => row.project_id === projectId && row.title === title,
            )}
            more={data.total > data.items.length}
            detailHref={(taskId) => root + "/" + taskId}
            listHref={root + "?tab=list"}
            listLabel="タスク一覧を確認"
          />
        </>
      )}
    </SaveResultCheck>
  );
}

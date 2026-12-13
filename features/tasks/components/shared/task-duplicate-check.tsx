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
}: {
  projectId: number;
  title: string;
  storageError: boolean;
  onResume: () => void;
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
      resumeLabel="結果を確認して閉じる"
      message={
        storageError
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

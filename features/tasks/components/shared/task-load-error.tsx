import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import type { useProjectTask } from "../../hooks/use-task";

export function TaskLoadError({
  query,
}: {
  query: ReturnType<typeof useProjectTask>;
}) {
  if (!query.error)
    return <p role="alert">この案件でタスクを確認できません。</p>;
  return (
    <DataLoadError
      resourceName="タスク"
      error={query.error}
      isRetrying={query.isFetching}
      onRetry={() => void query.refetch()}
    />
  );
}

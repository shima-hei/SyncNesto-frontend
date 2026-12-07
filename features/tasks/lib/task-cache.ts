import type { QueryClient } from "@tanstack/react-query";

import type {
  GanttResponse,
  ReadGanttProjectsProjectIdGanttGetParams,
  TaskRead,
} from "@/lib/api/generated/model";
import {
  getGetEstimateWorksheetProjectsProjectIdEstimateWorksheetGetQueryKey,
  getListTaskEstimateMethodsProjectsProjectIdTaskEstimateMethodsGetQueryKey,
} from "@/lib/api/generated/task-estimates/task-estimates";
import {
  getListBoardsProjectsProjectIdBoardsGetQueryKey as getBoardListKey,
  getListRequirementTasksRequirementsRequirementIdTasksGetQueryKey as getRequirementTaskListKey,
  getListMilestonesProjectsProjectIdMilestonesGetQueryKey as getMilestoneListKey,
  getListTaskChangeLogsTasksTaskIdChangeLogsGetQueryKey as getTaskChangeLogListKey,
  getListTaskCommentsTasksTaskIdCommentsGetQueryKey as getTaskCommentListKey,
  getListTaskDependenciesTasksTaskIdDependenciesGetQueryKey as getTaskDependencyListKey,
  getListTasksProjectsProjectIdTasksGetQueryKey as getTaskListKey,
  getReadRequirementTaskProgressRequirementsRequirementIdTaskProgressGetQueryKey as getRequirementTaskProgressKey,
  getReadGanttProjectsProjectIdGanttGetQueryKey as getGanttKey,
  getReadTaskTasksTaskIdGetQueryKey as getTaskDetailKey,
  getEffortSummaryProjectsProjectIdTasksEffortSummaryGetQueryKey,
  getListPhasesProjectsProjectIdPhasesGetQueryKey,
} from "@/lib/api/generated/tasks/tasks";

export const invalidateTaskList = (
  queryClient: QueryClient,
  projectId: number,
) => {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: getTaskListKey(projectId) }),
    queryClient.invalidateQueries({ queryKey: ["home"] }),
  ]);
};

export const invalidateBoardList = (
  queryClient: QueryClient,
  projectId: number,
) => {
  return queryClient.invalidateQueries({
    queryKey: getBoardListKey(projectId),
  });
};

export const invalidateGantt = (
  queryClient: QueryClient,
  projectId: number,
) => {
  return queryClient.invalidateQueries({
    queryKey: getGanttKey(projectId),
  });
};

export const invalidateMilestoneList = (
  queryClient: QueryClient,
  projectId: number,
) => {
  return queryClient.invalidateQueries({
    queryKey: getMilestoneListKey(projectId),
  });
};

export const invalidateRequirementTaskList = (
  queryClient: QueryClient,
  requirementId: number,
) => {
  return queryClient.invalidateQueries({
    queryKey: getRequirementTaskListKey(requirementId),
  });
};

export const invalidateRequirementTaskProgress = (
  queryClient: QueryClient,
  requirementId: number,
) => {
  return queryClient.invalidateQueries({
    queryKey: getRequirementTaskProgressKey(requirementId),
  });
};

export const invalidateTaskDependencies = (
  queryClient: QueryClient,
  taskId: number,
) => {
  return queryClient.invalidateQueries({
    queryKey: getTaskDependencyListKey(taskId),
  });
};

export const invalidateTaskComments = (
  queryClient: QueryClient,
  taskId: number,
) => {
  return queryClient.invalidateQueries({
    queryKey: getTaskCommentListKey(taskId),
  });
};

export const invalidateTaskChangeLogs = (
  queryClient: QueryClient,
  taskId: number,
) => {
  return queryClient.invalidateQueries({
    queryKey: getTaskChangeLogListKey(taskId),
  });
};

export const invalidateTaskDetail = (
  queryClient: QueryClient,
  taskId: number,
) => {
  return queryClient.invalidateQueries({
    queryKey: getTaskDetailKey(taskId),
  });
};

export const invalidateTaskProjectSurfaces = (
  queryClient: QueryClient,
  projectId: number,
  options: {
    includeBoard?: boolean;
    includePhaseList?: boolean;
    refreshGantt?: boolean;
  } = {},
) => {
  const invalidations = [
    queryClient.invalidateQueries({
      queryKey:
        getGetEstimateWorksheetProjectsProjectIdEstimateWorksheetGetQueryKey(
          projectId,
        ),
    }),
    queryClient.invalidateQueries({
      queryKey:
        getListTaskEstimateMethodsProjectsProjectIdTaskEstimateMethodsGetQueryKey(
          projectId,
        ),
    }),
    queryClient.invalidateQueries({
      queryKey:
        getEffortSummaryProjectsProjectIdTasksEffortSummaryGetQueryKey(
          projectId,
        ),
    }),
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey[0];
        const data = query.state.data as TaskRead | TaskRead[] | undefined;
        return (
          typeof key === "string" &&
          (/^\/tasks\/\d+$/.test(key) ||
            /^\/requirements\/\d+\/tasks$/.test(key)) &&
          (Array.isArray(data)
            ? data.some((task) => task.project_id === projectId)
            : data?.project_id === projectId)
        );
      },
    }),
    invalidateTaskList(queryClient, projectId),
  ];

  if (options.refreshGantt !== false) {
    invalidations.push(invalidateGantt(queryClient, projectId));
  }
  if (options.includeBoard) {
    invalidations.push(invalidateBoardList(queryClient, projectId));
  }

  if (options.includePhaseList !== false) {
    invalidations.push(
      queryClient.invalidateQueries({
        queryKey: getListPhasesProjectsProjectIdPhasesGetQueryKey(projectId),
      }),
    );
  }

  return Promise.all(invalidations);
};

export function syncGanttAfterPlanningSave(
  queryClient: QueryClient,
  before: TaskRead,
  saved: TaskRead,
) {
  const projectKey = getGanttKey(saved.project_id);
  const needsRefetch = new Set<string>();
  const queries = queryClient.getQueryCache().findAll({ queryKey: projectKey });
  const includes = (
    task: TaskRead,
    params: ReadGanttProjectsProjectIdGanttGetParams,
  ) =>
    (params.assignee_id == null || params.assignee_id === task.assignee_id) &&
    (!params.start_date ||
      !task.due_date ||
      task.due_date >= params.start_date) &&
    (!params.end_date ||
      !task.start_date ||
      task.start_date <= params.end_date);
  for (const query of queries) {
    if (query.state.fetchStatus === "fetching")
      needsRefetch.add(query.queryHash);
    const params = (query.queryKey[1] ??
      {}) as ReadGanttProjectsProjectIdGanttGetParams;
    queryClient.setQueryData<GanttResponse>(query.queryKey, (current) => {
      if (!current) return current;
      const index = current.tasks.findIndex(({ id }) => id === saved.id);
      const included = includes(saved, params);
      if (index === -1) {
        // New range membership needs the server's persisted sibling ordering.
        if (included && !includes(before, params))
          needsRefetch.add(query.queryHash);
        return current;
      }
      if (current.tasks[index].version > saved.version) return current;
      const tasks = current.tasks.slice();
      if (included) tasks[index] = saved;
      else tasks.splice(index, 1);
      return { ...current, tasks };
    });
  }
  return queryClient.invalidateQueries({
    queryKey: projectKey,
    predicate: (query) => needsRefetch.has(query.queryHash),
  });
}

export const setTaskDetailCache = (
  queryClient: QueryClient,
  taskId: number,
  task: TaskRead,
) => {
  queryClient.setQueryData<TaskRead>(getTaskDetailKey(taskId), (current) =>
    current && current.version > task.version ? current : task,
  );
};

export const removeTaskDetailCache = (
  queryClient: QueryClient,
  taskId: number,
) => {
  queryClient.removeQueries({
    queryKey: getTaskDetailKey(taskId),
  });
};

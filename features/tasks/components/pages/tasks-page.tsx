"use client";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useTaskTypes } from "../../hooks/use-task-types";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { useListSearchInput } from "@/hooks/use-list-search-input";

import { useRef, useState } from "react";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { OverviewReturn } from "@/components/shared/navigation/overview-return";
import { useInspectorFormGuard } from "@/components/shared/detail/inspector-form-guard";
import { useCurrentRoute } from "@/hooks/use-current-route";
import { getTaskCreateHref } from "../../lib/task-create-route";
import {
  readTaskListColumns,
  taskControlColumnWidth,
  taskGridColumnDefinitions,
} from "../../lib/task-list-columns";
import { immediateGridFilter } from "@/components/shared/grids/grid-filter-popover";
import { OrderedGridColumnSettings } from "@/components/shared/grids/ordered-grid-column-settings";
import {
  GridDensityButton,
  useGridDensity,
} from "@/components/shared/grids/grid-density";
import { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";
import { useGridViewportWidth } from "@/hooks/use-grid-viewport-width";
import { TaskBatchCreate } from "../forms/task-batch-create";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  canCreateTask,
  canUpdateTask,
} from "@/features/auth/utils/authorization";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { useUrlTabState } from "@/hooks/use-url-tab-state";

import {
  ALL_OVERDUE,
  BOARD_SWIMLANE_OPTIONS,
  ALL_PRIORITIES,
  ALL_TYPES,
  SORT_OPTIONS,
  TaskFilters,
} from "./parts/task-page-controls";
import { BOARD_ORDER_OPTION } from "../../constants/task-view-options";
import { useCreateTask } from "../../hooks/use-create-task";
import { useTaskBoardColumns } from "../../hooks/use-task-board-columns";
import {
  TaskBoardDisplaySettings,
  useTaskBoardDisplaySettings,
} from "../board/task-board-display-settings";
import { useTaskListScope } from "../../hooks/use-task-list-scope";
import { useTaskStatusFilter } from "../../hooks/use-task-status-filter";
import {
  getTaskStatusQuery,
  getTaskStatusFilterLabel,
  TASK_HIERARCHY_OPTIONS,
} from "../../lib/task-list-filters";
import {
  clearTaskListFilters,
  clearTaskListFilter,
  type TaskListScope,
} from "../../lib/task-list-scope";
import { taskQueryHasFilters } from "../../lib/task-tree";
import { getPlanningHref } from "../../lib/planning-route";
import {
  defaultTaskFormValues,
  getChildTaskInitialValues,
} from "../../lib/task-mappers";
import {
  TASK_STATUS_OPTIONS,
  getTaskPriorityLabel,
} from "../../constants/task-options";
import {
  TaskQuickCreate,
  type TaskQuickCreateHandle,
} from "../forms/task-quick-create";
import { TaskUserSelectField } from "../forms/task-user-select-field";
import { TaskRequirementSelectField } from "../forms/task-requirement-select-field";
import {
  type BoardSwimlane,
  TasksBoardSection,
} from "../sections/tasks-board-section";
import { TaskListWorkbench } from "../sections/task-list-workbench";
import { TaskFilterSelect } from "./controls/task-filter-select";
import { TaskPhaseDialog } from "../sections/task-phase-dialog";
import { TaskListScopeNav } from "./controls/task-list-scope-nav";
import { AppliedFilters } from "@/components/shared/filters/applied-filters";
import { useTaskUserMap } from "../../hooks/use-task-user-map";
import { useRequirement } from "@/features/requirements/hooks/use-requirement";

const PAGE_SIZE = 20;
const TASK_TABS = ["list", "board"] as const;

type TasksPageProps = {
  projectId: number;
};

export function TasksPage({ projectId }: TasksPageProps) {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentRoute = useCurrentRoute();
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickStatus, setQuickStatus] = useState<string>();
  const quickTrigger = useRef<HTMLElement | null>(null);
  const quickCreate = useRef<TaskQuickCreateHandle>(null);
  const boardDisplay = useTaskBoardDisplaySettings(projectId);
  const [columnSetting, setColumnSetting] = useUrlFilterState("columns", "");
  const legacyColumns = columnSetting
    ? readTaskListColumns(columnSetting)
    : null;
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const canUpdate = canUpdateTask(currentProjectRole);
  const viewport = useGridViewportWidth();
  const layout = useOrderedGridColumns<keyof typeof taskGridColumnDefinitions>(
    projectId,
    "task-list-widths",
    taskGridColumnDefinitions,
    "id",
    "title",
    {
      titleFixedByDefault: true,
      fill: {
        available:
          viewport.width - (canUpdate ? 2 : 1) * taskControlColumnWidth,
        candidates: ["title"],
        visible: legacyColumns ? ["id", "title", ...legacyColumns] : undefined,
      },
    },
  );
  const [standardDensity, setDensity] = useGridDensity(projectId, "task-list");
  const columns = layout.columns.flatMap(({ id, visible }) =>
    id !== "id" &&
    id !== "title" &&
    (legacyColumns ? legacyColumns.includes(id) : visible)
      ? [id]
      : [],
  );
  const columnSettings = {
    ...layout,
    viewport,
    columns: layout.columns.map((column) => ({
      ...column,
      visible:
        column.id === "id" ||
        column.id === "title" ||
        columns.includes(column.id),
    })),
    onVisibility(id: keyof typeof taskGridColumnDefinitions, visible: boolean) {
      if (id === "id" || id === "title") return;
      layout.onVisibility(id, visible);
      if (legacyColumns) {
        const next = visible
          ? [...columns, id]
          : columns.filter((column) => column !== id);
        setColumnSetting(next.join(",") || "none");
      }
    },
    reset() {
      layout.reset();
      setColumnSetting("");
    },
  };
  const [activeTab, setActiveTab] = useUrlTabState({
    values: TASK_TABS,
    defaultValue: "list",
  });
  const planningHref = getPlanningHref(projectId, searchParams);
  const taskTypes = useTaskTypes(projectId);
  const [boardHasInput, setBoardHasInput] = useState(false);
  const boardGuard = useInspectorFormGuard(setBoardHasInput);
  const listNavigationGuard = useRef<(action: () => void) => void>((action) =>
    action(),
  );
  const listSelectionResetRef = useRef<() => void>(() => {});
  const [page, setPage] = useUrlFilterState("page", 1);
  const [q, setQ] = useUrlFilterState("q", "");
  const [searchInput, setSearchInput] = useListSearchInput(q);
  const [status, setStatus] = useTaskStatusFilter();
  const [priority, setPriority] = useUrlFilterState("priority", ALL_PRIORITIES);
  const [taskType, setTaskType] = useUrlFilterState("taskType", ALL_TYPES);
  const [overdue, setOverdue] = useUrlFilterState("overdue", ALL_OVERDUE);
  const [assigneeId, setAssigneeId] = useUrlFilterState(
    "assigneeId",
    searchParams.get("ganttAssigneeId") ??
      (searchParams.get("assignee") === "me" ? String(user?.id ?? "") : ""),
  );
  const [requirementId, setRequirementId] = useUrlFilterState(
    "requirementId",
    searchParams.get("ganttRequirementId") ?? "",
  );
  const [tag, setTag] = useUrlFilterState("tag", "");
  const [startDateFrom] = useUrlFilterState("startDateFrom", "");
  const [dueDateTo] = useUrlFilterState("dueDateTo", "");
  const [sort, setSort] = useUrlFilterState<
    (typeof SORT_OPTIONS)[number]["value"]
  >("sort", "updated_desc");
  const [boardSort, setBoardSort] = useUrlFilterState<
    typeof sort | typeof BOARD_ORDER_OPTION.value | ""
  >("boardSort", "");
  const appliedBoardSort =
    boardSort || (searchParams.has("sort") ? sort : BOARD_ORDER_OPTION.value);
  const [boardSwimlane, setBoardSwimlane] = useUrlFilterState<BoardSwimlane>(
    "boardSwimlane",
    "none",
  );
  const [boardCompleted, setBoardCompleted] = useUrlFilterState(
    "boardCompleted",
    "collapsed",
  );
  const isBoardCompletedCollapsed = boardCompleted !== "expanded";
  const canCreate = canCreateTask(currentProjectRole);
  const taskListScope = useTaskListScope(projectId, true);
  const { usersById } = useTaskUserMap(projectId);
  const selectedRequirementId = Number(requirementId);
  const { requirement: selectedRequirement } = useRequirement(
    projectId,
    selectedRequirementId || 0,
    {
      enabled:
        activeTab === "list" &&
        Number.isSafeInteger(selectedRequirementId) &&
        selectedRequirementId > 0 &&
        selectedRequirementId <= 2147483647,
    },
  );
  const taskQuery = {
    q: q || undefined,
    ...taskListScope.query,
    ...getTaskStatusQuery(status),
    task_type: taskType === ALL_TYPES ? undefined : taskType,
    priority: priority === ALL_PRIORITIES ? undefined : priority,
    assignee_id: assigneeId ? Number(assigneeId) : undefined,
    requirement_id: requirementId ? Number(requirementId) : undefined,
    tag: tag.trim() || undefined,
    start_date_from: startDateFrom || undefined,
    due_date_to: dueDateTo || undefined,
    overdue: overdue === ALL_OVERDUE ? undefined : overdue === "overdue",
    sort,
  };
  const board = useTaskBoardColumns(
    projectId,
    { ...taskQuery, sort: appliedBoardSort },
    isBoardCompletedCollapsed,
    activeTab === "board" &&
      (searchParams.get("assignee") !== "me" || Boolean(user)),
  );
  const {
    createTask,
    isPending: isCreatePending,
    error: createError,
  } = useCreateTask(projectId, "inline");
  const parentId =
    taskListScope.scope.kind === "children"
      ? taskListScope.scope.parentTaskId
      : null;
  const canCreateHere =
    canCreate && (!parentId || Boolean(taskListScope.parentTask));
  const initialValues = taskListScope.parentTask
    ? getChildTaskInitialValues(taskListScope.parentTask)
    : defaultTaskFormValues;
  const createHref = getTaskCreateHref(projectId, initialValues, currentRoute);
  const openQuick = (status?: string, trigger?: HTMLElement) => {
    if (quickOpen) {
      document.getElementById("new-task-title")?.focus();
      return;
    }
    quickTrigger.current =
      trigger ?? document.getElementById("open-task-quick-create");
    setQuickStatus(status);
    setQuickOpen(true);
  };
  const renderCreate = (visibleIds?: number[]) =>
    canCreateHere &&
    (quickOpen ? (
      <TaskQuickCreate
        key={parentId ?? "root"}
        projectId={projectId}
        titleId="new-task-title"
        label={
          quickStatus
            ? `新しいタスク · ${TASK_STATUS_OPTIONS.find((option) => option.value === quickStatus)?.label}`
            : parentId
              ? "新しい子タスク"
              : "新しいタスク"
        }
        initialValues={
          quickStatus
            ? { ...initialValues, status: quickStatus }
            : initialValues
        }
        submitTask={(values) =>
          createTask(values, { navigateAfterCreate: false })
        }
        isPending={isCreatePending}
        error={createError}
        visibleIds={visibleIds}
        focusOnOpen
        onClose={() => {
          setQuickOpen(false);
          setQuickStatus(undefined);
          requestAnimationFrame(() => {
            (quickTrigger.current?.isConnected
              ? quickTrigger.current
              : document.getElementById("open-task-quick-create")
            )?.focus();
          });
        }}
        guardNavigation={
          activeTab === "list"
            ? (action) => listNavigationGuard.current(action)
            : undefined
        }
        detailsRef={quickCreate}
      />
    ) : (
      <Button
        id="open-task-quick-create"
        type="button"
        variant="ghost"
        size="sm"
        className="h-9 justify-start"
        onClick={() => openQuick()}
      >
        <PlusIcon aria-hidden />
        {parentId ? "子タスクを追加" : "タスクを追加"}
      </Button>
    ));
  const handleSearch = () => {
    setPage(1);
    setQ(searchInput.trim());
  };

  const handleScopeChange = (scope: TaskListScope) => {
    taskListScope.setScope(scope);
    listSelectionResetRef.current();
  };
  const handleBrowseChildren = (taskId: number) =>
    handleScopeChange({ kind: "children", parentTaskId: taskId });
  const handleResetFilters = () => {
    const url = new URL(window.location.href);
    clearTaskListFilters(url.searchParams);
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
    setSearchInput("");
    listSelectionResetRef.current();
  };
  const handleRemoveFilter = (key: string) => {
    const url = new URL(window.location.href);
    clearTaskListFilter(url.searchParams, key);
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
    if (key === "q") setSearchInput("");
  };
  const appliedFilters = [
    { key: "q", label: q ? `検索:「${q}」` : "" },
    {
      key: "status",
      label:
        status.kind !== "all"
          ? `状態: ${getTaskStatusFilterLabel(status, TASK_STATUS_OPTIONS)}`
          : "",
    },
    {
      key: "hierarchy",
      label:
        taskListScope.hierarchy !== "all"
          ? `階層: ${TASK_HIERARCHY_OPTIONS.find((option) => option.value === taskListScope.hierarchy)?.label}`
          : "",
    },
    {
      key: "priority",
      label:
        priority !== ALL_PRIORITIES
          ? `優先度: ${getTaskPriorityLabel(priority)}`
          : "",
    },
    {
      key: "taskType",
      label: taskType !== ALL_TYPES ? `種別: ${taskTypes.name(taskType)}` : "",
    },
    {
      key: "assigneeId",
      label: assigneeId
        ? `担当: ${usersById.get(Number(assigneeId))?.name ?? "名称を確認できません"}`
        : "",
    },
    {
      key: "requirementId",
      label: requirementId
        ? `関連要件: ${selectedRequirement?.id === selectedRequirementId ? `${selectedRequirement.requirement_code} ${selectedRequirement.title}` : "内容を確認できません"}`
        : "",
    },
    { key: "overdue", label: overdue !== ALL_OVERDUE ? "期限超過" : "" },
    { key: "tag", label: tag ? `タグ: ${tag}` : "" },
    {
      key: "startDateFrom",
      label: startDateFrom ? `開始: ${startDateFrom}以降` : "",
    },
    { key: "dueDateTo", label: dueDateTo ? `終了予定: ${dueDateTo}以前` : "" },
  ]
    .filter((filter) => filter.label)
    .map((filter) => ({
      ...filter,
      onRemove: () => handleRemoveFilter(filter.key),
    }));

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <OverviewReturn projectId={projectId} />
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">タスク</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link
              href={planningHref}
              onNavigate={(event) => {
                if (activeTab !== "list") return;
                event.preventDefault();
                listNavigationGuard.current(() => router.push(planningHref));
              }}
            >
              計画を開く
            </Link>
          </Button>
          <TaskPhaseDialog projectId={projectId} />
          {canCreateHere && (
            <Button asChild size="sm">
              <Link
                href={createHref}
                aria-disabled={isCreatePending || undefined}
                onNavigate={(event) => {
                  event.preventDefault();
                  if (isCreatePending) return;
                  if (quickOpen && quickCreate.current) {
                    quickCreate.current.openDetailed();
                    return;
                  }
                  if (activeTab === "list")
                    listNavigationGuard.current(() => router.push(createHref));
                  else router.push(createHref);
                }}
              >
                <PlusIcon aria-hidden /> 詳細起票
              </Link>
            </Button>
          )}
        </div>
      </header>

      <Tabs
        value={activeTab}
        // 未保存時はフォーカス移動で破棄確認を出さず、クリック・Enter・Spaceで切り替える。
        activationMode={boardHasInput ? "manual" : "automatic"}
        onValueChange={(value) => {
          const switchTab = () => {
            setQuickOpen(false);
            setActiveTab(value);
          };
          if (activeTab === "list") listNavigationGuard.current(switchTab);
          else if (boardGuard.allowLeave()) switchTab();
        }}
      >
        <TabsList
          variant="line"
          className="flex h-auto w-fit flex-wrap justify-start"
        >
          <TabsTrigger value="list">一覧</TabsTrigger>
          <TabsTrigger value="board">ボード</TabsTrigger>
        </TabsList>

        <TaskFilters
          count={appliedFilters.filter((filter) => filter.key !== "q").length}
          extraConditions={[
            immediateGridFilter(
              "担当者",
              assigneeId,
              (value) => {
                setPage(1);
                setAssigneeId(value);
              },
              (value, change) => (
                <TaskUserSelectField
                  projectId={projectId}
                  label="担当者"
                  value={value}
                  placeholder="すべて"
                  onChange={change}
                />
              ),
            ),
            immediateGridFilter(
              "関連要件",
              requirementId,
              (value) => {
                setPage(1);
                setRequirementId(value);
              },
              (value, change) => (
                <TaskRequirementSelectField
                  projectId={projectId}
                  value={value}
                  placeholder="すべて"
                  onChange={change}
                />
              ),
            ),
            immediateGridFilter<string>(
              "階層の種類",
              taskListScope.hierarchy,
              taskListScope.setHierarchy,
              (value, change) => (
                <TaskFilterSelect
                  label="階層の種類"
                  value={value}
                  placeholder="階層の種類を選択"
                  allValue="all"
                  allLabel="すべての種類"
                  options={TASK_HIERARCHY_OPTIONS}
                  onValueChange={change}
                />
              ),
            ),
          ]}
          toolbarAction={
            activeTab === "list" ? (
              <div className="flex flex-wrap gap-2">
                <OrderedGridColumnSettings {...columnSettings} />
                <GridDensityButton
                  standard={standardDensity}
                  onChange={setDensity}
                />
                {canCreateHere && (
                  <TaskBatchCreate
                    key={parentId ?? "root"}
                    projectId={projectId}
                    parentTitle={taskListScope.parentTask?.title}
                    defaults={initialValues}
                  />
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button type="button" size="sm" variant="outline">
                      階層・スイムレーン
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="end"
                    className="w-[min(24rem,calc(100vw-2rem))] space-y-2"
                  >
                    <TaskListScopeNav
                      projectId={projectId}
                      {...taskListScope}
                      onScopeChange={handleScopeChange}
                      onHierarchyChange={taskListScope.setHierarchy}
                      onRetryParent={taskListScope.retryParent}
                    />
                    <TaskFilterSelect
                      label="スイムレーン"
                      value={boardSwimlane}
                      placeholder="スイムレーン"
                      options={BOARD_SWIMLANE_OPTIONS}
                      onValueChange={(value) =>
                        setBoardSwimlane(value as BoardSwimlane)
                      }
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setBoardCompleted(
                          isBoardCompletedCollapsed ? "expanded" : "collapsed",
                        )
                      }
                    >
                      {isBoardCompletedCollapsed ? "完了を表示" : "完了を隠す"}
                    </Button>
                  </PopoverContent>
                </Popover>
                <TaskBoardDisplaySettings {...boardDisplay} />
              </div>
            )
          }
          searchInput={searchInput}
          status={status}
          priority={priority}
          taskType={taskType}
          overdue={overdue}
          tag={tag}
          startDateFrom={startDateFrom}
          dueDateTo={dueDateTo}
          sort={activeTab === "board" ? appliedBoardSort : sort}
          board={activeTab === "board"}
          onSearchInputChange={setSearchInput}
          onSearch={handleSearch}
          onStatusChange={(value) => {
            setPage(1);
            setStatus(value);
          }}
          onPriorityChange={(value) => {
            setPage(1);
            setPriority(value);
          }}
          onTaskTypeChange={(value) => {
            setPage(1);
            setTaskType(value);
          }}
          onTagChange={(value) => {
            setPage(1);
            setTag(value);
          }}
          onDatesChange={(from, to) => {
            const url = new URL(window.location.href);
            url.searchParams.delete("page");
            if (from) url.searchParams.set("startDateFrom", from);
            else url.searchParams.delete("startDateFrom");
            if (to) url.searchParams.set("dueDateTo", to);
            else url.searchParams.delete("dueDateTo");
            window.history.replaceState(
              null,
              "",
              `${url.pathname}${url.search}${url.hash}`,
            );
          }}
          onOverdueChange={(value) => {
            setPage(1);
            setOverdue(value);
          }}
          onSortChange={(value) => {
            if (activeTab === "board") setBoardSort(value as typeof boardSort);
            else setSort(value as typeof sort);
          }}
        />
        <AppliedFilters
          filters={appliedFilters}
          hasUnappliedSearch={searchInput.trim() !== q}
          onReset={handleResetFilters}
        />

        <TabsContent
          forceMount
          value="list"
          className={activeTab === "list" ? "flex flex-col gap-2" : "hidden"}
        >
          {taskListScope.scope.kind === "children" ? (
            <TaskListScopeNav
              projectId={projectId}
              {...taskListScope}
              onScopeChange={handleScopeChange}
              onHierarchyChange={taskListScope.setHierarchy}
              onRetryParent={taskListScope.retryParent}
            />
          ) : null}
          <TaskListWorkbench
            renderCreate={renderCreate}
            columns={columns}
            columnLayout={columnSettings}
            standardDensity={standardDensity}
            selectionResetRef={listSelectionResetRef}
            enabled={
              activeTab === "list" &&
              (searchParams.get("assignee") !== "me" || Boolean(user))
            }
            navigationGuardRef={listNavigationGuard}
            key={projectId}
            projectId={projectId}
            query={{ ...taskQuery, page_size: PAGE_SIZE, page }}
            canUpdate={canUpdate}
            onPageChange={setPage}
          />
        </TabsContent>

        <TabsContent value="board" className="flex flex-col gap-2">
          {renderCreate(board.tasks.map((task) => task.id))}
          {taskListScope.scope.kind === "children" &&
            taskListScope.parentTask && (
              <p
                className="truncate text-xs text-muted-foreground"
                title={taskListScope.parentTask.title}
              >
                選択した親の子：{taskListScope.parentTask.title}
              </p>
            )}
          <p role="status" className="text-sm text-muted-foreground">
            {board.total === undefined
              ? "件数を確認中…"
              : `条件に合う全${board.total}件`}
            {` · カード表示${board.tasks.length}件`}
            {isBoardCompletedCollapsed
              ? ` · 完了・中止 ${board.folded ?? "…"}件を折り畳み`
              : ""}
          </p>
          <TasksBoardSection
            detailGuard={boardGuard}
            key={`${user?.id ?? "anonymous"}:${projectId}`}
            projectId={projectId}
            tasks={board.tasks}
            columns={board.columns}
            displayFields={boardDisplay.visible}
            canAppendToColumn={
              !taskQuery.root_only &&
              !taskQuery.parent_task_id &&
              !taskQueryHasFilters(taskQuery)
            }
            canPlaceCards={appliedBoardSort === BOARD_ORDER_OPTION.value}
            canUpdate={canUpdate}
            swimlane={boardSwimlane}
            isCompletedCollapsed={isBoardCompletedCollapsed}
            onBrowseChildren={handleBrowseChildren}
            onQuickCreate={canCreateHere ? openQuick : undefined}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

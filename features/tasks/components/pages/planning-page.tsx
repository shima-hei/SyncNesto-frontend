"use client";

import { useMemo, useRef, useState } from "react";
import { PlusIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { OverviewReturn } from "@/components/shared/navigation/overview-return";
import { PageHeader } from "@/components/shared/layout/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FieldGroup } from "@/components/ui/field";
import {
  canCreateTask,
  canUpdateTask,
} from "@/features/auth/utils/authorization";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useRegisterProjectView } from "@/features/projects/components/joined/project-view-navigation";
import {
  planningSubviewLinks,
  planningViewFromQuery,
} from "@/features/projects/constants/joined-project-navigation";
import { useProject } from "@/features/projects/hooks/use-project";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { useProjectViewPreference } from "@/hooks/use-project-view-preference";
import type { MilestoneRead, TaskRead } from "@/lib/api/generated/model";
import { useGetEstimateStandardProjectsProjectIdEstimateStandardGet } from "@/lib/api/generated/task-estimates/task-estimates";
import { useListAssumptionsProjectsProjectIdGanttAssumptionsGet } from "@/lib/api/generated/project-schedule/project-schedule";
import { toCalendarDate, toCalendarDateInput } from "@/lib/format/date";

import { useGantt } from "../../hooks/use-gantt";
import { useMilestones } from "../../hooks/use-milestones";
import { usePlanningPhases } from "../../hooks/use-planning-phases";
import { useTaskUserMap } from "../../hooks/use-task-user-map";
import { useTaskPlanning } from "../../hooks/use-task-planning";
import { useTaskStatusFilter } from "../../hooks/use-task-status-filter";
import {
  extendLegacyGanttRange,
  getTodayGanttRange,
} from "../../lib/gantt-range-controls";
import type { GanttEffortUnit } from "../../lib/gantt-display";
import { matchesTaskStatus } from "../../lib/task-list-filters";
import {
  getPlanningPhaseKey,
  getPlanningPhaseLabels,
  includeGanttAncestors,
  isUnscheduledTask,
} from "../../lib/planning-phases";
import { isOverdueAssumption } from "../gantt/gantt-assumptions";
import { TaskUserSelectField } from "../forms/task-user-select-field";
import { TaskRequirementSelectField } from "../forms/task-requirement-select-field";
import { TaskPlanningWorkspace } from "../gantt/task-planning-workspace";
import { GanttDependenciesView } from "../gantt/gantt-dependencies-view";
import { MilestoneDialogs } from "../sections/milestone-dialogs";
import { PlanningPhaseActions } from "../sections/planning-phase-actions";
import { PlanningEffortSummary } from "../sections/planning-effort-summary";
import type { SheetMethod } from "../../lib/estimate-worksheet";
import { EffortControls } from "../sections/effort-controls";
import {
  filterEffortTasks,
  initialEffortFilter,
  readEffortFilter,
  writeEffortFilter,
  type EffortFilter,
} from "../../lib/effort-workspace";
import {
  TaskEstimateWorkbench,
  mayLeaveEffortEditor,
} from "../sections/task-estimate-workbench";
import { TasksGanttSection } from "../sections/tasks-gantt-section";
import { GanttStatusFilters } from "./controls/gantt-status-filters";
import {
  GanttControls,
  GANTT_DISPLAY_OPTIONS,
} from "./parts/task-page-controls";

export function PlanningPage({ projectId }: { projectId: number }) {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const canCreate = canCreateTask(currentProjectRole);
  const canUpdate = canUpdateTask(currentProjectRole);
  const planning = useTaskPlanning(projectId);
  const { getTaskUserLabel } = useTaskUserMap(projectId);
  const page = useRef<HTMLDivElement>(null);
  const activeView = planningViewFromQuery(
    searchParams.get("planningView"),
    searchParams.get("effortView"),
  );
  const { project } = useProject(projectId);
  const hiddenInSidebar = project?.navigation?.items.some(
    ({ key, placement }) => key === "planning" && placement === "hidden",
  );
  const [unscheduledGroup, setUnscheduledGroup] = useState<string | null>(null);
  const goToView = (value: string, filter?: EffortFilter) => {
    const url = new URL(window.location.href);
    url.searchParams.set("planningView", value);
    url.searchParams.delete("effortView");
    if (filter) writeEffortFilter(url.searchParams, filter);
    window.history.pushState(null, "", url);
    if (value !== "gantt") setUnscheduledGroup(null);
  };
  function navigateViews(view: string) {
    if (
      view === activeView ||
      !planningSubviewLinks.some(({ value }) => value === view)
    )
      return;
    if (activeView === "estimate" && !mayLeaveEffortEditor()) return;
    goToView(view);
  }
  useRegisterProjectView(projectId, "planning", navigateViews);
  const panelLabel = (view: string) =>
    hiddenInSidebar
      ? {}
      : {
          "aria-labelledby": undefined,
          "aria-label": planningSubviewLinks.find(({ value }) => value === view)
            ?.label,
        };
  const effortFilter = useMemo(
    () => readEffortFilter(searchParams),
    [searchParams],
  );
  const setEffortFilter = (filter: EffortFilter) => {
    const url = new URL(window.location.href);
    writeEffortFilter(url.searchParams, filter);
    window.history.replaceState(null, "", url);
  };
  const [effortUnit, setEffortUnit] = useProjectViewPreference<GanttEffortUnit>(
    projectId,
    "gantt-effort-unit",
    "hours",
  );
  const [estimateView, setEstimateView] = useState<SheetMethod | "">("");
  const [effortRevision, setEffortRevision] = useState(0);
  const [linkedTask, setLinkedTask] = useUrlFilterState<number | null>(
    "estimateTask",
    null,
  );
  const [estimateTask, setEstimateTask] = useState<number | null>(null);
  const openTaskEstimate = (task: TaskRead) => {
    if (!mayLeaveEffortEditor()) return;
    planning.closeEditor();
    setEffortRevision((n) => n + 1);
    setLinkedTask(null);
    setEstimateTask(task.id);
    goToView("estimate", { ...initialEffortFilter, search: task.task_code });
  };
  const [search, setSearch] = useUrlFilterState("ganttSearch", "");
  const [focusTaskId, setFocusTaskId] = useUrlFilterState<number | null>(
    "ganttFocus",
    null,
  );
  const [phaseFilter, setPhaseFilter] = useUrlFilterState("ganttPhase", "");
  const [scheduleFilter, setScheduleFilter] = useUrlFilterState(
    "ganttSchedule",
    "",
  );
  const [quickOpen, setQuickOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useTaskStatusFilter();
  const ownTasks =
    searchParams.get("assignee") === "me" && !searchParams.has("assigneeId");
  const [assigneeId, setAssigneeId] = useUrlFilterState(
    "assigneeId",
    searchParams.get("assignee") === "me" ? String(user?.id ?? "") : "",
  );
  const [requirementId, setRequirementId] = useUrlFilterState(
    "requirementId",
    "",
  );
  const [ganttStartDate] = useUrlFilterState("ganttStartDate", "");
  const [todayStart, setTodayStart] = useState<string | null>(null);
  const [requestedEndDate] = useUrlFilterState("ganttEndDate", "");
  const customGanttRange = searchParams.get("ganttRangeMode") === "custom";
  const [unit, setGanttDisplayUnit] = useUrlFilterState(
    "ganttDisplayUnit",
    "week",
  );
  const ganttDisplayUnit =
    GANTT_DISPLAY_OPTIONS.find(({ value }) => value === unit)?.value ?? "week";
  const ganttEndDate = extendLegacyGanttRange(
    ganttStartDate,
    requestedEndDate,
    ganttDisplayUnit,
    customGanttRange,
  );
  const [milestoneCreateDialogOpen, setMilestoneCreateDialogOpen] =
    useState(false);
  const [milestoneListDialogOpen, setMilestoneListDialogOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] =
    useState<MilestoneRead | null>(null);
  const [deleteMilestoneTarget, setDeleteMilestoneTarget] =
    useState<MilestoneRead | null>(null);
  const { milestones } = useMilestones(projectId);
  const phases = usePlanningPhases(projectId);
  const assumptions = useListAssumptionsProjectsProjectIdGanttAssumptionsGet(
    projectId,
    {
      query: {
        enabled:
          activeView === "gantt" &&
          user?.user_type === "internal" &&
          scheduleFilter === "overdue",
        retry: false,
      },
    },
  );
  const standard = useGetEstimateStandardProjectsProjectIdEstimateStandardGet(
    projectId,
    { query: { enabled: activeView === "gantt", retry: false } },
  );
  const {
    gantt,
    isLoading: isGanttLoading,
    isFetching: isGanttFetching,
    isPlaceholderData: isGanttPlaceholder,
    error: ganttError,
    refetch: refetchGantt,
  } = useGantt(
    projectId,
    {
      start_date: ganttStartDate || undefined,
      end_date: ganttEndDate || undefined,
      assignee_id: assigneeId ? Number(assigneeId) : undefined,
      requirement_id: requirementId ? Number(requirementId) : undefined,
    },
    !ownTasks || Boolean(user),
  );
  const currentGantt = isGanttPlaceholder || ganttError ? null : gantt;
  const needsDependencyTasks = useMemo(() => {
    if (!currentGantt) return false;
    const ids = new Set(currentGantt.tasks.map((task) => task.id));
    return currentGantt.dependencies.some(
      (edge) =>
        ids.has(edge.predecessor_task_id) !== ids.has(edge.successor_task_id),
    );
  }, [currentGantt]);
  const remoteFilters = Boolean(
    ganttStartDate || ganttEndDate || assigneeId || requirementId,
  );
  const needsCompleteHierarchy =
    remoteFilters &&
    Boolean(
      currentGantt?.tasks.some(
        (task) => task.has_children || task.parent_task_id,
      ),
    );
  const projectGantt = useGantt(
    projectId,
    {},
    activeView !== "gantt" || needsDependencyTasks || needsCompleteHierarchy,
  );
  const effortTasks =
    projectGantt.isPlaceholderData || projectGantt.error
      ? undefined
      : projectGantt.gantt?.tasks;
  const filteredEffort = useMemo(
    () => filterEffortTasks(effortTasks ?? [], effortFilter, getTaskUserLabel),
    [effortTasks, effortFilter, getTaskUserLabel],
  );
  const needle = search.trim().toLocaleLowerCase();
  const searched =
    currentGantt && needle
      ? {
          ...currentGantt,
          tasks: currentGantt.tasks.filter((task) =>
            `${task.title} ${task.task_code} ${getTaskUserLabel(task.assignee_id)}`
              .toLocaleLowerCase()
              .includes(needle),
          ),
        }
      : currentGantt;
  const today = toCalendarDateInput(toCalendarDate(new Date()));
  const overdueTasks = new Set(
    (assumptions.data ?? [])
      .filter((item) => isOverdueAssumption(item, today))
      .flatMap((item) => item.task_ids ?? []),
  );
  const matches =
    searched && (statusFilter.kind !== "all" || phaseFilter || scheduleFilter)
      ? {
          ...searched,
          tasks: searched.tasks.filter(
            (task) =>
              matchesTaskStatus(statusFilter, task.status) &&
              (!phaseFilter || getPlanningPhaseKey(task) === phaseFilter) &&
              (scheduleFilter !== "unscheduled" || isUnscheduledTask(task)) &&
              (scheduleFilter !== "overdue" || overdueTasks.has(task.id)),
          ),
        }
      : searched;
  const locallyFiltered =
    Boolean(needle || phaseFilter || scheduleFilter) ||
    statusFilter.kind !== "all";
  const shown =
    matches && currentGantt && locallyFiltered && matches.tasks.length
      ? {
          ...matches,
          tasks: includeGanttAncestors(matches.tasks, currentGantt.tasks),
        }
      : matches;
  const setRange = (
    { startDate, endDate }: { startDate: string; endDate: string },
    customRange = false,
  ) => {
    const url = new URL(window.location.href);
    for (const [key, value] of [
      ["ganttStartDate", startDate],
      ["ganttEndDate", endDate],
      ["ganttRangeMode", customRange && (startDate || endDate) ? "custom" : ""],
    ]) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  };

  const effortControls = (
    <EffortControls
      value={effortFilter}
      onChange={(next) => {
        if (!mayLeaveEffortEditor()) return;
        setEstimateTask(null);
        setLinkedTask(null);
        if (document.querySelector('[data-effort-dirty="true"]'))
          setEffortRevision((n) => n + 1);
        setEffortFilter(next);
      }}
      phases={phases.data ?? []}
      tasks={effortTasks ?? []}
      userLabel={getTaskUserLabel}
    />
  );
  const rowStates = Object.values(planning.rows);
  const saveState = [
    ["pending", "保存中"],
    ["unknown", "結果不明"],
    ["conflict", "競合"],
    ["error", "保存失敗"],
    ["draft", "未保存"],
  ].flatMap(([state, label]) => {
    const count = rowStates.filter((row) => row.status === state).length;
    return count ? [`${label} ${count}件`] : [];
  });
  if (planning.batch.isPending) saveState.unshift("一括操作中");
  if (planning.batch.unknown) saveState.unshift("一括保存の結果不明");

  const ganttControls = (
    <GanttControls
      filterCount={
        [
          assigneeId,
          requirementId,
          phaseFilter,
          scheduleFilter,
          statusFilter.kind !== "all",
        ].filter(Boolean).length
      }
      canUpdate={canUpdate}
      startDate={ganttStartDate}
      endDate={ganttEndDate}
      customRange={customGanttRange}
      displayUnit={ganttDisplayUnit}
      search={search}
      gantt={shown}
      milestones={milestones}
      onRangeChange={setRange}
      onToday={() => {
        const today = getTodayGanttRange(ganttDisplayUnit);
        setTodayStart(today.startDate);
        setRange(today);
      }}
      onDisplayUnitChange={setGanttDisplayUnit}
      onSearchChange={setSearch}
      onOpenMilestoneList={() => setMilestoneListDialogOpen(true)}
      onOpenMilestoneCreate={() => setMilestoneCreateDialogOpen(true)}
      filterFields={
        <FieldGroup className="grid grid-cols-1 gap-2 sm:grid-cols-2 [&>*]:min-w-0">
          <div className="sm:col-span-2">
            <GanttStatusFilters
              filter={statusFilter}
              onChange={setStatusFilter}
            />
          </div>
          <TaskUserSelectField
            projectId={projectId}
            label="担当者"
            value={assigneeId}
            placeholder="すべて"
            onChange={setAssigneeId}
          />
          <TaskRequirementSelectField
            projectId={projectId}
            value={requirementId}
            placeholder="すべて"
            onChange={setRequirementId}
          />
          <label className="grid gap-1 text-xs">
            工程
            <select
              aria-label="工程で絞り込む"
              className="h-8 min-w-0 rounded-md border bg-background px-2"
              value={phaseFilter}
              onChange={(event) => setPhaseFilter(event.target.value)}
            >
              <option value="">すべて</option>
              {Array.from(
                getPlanningPhaseLabels(phases.data ?? []),
                ([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="grid gap-1 text-xs">
            日程
            <select
              aria-label="日程で絞り込む"
              className="h-8 min-w-0 rounded-md border bg-background px-2"
              value={scheduleFilter}
              onChange={(event) => setScheduleFilter(event.target.value)}
            >
              <option value="">すべて</option>
              <option value="unscheduled">未日程</option>
              {user?.user_type === "internal" && (
                <option value="overdue">前提の期限超過</option>
              )}
            </select>
          </label>
        </FieldGroup>
      }
      actions={
        canCreate ? (
          <Button
            type="button"
            size="sm"
            aria-label="タスクを追加"
            aria-controls="gantt-quick-task"
            aria-expanded={quickOpen}
            onClick={() => setQuickOpen(!quickOpen)}
          >
            <PlusIcon data-icon="inline-start" />{" "}
            <span className="hidden min-[600px]:@min-[38rem]/main:inline">
              タスクを追加
            </span>
          </Button>
        ) : null
      }
    />
  );
  const saveStatus =
    canUpdate && activeView === "gantt" ? (
      <span
        aria-label="タスク計画の保存状況"
        role="status"
        className="ml-auto shrink-0 rounded-sm border bg-muted/40 px-2 py-1 text-xs text-muted-foreground"
      >
        {saveState.length ? saveState.join(" / ") : "保存済み"}
      </span>
    ) : null;
  return (
    <div
      ref={page}
      tabIndex={-1}
      className={
        activeView === "gantt"
          ? "-mt-3 md:-mt-[18px] flex min-w-0 flex-col gap-1.5"
          : "flex min-w-0 flex-col gap-2"
      }
    >
      <OverviewReturn projectId={projectId} />
      {activeView !== "gantt" && <PageHeader title="計画" />}
      <TaskPlanningWorkspace
        planning={planning}
        canUpdate={canUpdate}
        effortUnit={effortUnit}
        estimateStandard={standard.data?.method}
        onOpenEstimate={openTaskEstimate}
      />
      <Tabs
        value={activeView}
        onValueChange={navigateViews}
        activationMode="manual"
        className="min-w-0 gap-1.5"
      >
        <div className="flex min-w-0 items-center gap-2">
          {activeView === "gantt" && (
            <h1 className="sr-only shrink-0 text-lg font-semibold sm:not-sr-only">
              計画
            </h1>
          )}
          {hiddenInSidebar && (
            <TabsList
              variant="line"
              aria-label="計画の画面"
              className="h-7 max-w-full justify-start overflow-x-auto border-b [&_[aria-selected=true]]:after:bg-[var(--status-info-chart)]"
            >
              {planningSubviewLinks.map(({ value, label }) => (
                <TabsTrigger key={value} value={value}>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          )}
          {saveStatus}
        </div>
        <TabsContent
          value="gantt"
          {...panelLabel("gantt")}
          forceMount
          className={activeView === "gantt" ? "min-w-0 space-y-2" : "hidden"}
        >
          {locallyFiltered && matches?.tasks.length === 0 && (
            <div className="flex items-center gap-2 text-sm">
              <span>条件に一致するタスクがありません。</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSearch("");
                  setPhaseFilter("");
                  setScheduleFilter("");
                  setStatusFilter({ kind: "all" });
                  setAssigneeId("");
                  setRequirementId("");
                }}
              >
                絞り込みを解除
              </Button>
            </div>
          )}
          {ganttError ? (
            <>
              {ganttControls}
              <DataLoadError
                resourceName="ガント"
                isRetrying={isGanttFetching}
                onRetry={() => void refetchGantt()}
              />
            </>
          ) : (
            <TasksGanttSection
              projectId={projectId}
              active={activeView === "gantt"}
              controls={ganttControls}
              focusTaskId={
                currentGantt?.tasks.find(
                  ({ id, task_code }) =>
                    id === focusTaskId && task_code === search,
                )?.id
              }
              planning={planning}
              canCreate={canCreate}
              quickOpen={quickOpen}
              effortUnit={effortUnit}
              setEffortUnit={setEffortUnit}
              visibilityScope={JSON.stringify([
                search,
                assigneeId,
                requirementId,
                ganttStartDate,
                ganttEndDate,
                statusFilter,
                phaseFilter,
                scheduleFilter,
              ])}
              phases={phases.data ?? []}
              gantt={shown}
              estimateStandard={standard.data?.method}
              hierarchyTasks={
                needsCompleteHierarchy
                  ? (effortTasks ?? currentGantt?.tasks)
                  : currentGantt?.tasks
              }
              canReorder={
                !locallyFiltered &&
                !assigneeId &&
                !requirementId &&
                !ganttStartDate &&
                !ganttEndDate
              }
              rangeTasks={locallyFiltered ? currentGantt?.tasks : undefined}
              dependencyTasks={
                needsDependencyTasks &&
                !projectGantt.error &&
                !projectGantt.isPlaceholderData
                  ? (projectGantt.gantt?.tasks ?? currentGantt?.tasks)
                  : currentGantt?.tasks
              }
              isLoading={
                isGanttLoading || isGanttPlaceholder || (ownTasks && !user)
              }
              displayUnit={ganttDisplayUnit}
              todayStart={todayStart}
              onTodayShown={() => setTodayStart(null)}
              displayStart={ganttStartDate}
              displayEnd={ganttEndDate}
              onRangeChange={(range) => setRange(range, true)}
              canUpdate={canUpdate}
              canReorderPhases={
                currentProjectRole?.role?.key === "project_admin"
              }
              unscheduledGroup={unscheduledGroup}
              onUnscheduledGroupChange={setUnscheduledGroup}
              onEstimate={openTaskEstimate}
              onMilestoneSelect={setEditingMilestone}
            />
          )}
        </TabsContent>
        <TabsContent value="dependencies" {...panelLabel("dependencies")}>
          <GanttDependenciesView
            projectId={projectId}
            gantt={projectGantt.gantt}
            isLoading={projectGantt.isLoading}
            hasError={Boolean(projectGantt.error)}
            onRetry={() => void projectGantt.refetch()}
            canUpdate={canUpdate}
            onLocate={(taskId) => {
              goToView("gantt");
              const task = projectGantt.gantt?.tasks.find(
                (row) => row.id === taskId,
              );
              if (task) {
                setRange({ startDate: "", endDate: "" });
                setStatusFilter({ kind: "all" });
                setAssigneeId("");
                setRequirementId("");
                setPhaseFilter("");
                setScheduleFilter("");
                setSearch(task.task_code);
                setFocusTaskId(task.id);
              }
            }}
          />
        </TabsContent>
        <TabsContent
          value="phases"
          {...panelLabel("phases")}
          forceMount
          className={activeView === "phases" ? "min-w-0" : "hidden"}
        >
          <PlanningPhaseActions
            key={`${user?.id ?? ""}:${projectId}:${currentProjectRole?.role?.key ?? ""}`}
            active={activeView === "phases"}
            projectId={projectId}
            userId={user?.id}
            phases={phases}
            tasks={effortTasks}
            canManage={currentProjectRole?.role?.key === "project_admin"}
            canUpdate={canUpdate}
            canCreate={canCreate}
            planning={planning}
          />
        </TabsContent>
        {activeView === "summary" && effortControls}
        {activeView !== "gantt" && projectGantt.error && (
          <DataLoadError
            error={projectGantt.error}
            resourceName="工程・工数のタスク"
            isRetrying={projectGantt.isFetching}
            onRetry={() => void projectGantt.refetch()}
          />
        )}
        {activeView !== "gantt" && !projectGantt.error && !effortTasks && (
          <p role="status">タスクを取得中…</p>
        )}
        <TabsContent
          value="estimate"
          {...panelLabel("estimate")}
          forceMount
          className={activeView === "estimate" ? "min-w-0" : "hidden"}
        >
          {effortTasks && (
            <TaskEstimateWorkbench
              view={estimateView}
              setView={setEstimateView}
              filters={activeView === "estimate" ? effortControls : null}
              planning={planning}
              key={effortRevision}
              tasks={filteredEffort}
              allTasks={effortTasks}
              phases={phases.data ?? []}
              linkedId={linkedTask}
              currentId={estimateTask}
              onSelect={(id) => {
                setLinkedTask(null);
                setEstimateTask(id);
              }}
              active={activeView === "estimate"}
              projectId={projectId}
              canUpdate={canUpdate}
              canConfirm={
                canUpdate && currentProjectRole?.role?.key === "project_admin"
              }
            />
          )}
        </TabsContent>
        <TabsContent
          value="summary"
          {...panelLabel("summary")}
          className="min-w-0"
        >
          {activeView !== "gantt" && effortTasks && (
            <PlanningEffortSummary
              projectId={projectId}
              filter={effortFilter}
              tasks={filteredEffort}
              phases={phases.data ?? []}
              userLabel={getTaskUserLabel}
              onDrill={(href) => {
                if (!mayLeaveEffortEditor()) return;
                setEstimateTask(null);
                setLinkedTask(null);
                setEffortRevision((n) => n + 1);
                window.history.pushState(null, "", href);
                setUnscheduledGroup(null);
                requestAnimationFrame(() =>
                  page.current?.focus({ preventScroll: true }),
                );
              }}
              onGantt={(id) => {
                setAssigneeId(String(id));
                goToView("gantt");
                requestAnimationFrame(() =>
                  page.current?.focus({ preventScroll: true }),
                );
              }}
            />
          )}
        </TabsContent>
      </Tabs>
      <MilestoneDialogs
        projectId={projectId}
        canUpdate={canUpdate}
        milestones={milestones}
        createOpen={milestoneCreateDialogOpen}
        listOpen={milestoneListDialogOpen}
        editingMilestone={editingMilestone}
        deleteTarget={deleteMilestoneTarget}
        onCreateOpenChange={setMilestoneCreateDialogOpen}
        onListOpenChange={setMilestoneListDialogOpen}
        onEditingMilestoneChange={setEditingMilestone}
        onDeleteTargetChange={setDeleteMilestoneTarget}
      />
    </div>
  );
}

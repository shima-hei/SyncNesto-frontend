import { type TasksGanttSectionProps } from "./gantt-section-props";
import { type useGanttTasks } from "./gantt-hierarchy";
import { type useGanttDependencies } from "./gantt-relations";

import { type useGanttViewport } from "./gantt-window";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { InspectorSheetContent } from "@/components/shared/detail/inspector-sheet-content";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Sheet, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useListNavigation } from "@/hooks/use-list-navigation";
import type { TaskRead } from "@/lib/api/generated/model";
import { type TaskPlanningController } from "../../../hooks/use-task-planning";
import { useTaskUserMap } from "../../../hooks/use-task-user-map";
import {
  GANTT_INSPECTOR_DESKTOP,
  GanttTaskInspector,
  type GanttInspectorSection,
} from "../../gantt/gantt-task-inspector";
import { TaskEditableSection } from "../../forms/task-editable-section";
import { EstimatePanel } from "../task-estimate-panel";
import { GanttParentEditor } from "../../gantt/gantt-parent-editor";
import { GanttDependencyInspection } from "../../gantt/gantt-dependency-inspection";

type InspectorIntent =
  | { kind: "close" }
  | { kind: "detail"; href: string }
  | { kind: "locate"; task: TaskRead; date?: string | null }
  | {
      kind: "task";
      id: number;
      field: GanttInspectorSection;
      trigger?: HTMLButtonElement;
      dependencyId?: number;
    };

export function useGanttInspector(
  props: TasksGanttSectionProps,
  links: ReturnType<typeof useGanttDependencies>,
  view: ReturnType<typeof useGanttViewport>,
  model: ReturnType<typeof useGanttTasks>,
) {
  const {
    projectId,
    planning,
    phases,
    canUpdate,
    estimateStandard,
    effortUnit,
    canReorderPhases,
    onEstimate,
  } = props;
  const {
    locateDependencyTask,
    activateDependency,
    clearDependency,
    hasDependencyOrigin,
    dependenciesByTask,
    dependencySnapshot,
    inspectedEdge,
  } = links;
  const { focusChart } = view;
  const {
    savedRecent,
    hierarchyById,
    incoming,
    planningRows,
    parentTaskIds,
    summaries,
    normallyVisible,
    descendantsOf,
  } = model;
  const { usersById, getTaskUserLabel } = useTaskUserMap(projectId);

  const planningPath = `/projects/joined/${projectId}/planning`;
  const router = useRouter();
  const { withReturn } = useListNavigation(planningPath);

  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [inspectorFocus, setInspectorFocus] = useState<{
    field: GanttInspectorSection;
    request: number;
  }>({ field: "heading", request: 0 });
  const [inspectorIntent, setInspectorIntent] = useState<InspectorIntent>();

  const [estimateRow, setEstimateRow] = useState<TaskRead>();

  const detailTrigger = useRef<HTMLButtonElement | null>(null);

  const finishInspectorIntent = (intent: InspectorIntent) => {
    setInspectorIntent(undefined);
    if (intent.kind === "detail") {
      router.push(intent.href);
    } else if (intent.kind === "locate") {
      setSelectedTaskId(null);
      locateDependencyTask(intent.task, intent.date);
    } else if (intent.kind === "task") {
      if (intent.dependencyId !== undefined)
        activateDependency(
          intent.dependencyId,
          intent.trigger ?? detailTrigger.current ?? undefined,
        );
      else if (intent.field !== "dependencies" && intent.id !== selectedTaskId)
        clearDependency(false);
      if (intent.trigger) detailTrigger.current = intent.trigger;
      setSelectedTaskId(intent.id);
      setInspectorFocus(({ request }) => ({
        field: intent.field,
        request: request + 1,
      }));
    } else {
      setSelectedTaskId(null);
      const restoreDependency = hasDependencyOrigin();
      clearDependency(restoreDependency);
      if (restoreDependency) return;
      requestAnimationFrame(() => {
        const trigger = detailTrigger.current;
        focusChart(trigger, true);
      });
    }
  };
  const guardInspector = (intent: InspectorIntent) => {
    if (selectedTaskId && planning.rows[selectedTaskId]) {
      setInspectorIntent(intent);
      return true;
    }
    return false;
  };
  const hasInspectorDraft =
    selectedTaskId != null && Boolean(planning.rows[selectedTaskId]);
  useEffect(() => {
    if (!hasInspectorDraft) return;
    const guardProjectSwitch = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        !(event.target instanceof Element)
      )
        return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.download || (link.target && link.target !== "_self"))
        return;
      const url = new URL(link.href, window.location.href);
      const destination = url.pathname.match(
        /^\/projects\/joined\/(\d+)(?:\/|$)/,
      );
      if (
        url.origin !== window.location.origin ||
        !destination ||
        Number(destination[1]) === projectId
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      setInspectorIntent({
        kind: "detail",
        href: url.pathname + url.search + url.hash,
      });
    };
    document.addEventListener("click", guardProjectSwitch, true);
    return () =>
      document.removeEventListener("click", guardProjectSwitch, true);
  }, [hasInspectorDraft, projectId]);
  const requestInspector = (intent: InspectorIntent) => {
    if (!guardInspector(intent)) finishInspectorIntent(intent);
  };
  const openTaskDetail = (
    id: number,
    trigger: HTMLButtonElement,
    field: GanttInspectorSection = "heading",
    dependencyId?: number,
  ) => {
    const intent = { kind: "task", id, field, trigger, dependencyId } as const;
    if (selectedTaskId === id) finishInspectorIntent(intent);
    else requestInspector(intent);
  };

  const inspectorTask =
    selectedTaskId == null
      ? undefined
      : savedRecent?.id === selectedTaskId &&
          savedRecent.version >=
            (hierarchyById.get(selectedTaskId)?.version ?? 0)
        ? savedRecent
        : (incoming.find((task) => task.id === selectedTaskId) ??
          hierarchyById.get(selectedTaskId) ??
          planningRows[selectedTaskId]?.baseline);

  const inspector = (
    <>
      {" "}
      {inspectorTask && (
        <GanttTaskInspector
          task={inspectorTask}
          summary={
            parentTaskIds.has(inspectorTask.id)
              ? summaries.get(inspectorTask.id)
              : undefined
          }
          phases={phases}
          planning={planning}
          editable={canUpdate && normallyVisible.has(inspectorTask.id)}
          estimateEditable={
            canUpdate &&
            estimateStandard === "simple" &&
            inspectorTask.estimated_basis === "own"
          }
          effortUnit={effortUnit}
          usersById={usersById}
          assigneeLabel={
            inspectorTask.assignee_id
              ? getTaskUserLabel(inspectorTask.assignee_id)
              : "未割り当て"
          }
          detailHref={withReturn(
            `/projects/joined/${projectId}/tasks/${inspectorTask.id}`,
          )}
          focus={inspectorFocus}
          onClose={() => requestInspector({ kind: "close" })}
          onDetail={(href) => guardInspector({ kind: "detail", href })}
          related={
            <GanttDependencyInspection
              taskId={inspectorTask.id}
              edges={dependenciesByTask.get(inspectorTask.id) ?? []}
              tasks={dependencySnapshot}
              selected={inspectedEdge}
              normallyVisible={normallyVisible}
              detailHref={withReturn(
                `/projects/joined/${projectId}/tasks/${inspectorTask.id}#task-dependencies`,
              )}
              onDetail={(href) => guardInspector({ kind: "detail", href })}
              onSelect={(edge) =>
                activateDependency(edge.id, detailTrigger.current ?? undefined)
              }
              onLocate={(task, date) => {
                if (window.matchMedia(GANTT_INSPECTOR_DESKTOP).matches)
                  locateDependencyTask(task, date);
                else requestInspector({ kind: "locate", task, date });
              }}
            />
          }
          advanced={
            canUpdate &&
            normallyVisible.has(inspectorTask.id) &&
            !planning.rows[inspectorTask.id] ? (
              <div className="flex flex-wrap items-center gap-1">
                <TaskEditableSection
                  key={inspectorTask.id}
                  task={inspectorTask}
                  section="title"
                  label="タスク名を編集"
                  canUpdate
                  presentation="popover"
                >
                  タスク名を編集
                </TaskEditableSection>
                <GanttParentEditor
                  task={inspectorTask}
                  descendants={descendantsOf(inspectorTask.id)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setEstimateRow(inspectorTask)}
                >
                  工数見積を開く
                </Button>
              </div>
            ) : undefined
          }
        />
      )}
    </>
  );
  const inspectorDialogs = (
    <>
      {" "}
      <AlertDialog
        open={Boolean(inspectorIntent)}
        onOpenChange={(open) => {
          if (!open) setInspectorIntent(undefined);
        }}
      >
        <GanttUnsavedChanges
          inspectorTask={inspectorTask}
          planning={planning}
          inspectorIntent={inspectorIntent}
          finishInspectorIntent={finishInspectorIntent}
        />
      </AlertDialog>
      <Sheet
        open={Boolean(estimateRow)}
        onOpenChange={(open) => {
          if (!open) setEstimateRow(undefined);
        }}
      >
        <InspectorSheetContent
          preference="task-detail"
          aria-describedby={undefined}
        >
          <SheetHeader>
            <SheetTitle>工数見積</SheetTitle>
          </SheetHeader>
          {estimateRow && (
            <div className="min-h-0 overflow-auto px-3">
              <EstimatePanel
                key={estimateRow.id}
                active
                projectId={projectId}
                task={
                  incoming.find((item) => item.id === estimateRow.id) ??
                  estimateRow
                }
                initialMethod={estimateStandard}
                canUpdate={canUpdate && !planning.rows[estimateRow.id]}
                canConfirm={canUpdate && canReorderPhases}
                onClose={() => setEstimateRow(undefined)}
              />
              {onEstimate && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEstimateRow(undefined);
                    onEstimate(estimateRow);
                  }}
                >
                  見積ワークシートを開く
                </Button>
              )}
            </div>
          )}
        </InspectorSheetContent>
      </Sheet>
    </>
  );
  return {
    openTaskDetail,
    getTaskUserLabel,
    usersById,
    selectedTaskId,
    finishInspectorIntent,
    requestInspector,
    withReturn,
    setEstimateRow,
    guardInspector,
    inspector,
    inspectorDialogs,
  } as const;
}

function GanttUnsavedChanges({
  inspectorTask,
  planning,
  inspectorIntent,
  finishInspectorIntent,
}: {
  inspectorTask: TaskRead | undefined;
  planning: TaskPlanningController;
  inspectorIntent: InspectorIntent | undefined;
  finishInspectorIntent: (intent: InspectorIntent) => void;
}) {
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>編集中の変更があります</AlertDialogTitle>
        <AlertDialogDescription>
          続行する前に変更を保存するか、入力を取り消してください。
        </AlertDialogDescription>
        {inspectorTask && planning.rows[inspectorTask.id]?.message && (
          <p className="text-xs text-destructive" role="status">
            {planning.rows[inspectorTask.id].message}
          </p>
        )}
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>編集を続ける</AlertDialogCancel>
        <Button
          type="button"
          variant="outline"
          disabled={
            !inspectorTask ||
            planning.rows[inspectorTask.id]?.status === "pending" ||
            planning.rows[inspectorTask.id]?.status === "unknown"
          }
          onClick={() => {
            if (!inspectorTask || !inspectorIntent) return;
            planning.discard(inspectorTask.id);
            finishInspectorIntent(inspectorIntent);
          }}
        >
          破棄して続行
        </Button>
        <Button
          type="button"
          disabled={
            !inspectorTask ||
            ["pending", "unknown", "conflict"].includes(
              planning.rows[inspectorTask.id]?.status ?? "",
            )
          }
          onClick={async () => {
            if (!inspectorTask || !inspectorIntent) return;
            if (await planning.save(inspectorTask, { inlineFeedback: true }))
              finishInspectorIntent(inspectorIntent);
          }}
        >
          保存して続行
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

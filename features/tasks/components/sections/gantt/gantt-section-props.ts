import { type ReactNode } from "react";
import type {
  GanttResponse,
  MilestoneRead,
  PhaseListItem,
  ProjectEstimateStandard,
  TaskRead,
} from "@/lib/api/generated/model";
import { type TaskPlanningController } from "../../../hooks/use-task-planning";
import { type GanttDisplayUnit } from "../../../lib/gantt-timeline";
import { type GanttEffortUnit } from "../../../lib/gantt-display";

export type TasksGanttSectionProps = {
  projectId: number;
  controls: ReactNode;
  gantt: GanttResponse | null;
  rangeTasks?: TaskRead[];
  hierarchyTasks?: TaskRead[];
  dependencyTasks?: TaskRead[];
  onEstimate?: (task: TaskRead) => void;
  active?: boolean;
  estimateStandard?: ProjectEstimateStandard["method"];
  phases: PhaseListItem[];
  canCreate: boolean;
  quickOpen: boolean;
  effortUnit: GanttEffortUnit;
  setEffortUnit: (unit: GanttEffortUnit) => void;
  focusTaskId?: number;
  visibilityScope: string;
  isLoading: boolean;
  displayUnit: GanttDisplayUnit;
  /** 「今日」を押したときの表示開始日。この範囲を描いたら今日へ移動する。 */
  todayStart?: string | null;
  onTodayShown?: () => void;
  displayStart: string;
  displayEnd: string;
  onRangeChange: (range: { startDate: string; endDate: string }) => void;
  canUpdate: boolean;
  canReorder?: boolean;
  canReorderPhases: boolean;
  planning: TaskPlanningController;
  unscheduledGroup: string | null;
  onUnscheduledGroupChange: (key: string | null) => void;
  onMilestoneSelect: (milestone: MilestoneRead) => void;
};

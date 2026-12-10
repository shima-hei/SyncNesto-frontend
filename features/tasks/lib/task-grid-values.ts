import type { TaskRead } from "@/lib/api/generated/model";
import {
  getTaskPriorityLabel,
  getTaskStatusLabel,
  getTaskTypeLabel,
} from "../constants/task-options";
import type { TaskGridColumn } from "./task-list-columns";

export function taskGridValue(
  task: TaskRead,
  column: TaskGridColumn,
  userName: (id?: number | null) => string,
  phaseName: (id?: number | null) => string | undefined,
) {
  switch (column) {
    case "id":
      return task.task_code;
    case "title":
      return task.title;
    case "status":
      return getTaskStatusLabel(task.status);
    case "assignee":
      return task.assignee_id == null
        ? "未割り当て"
        : userName(task.assignee_id);
    case "due":
      return task.due_date;
    case "phase":
      return phaseName(task.phase_id);
    case "priority":
      return getTaskPriorityLabel(task.priority);
    case "start":
      return task.start_date;
    case "progress":
      return task.progress_percent;
    case "type":
      return getTaskTypeLabel(task.task_type, task.task_type_name);
    case "requirements":
      return task.requirements
        ?.map((requirement) => requirement.title)
        .join("、");
    case "tags":
      return task.tags?.join("、");
  }
}

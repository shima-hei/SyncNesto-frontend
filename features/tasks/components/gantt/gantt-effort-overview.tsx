"use client";

import { useState } from "react";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { LoadingState } from "@/components/shared/feedback/loading-state";
import type { PhaseRead } from "@/lib/api/generated/model";
import { useGantt } from "../../hooks/use-gantt";
import { useTaskUserMap } from "../../hooks/use-task-user-map";
import {
  effortMeasures,
  groupEffortTasks,
  sumMeasure,
} from "../../lib/effort-workspace";
import {
  getPlanningPhaseKey,
  getPlanningPhaseLabels,
} from "../../lib/planning-phases";
import { EstimateTotals } from "../sections/estimate-standard-controls";

export function GanttEffortOverview({
  projectId,
  phases,
}: {
  projectId: number;
  phases: PhaseRead[];
}) {
  const [by, setBy] = useState<"assignee" | "phase">("assignee");
  const { gantt, error, refetch } = useGantt(projectId, {});
  const { getTaskUserLabel } = useTaskUserMap(projectId);
  if (error) {
    return (
      <DataLoadError resourceName="工数集計" onRetry={() => void refetch()} />
    );
  }
  if (!gantt)
    return <LoadingState message="案件全体の工数を取得しています。" />;

  const labels = getPlanningPhaseLabels(phases);
  const groups = groupEffortTasks(
    gantt.tasks,
    by === "phase"
      ? getPlanningPhaseKey
      : (task) => String(task.assignee_id ?? ""),
  );
  return (
    <>
      <p className="text-xs text-muted-foreground">
        案件の全{gantt.tasks.length}タスクの確定工数
      </p>
      <EstimateTotals tasks={gantt.tasks} />
      <label className="flex items-center gap-2 text-sm">
        集計単位
        <select
          className="h-8 rounded-md border bg-background px-2"
          value={by}
          onChange={(event) => setBy(event.target.value as typeof by)}
        >
          <option value="assignee">担当者</option>
          <option value="phase">工程</option>
        </select>
      </label>
      <div className="max-h-[42dvh] overflow-auto rounded-md border">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-muted">
            <tr>
              <th scope="col" className="p-2">
                {by === "phase" ? "工程" : "担当者"}
              </th>
              {effortMeasures.map(({ key, label }) => (
                <th key={key} scope="col" className="p-2">
                  {label}（分）
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {[...groups].map(([id, tasks]) => (
              <tr key={id}>
                <th scope="row" className="p-2 font-medium">
                  {by === "phase"
                    ? (labels.get(id) ?? id)
                    : id
                      ? getTaskUserLabel(Number(id))
                      : "担当なし"}
                </th>
                {effortMeasures.map(({ key }) => {
                  const total = sumMeasure(tasks, key);
                  return (
                    <td key={key} className="p-2 tabular-nums">
                      <span>
                        {total.entered
                          ? total.minutes.toLocaleString("ja-JP")
                          : "—"}
                      </span>
                      {(total.missing > 0 || total.unreviewed > 0) && (
                        <span className="block text-muted-foreground">
                          {[
                            total.missing ? `未入力 ${total.missing}` : "",
                            total.unreviewed
                              ? `未確認 ${total.unreviewed}`
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" / ")}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

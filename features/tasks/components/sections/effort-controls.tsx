import { CalendarDaysIcon, ListFilterIcon, SearchIcon } from "lucide-react";
import {
  GridFilterPopover,
  stagedGridFilter,
} from "@/components/shared/grids/grid-filter-popover";
import { GridToolbar } from "@/components/shared/grids/grid-toolbar";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PhaseRead, TaskRead } from "@/lib/api/generated/model";
import {
  initialEffortFilter,
  type EffortFilter,
  type MeasureTotal,
} from "../../lib/effort-workspace";
import { formatEstimateHours } from "../../lib/task-effort";
import { phaseColors } from "../../lib/phase-colors";

export const selectStyle =
  "h-8 min-w-0 max-w-full rounded-md border bg-background px-2 text-sm";
export function PhaseDot({ phase }: { phase?: PhaseRead }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-2.5 shrink-0 rounded-[3px] ${phase?.color ? phaseColors[phase.color].className : "bg-muted-foreground/65"}`}
    />
  );
}
export function measureValue(total: MeasureTotal) {
  return total.entered
    ? formatEstimateHours(total.minutes)
    : total.missing
      ? "未入力"
      : total.unreviewed
        ? "未確認"
        : "—";
}
export function measureNote(total: MeasureTotal) {
  return [
    total.missing ? `未入力 ${total.missing}件` : "",
    total.unreviewed ? `未確認 ${total.unreviewed}件` : "",
  ]
    .filter(Boolean)
    .join("・");
}
export function EffortControls({
  value,
  onChange,
  phases,
  tasks,
  userLabel,
  compact = false,
}: {
  value: EffortFilter;
  onChange: (value: EffortFilter) => void;
  phases: PhaseRead[];
  tasks: TaskRead[];
  userLabel: (id?: number | null) => string;
  compact?: boolean;
}) {
  const update = (patch: Partial<EffortFilter>) =>
    onChange({ ...value, ...patch });
  const ids = Array.from(
    new Set(
      tasks.flatMap((task) =>
        task.assignee_id == null ? [] : [task.assignee_id],
      ),
    ),
  ).sort((a, b) => userLabel(a).localeCompare(userLabel(b), "ja"));
  const search = (
    <label className="relative min-w-40 max-w-80 flex-1">
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground"
      />
      <Input
        type="search"
        maxLength={200}
        className="h-8 pl-8"
        aria-label="タスクを検索"
        placeholder="タスク名・ID・担当者を検索"
        value={value.search}
        onChange={(e) => update({ search: e.target.value })}
      />
    </label>
  );
  const phaseOptions = (
    <>
      <option value="">全工程</option>
      {phases.map((phase) => (
        <option key={phase.id} value={phase.id}>
          {phase.name}
          {phase.archived_at ? "（アーカイブ済み）" : ""}
        </option>
      ))}
      <option value="shared">共通作業</option>
      <option value="unclassified">未分類</option>
    </>
  );
  const assigneeOptions = (
    <>
      <option value="">全担当者</option>
      <option value="none">担当なし</option>
      {ids.map((id) => (
        <option key={id} value={id}>
          {userLabel(id)}
        </option>
      ))}
    </>
  );
  const issueOptions = (
    <>
      <option value="">すべてのタスク</option>
      <option value="missing">見積未入力</option>
      <option value="over">実績が計画超過</option>
    </>
  );
  function choices(label: string, options: ReactNode) {
    return function renderChoice(
      selected: string,
      change: (value: string) => void,
    ) {
      return (
        <select
          aria-label={label}
          className={selectStyle}
          value={selected}
          onChange={(event) => change(event.target.value)}
        >
          {options}
        </select>
      );
    };
  }
  const phase = choices("工程で絞り込み", phaseOptions);
  const assignee = choices("担当者で絞り込み", assigneeOptions);
  const issue = choices("確認事項", issueOptions);
  const reset = Object.values(value).some(Boolean) && (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => onChange(initialEffortFilter)}
    >
      <ListFilterIcon /> 条件を解除
    </Button>
  );

  if (compact) {
    return (
      <GridToolbar className="max-w-full">
        {search}
        <GridFilterPopover
          count={
            [
              value.phase,
              value.assignee,
              value.issue,
              value.from || value.to,
            ].filter(Boolean).length
          }
          conditions={[
            stagedGridFilter(
              "工程",
              value.phase,
              (phase) => update({ phase }),
              phase,
            ),
            stagedGridFilter(
              "担当者",
              value.assignee,
              (assignee) => update({ assignee }),
              assignee,
            ),
            stagedGridFilter<string>(
              "確認事項",
              value.issue,
              (issue) => update({ issue: issue as EffortFilter["issue"] }),
              issue,
            ),
            stagedGridFilter(
              "予定期間",
              { from: value.from, to: value.to },
              update,
              (range, change) => (
                <div className="grid gap-2">
                  <label>
                    開始
                    <Input
                      type="date"
                      aria-label="期間の開始"
                      max={range.to || undefined}
                      value={range.from}
                      onChange={(e) =>
                        change({ ...range, from: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    終了
                    <Input
                      type="date"
                      aria-label="期間の終了"
                      min={range.from || undefined}
                      value={range.to}
                      onChange={(e) => change({ ...range, to: e.target.value })}
                    />
                  </label>
                </div>
              ),
            ),
          ]}
        />
        {reset}
      </GridToolbar>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/25 p-2">
      {search}
      {phase(value.phase, (phase) => update({ phase }))}
      {assignee(value.assignee, (assignee) => update({ assignee }))}
      {issue(value.issue, (issue) =>
        update({ issue: issue as EffortFilter["issue"] }),
      )}
      <details className="relative">
        <summary className="flex h-8 cursor-pointer list-none items-center gap-1 rounded-md border bg-background px-2 text-sm">
          <CalendarDaysIcon className="size-4" />{" "}
          {value.from || value.to ? "期間指定中" : "全期間"}
        </summary>
        <div className="absolute right-0 z-20 mt-1 grid w-56 gap-2 rounded-lg border bg-popover p-3 text-sm shadow-lg">
          <label>
            予定期間の開始
            <Input
              type="date"
              aria-label="期間の開始"
              max={value.to || undefined}
              value={value.from}
              onChange={(e) => update({ from: e.target.value })}
            />
          </label>
          <label>
            予定期間の終了
            <Input
              type="date"
              aria-label="期間の終了"
              min={value.from || undefined}
              value={value.to}
              onChange={(e) => update({ to: e.target.value })}
            />
          </label>
          {value.from && value.to && value.from > value.to && (
            <p role="alert">終了は開始以降の日を選んでください。</p>
          )}
        </div>
      </details>
      {reset}
    </div>
  );
}

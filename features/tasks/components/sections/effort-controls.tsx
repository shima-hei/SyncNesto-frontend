import { SearchIcon } from "lucide-react";
import { useRef, type ReactNode } from "react";
import {
  GridFilterPopover,
  immediateGridFilter,
  stagedGridFilter,
} from "@/components/shared/grids/grid-filter-popover";
import { GridToolbar } from "@/components/shared/grids/grid-toolbar";
import {
  AppliedFilters,
  type AppliedFilter,
} from "@/components/shared/filters/applied-filters";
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
}: {
  value: EffortFilter;
  onChange: (value: EffortFilter) => void;
  phases: PhaseRead[];
  tasks: TaskRead[];
  userLabel: (id?: number | null) => string;
}) {
  const searchField = useRef<HTMLInputElement>(null);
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
    <label className="relative min-w-[min(10rem,100%)] max-w-80 flex-1">
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground"
      />
      <Input
        ref={searchField}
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
  const issueLabels = {
    missing: "見積未入力",
    over: "実績が計画超過",
  };
  const issueOptions = (
    <>
      <option value="">すべてのタスク</option>
      {Object.entries(issueLabels).map(([key, label]) => (
        <option key={key} value={key}>
          {label}
        </option>
      ))}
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
  const filters: AppliedFilter[] = [];
  if (value.search) {
    filters.push({
      key: "search",
      label: `検索 ${value.search}`,
      onRemove: () => update({ search: "" }),
    });
  }
  if (value.phase) {
    const name =
      value.phase === "shared"
        ? "共通作業"
        : value.phase === "unclassified"
          ? "未分類"
          : (phases.find(({ id }) => String(id) === value.phase)?.name ??
            "#" + value.phase);
    filters.push({
      key: "phase",
      label: `工程 ${name}`,
      onRemove: () => update({ phase: "" }),
    });
  }
  if (value.assignee) {
    const name =
      value.assignee === "none"
        ? "担当なし"
        : userLabel(Number(value.assignee));
    filters.push({
      key: "assignee",
      label: `担当者 ${name}`,
      onRemove: () => update({ assignee: "" }),
    });
  }
  if (value.issue) {
    filters.push({
      key: "issue",
      label: issueLabels[value.issue],
      onRemove: () => update({ issue: "" }),
    });
  }
  if (value.from || value.to) {
    filters.push({
      key: "range",
      label: `予定期間 ${value.from || "開始指定なし"} 〜 ${value.to || "終了指定なし"}`,
      onRemove: () => update({ from: "", to: "" }),
    });
  }

  return (
    <div className="grid max-w-full min-w-0 gap-2">
      <GridToolbar>
        {search}
        <GridFilterPopover
          count={filters.length - Number(Boolean(value.search))}
          conditions={[
            immediateGridFilter(
              "工程",
              value.phase,
              (phase) => update({ phase }),
              phase,
            ),
            immediateGridFilter(
              "担当者",
              value.assignee,
              (assignee) => update({ assignee }),
              assignee,
            ),
            immediateGridFilter<string>(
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
                      onChange={(event) =>
                        change({ ...range, from: event.target.value })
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
                      onChange={(event) =>
                        change({ ...range, to: event.target.value })
                      }
                    />
                  </label>
                </div>
              ),
            ),
          ]}
        />
      </GridToolbar>
      <AppliedFilters
        filters={filters}
        onReset={() => onChange(initialEffortFilter)}
        returnFocus={() => searchField.current?.focus()}
      />
    </div>
  );
}

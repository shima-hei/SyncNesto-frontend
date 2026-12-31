import {
  ArrowRightIcon,
  CalendarDaysIcon,
  ChartNoAxesCombinedIcon,
  Clock3Icon,
  LayersIcon,
  TimerResetIcon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ComponentProps, ReactNode } from "react";
import { GridCellContextMenu } from "@/components/shared/grids/grid-cell-context-menu";
import { GridColumnContextMenu } from "@/components/shared/grids/grid-column-context-menu";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import { OrderedGridColumnSettings } from "@/components/shared/grids/ordered-grid-column-settings";
import { useGridColumnDrag } from "@/components/shared/grids/use-grid-column-drag";
import { useGridViewportWidth } from "@/hooks/use-grid-viewport-width";
import { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";
import type { GridColumns } from "@/hooks/use-grid-column-preferences";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  useTableGrid,
  type GridValue,
} from "@/components/shared/grids/use-table-grid";
import { TableCopyButton } from "@/components/shared/tables/table-copy-button";
import {
  effortMeasures,
  groupEffortTasks,
  hasEffortIssue,
  phaseKey,
  estimateDrillHref,
  sumMeasure,
  type EffortFilter,
} from "../../lib/effort-workspace";
import { taskPhaseLabel, formatEstimateHours } from "../../lib/task-effort";
import { getTaskStatusLabel } from "../../constants/task-options";
import type { PhaseRead, TaskRead } from "@/lib/api/generated/model";
import { measureNote, measureValue, PhaseDot } from "./effort-controls";
import { TaskStatusBadge } from "../shared/task-badges";
import styles from "./effort-workspace.module.css";

function effortDifference(items: TaskRead[]) {
  const actual = sumMeasure(items, "actual"),
    planned = sumMeasure(items, "planned");
  if (
    !actual.entered ||
    !planned.entered ||
    actual.missing ||
    actual.unreviewed ||
    planned.missing
  )
    return "—";
  const diff = actual.minutes - planned.minutes;
  return (diff > 0 ? "+" : "") + formatEstimateHours(diff);
}
const icons = {
  estimated: LayersIcon,
  planned: CalendarDaysIcon,
  actual: Clock3Icon,
  remaining: TimerResetIcon,
};
const phaseColumns = [
  { key: "group", label: "工程" },
  { key: "total", label: "タスク" },
  ...effortMeasures,
  { key: "difference", label: "差（実績−計画）" },
  { key: "completion", label: "完了 / 全件" },
] as const;
const statusColumns = [
  { key: "group", label: "状態" },
  { key: "total", label: "タスク" },
  ...effortMeasures,
] as const;

export function PlanningEffortSummary({
  projectId,
  tasks,
  phases,
  filter,
  userLabel,
  onDrill,
  onGantt,
}: {
  projectId: number;
  tasks: TaskRead[];
  phases: PhaseRead[];
  filter: EffortFilter;
  userLabel: (id: number) => string;
  onDrill: (href: string) => void;
  onGantt: (id: number) => void;
}) {
  const params = useSearchParams();
  const drillLink = (
    patch: Partial<EffortFilter>,
  ): Pick<ComponentProps<typeof Link>, "href" | "onNavigate" | "prefetch"> => {
    const href = estimateDrillHref(params, { ...filter, ...patch });
    return {
      href,
      prefetch: false,
      onNavigate(event) {
        event.preventDefault();
        onDrill(href);
      },
    };
  };
  const scopedReserves = phases.filter((phase) =>
    filter.phase ? String(phase.id) === filter.phase : !phase.archived_at,
  );
  const enteredReserves = scopedReserves.filter(
    (phase) => phase.reserve_minutes != null,
  );
  const showReserves =
    enteredReserves.length > 0 &&
    !(
      filter.search.trim() ||
      filter.assignee ||
      filter.from ||
      filter.to ||
      filter.issue
    );
  const totals = effortMeasures.map((m) => ({
    ...m,
    total: sumMeasure(tasks, m.key),
  }));
  const needs = tasks.filter((t) => hasEffortIssue(t, "missing")).length,
    over = tasks.filter((t) => hasEffortIssue(t, "over")).length;
  const hasData = totals.some((m) => m.total.entered);
  const phaseGroups = groupEffortTasks(tasks, phaseKey);
  const byPerson = Array.from(
    groupEffortTasks(tasks, (t) => String(t.assignee_id ?? "none")),
    ([key, items]) => ({
      key,
      items,
      planned: sumMeasure(items, "planned"),
      remaining: sumMeasure(items, "remaining"),
    }),
  ).sort((a, b) => b.planned.minutes - a.planned.minutes);
  const byPhase = Array.from(phaseGroups, ([key, items]) => ({
    key,
    label: taskPhaseLabel(items[0]),
    items,
    difference: effortDifference(items),
    completion: `${items.filter((task) => task.status === "done").length} / ${items.length}`,
    metrics: effortMeasures.map((m) => ({
      ...m,
      total: sumMeasure(items, m.key),
    })),
  }));
  const phaseRank = new Map(phases.map((p, i) => [String(p.id), i]));
  byPhase.sort(
    (a, b) =>
      (phaseRank.get(a.key) ?? phases.length) -
      (phaseRank.get(b.key) ?? phases.length),
  );
  const byStatus = Array.from(
    groupEffortTasks(tasks, (task) => task.status ?? ""),
    ([key, items]) => ({
      key,
      label: getTaskStatusLabel(key),
      total: items.length,
      metrics: effortMeasures.map((measure) => ({
        key: measure.key,
        total: sumMeasure(items, measure.key),
      })),
    }),
  );
  const phaseValues = new Map(
    byPhase.map((group) => [
      group.key,
      [
        group.label,
        group.items.length,
        ...group.metrics.map(({ total }) => measureValue(total)),
        group.difference,
        group.completion,
      ],
    ]),
  );
  const statusValues = new Map(
    byStatus.map((group) => [
      group.key,
      [
        group.label,
        group.total,
        ...group.metrics.map(({ total }) => measureValue(total)),
      ],
    ]),
  );
  const scale = Math.max(
    1,
    ...byPhase.flatMap((g) =>
      g.metrics.slice(0, 3).map((m) => m.total.minutes),
    ),
  );
  const largestPlan = Math.max(
    1,
    ...byPerson.map((person) => person.planned.minutes),
  );
  const linkClass =
    "inline-flex min-h-7 items-center gap-1 rounded-sm text-left font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring";
  return (
    <section aria-label="工数分析" className="flex min-w-0 flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        {totals.map(({ key, label, tone, total }) => {
          const Icon = icons[key];
          return (
            <div
              key={key}
              className="min-w-0 rounded-lg border bg-card px-3 py-2.5"
              style={{ borderTopColor: `var(--status-${tone}-chart)` }}
            >
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Icon size={15} style={{ color: `var(--status-${tone}-fg)` }} />
                {label}
              </div>
              <p className="pt-1 text-xl font-semibold tabular-nums">
                {measureValue(total)}
              </p>
              <p className="text-xs text-muted-foreground">
                {total.entered && measureNote(total) ? "入力済み小計 · " : ""}
                {measureNote(total) ||
                  (total.entered ? `入力済み ${total.entered}件` : "対象なし")}
              </p>
            </div>
          );
        })}
        {(
          [
            {
              key: "missing",
              label: "見積未入力",
              count: needs,
              tone: "warning",
            },
            {
              key: "over",
              label: "実績が計画超過",
              count: over,
              tone: "danger",
            },
          ] as const
        ).map((x) => {
          // 対象がなければ、注意を促す色や印を付けない。
          const style =
            x.count > 0
              ? {
                  background: `var(--status-${x.tone}-bg)`,
                  color: `var(--status-${x.tone}-fg)`,
                  borderColor: `var(--status-${x.tone}-border)`,
                }
              : undefined;
          const card =
            "flex min-w-0 flex-col justify-center rounded-lg border px-3 py-2.5 text-left";
          const content = (
            <>
              <span
                className={cn(
                  "flex items-center gap-1.5 text-xs",
                  !x.count && "text-muted-foreground",
                )}
              >
                {x.count > 0 && <TriangleAlertIcon size={15} />}
                {x.label}
              </span>
              <strong className="block pt-1 text-xl tabular-nums">
                {x.count} <small className="text-xs">件</small>
              </strong>
              {x.count > 0 && (
                <span className="flex items-center gap-1 text-xs">
                  対象を確認 <ArrowRightIcon size={12} />
                </span>
              )}
            </>
          );
          return x.count > 0 ? (
            <Link
              key={x.key}
              {...drillLink({ issue: x.key })}
              className={cn(
                card,
                "hover:brightness-110 focus-visible:outline-2 focus-visible:outline-ring",
              )}
              style={style}
            >
              {content}
            </Link>
          ) : (
            <div key={x.key} className={cn(card, "bg-card")}>
              {content}
            </div>
          );
        })}
      </div>
      {showReserves && (
        <details className="rounded-md border bg-card px-3 py-2 text-sm">
          <summary className="cursor-pointer">
            工程予備工数（別枠）　
            <strong className="tabular-nums">
              {formatEstimateHours(
                enteredReserves.reduce(
                  (sum, phase) => sum + (phase.reserve_minutes ?? 0),
                  0,
                ),
              )}
            </strong>
            <span className="ml-2 text-xs text-muted-foreground">
              登録 {enteredReserves.length} / {scopedReserves.length} 工程
            </span>
          </summary>
          <dl className="mt-2 divide-y" aria-label="工程予備工数の内訳">
            {scopedReserves.map((phase) => (
              <div key={phase.id} className="flex justify-between gap-2 py-1">
                <dt className="flex min-w-0 items-center gap-1.5 wrap-anywhere">
                  <PhaseDot phase={phase} />
                  {phase.name}
                </dt>
                <dd className="shrink-0 tabular-nums">
                  {phase.reserve_minutes == null
                    ? "未入力"
                    : formatEstimateHours(phase.reserve_minutes)}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {!hasData ? (
        <div className="rounded-lg border p-4">
          <h3 className="font-semibold">
            {tasks.length
              ? "集計できる工数がまだありません"
              : "条件に一致するタスクはありません"}
          </h3>
          {tasks.length > 0 && (
            <Button variant="outline" size="sm" className="mt-2" asChild>
              <Link {...drillLink(needs ? { issue: "missing" } : {})}>
                見積表を開く <ArrowRightIcon />
              </Link>
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="grid min-w-0 items-start gap-3 xl:grid-cols-[1.2fr_1fr]">
            <section
              className="rounded-lg border bg-card p-3"
              aria-label="工程別の工数比較"
            >
              <h3 className="flex items-center gap-2 font-semibold">
                <ChartNoAxesCombinedIcon size={17} />
                工程別の工数比較
              </h3>
              <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
                {effortMeasures.slice(0, 3).map((m) => (
                  <span key={m.key} className="flex items-center gap-1">
                    <i
                      className="size-2 rounded-sm"
                      style={{ background: `var(--status-${m.tone}-chart)` }}
                    />
                    {m.label}
                  </span>
                ))}
              </div>
              <ul className="mt-2 divide-y">
                {byPhase.map((g) => (
                  <li
                    key={g.key}
                    className="grid grid-cols-[minmax(5rem,1fr)_minmax(8rem,2fr)] items-center gap-3 py-2"
                  >
                    <Link
                      className={linkClass}
                      {...drillLink({ phase: g.key })}
                    >
                      <PhaseDot
                        phase={phases.find((p) => String(p.id) === g.key)}
                      />
                      <span className="wrap-anywhere">{g.label}</span>
                    </Link>
                    <div className="grid gap-0.5">
                      {g.metrics.slice(0, 3).map((m) => (
                        <div
                          key={m.key}
                          className="flex items-center gap-2 text-xs"
                          title={[m.label, measureNote(m.total)]
                            .filter(Boolean)
                            .join(" · ")}
                        >
                          <div className="h-1.5 flex-1 rounded-sm bg-muted">
                            <div
                              className="h-full rounded-sm"
                              style={{
                                width: `${(m.total.minutes / scale) * 100}%`,
                                background: `var(--status-${m.tone}-chart)`,
                              }}
                            />
                          </div>
                          <span className="min-w-16 text-right tabular-nums">
                            <span className="sr-only">{m.label} </span>
                            {measureValue(m.total)}
                            {m.total.entered > 0 && measureNote(m.total)
                              ? " 小計"
                              : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <section
              aria-label="担当者別の登録工数"
              className="rounded-lg border bg-card p-3"
            >
              <h3 className="font-semibold">担当者別の登録工数</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                案件内の計画工数と、完了・中止を除く残工数
              </p>
              <ul className="mt-2 divide-y">
                {byPerson.map((p) => (
                  <li className="py-2" key={p.key}>
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <Link
                        className={linkClass}
                        {...drillLink({ assignee: p.key })}
                      >
                        {p.key === "none"
                          ? "担当なし"
                          : userLabel(Number(p.key))}
                        <ArrowRightIcon size={12} />
                      </Link>
                      <span className="text-xs tabular-nums">
                        計画 {measureValue(p.planned)}
                        {p.planned.entered > 0 && p.planned.missing
                          ? " 小計"
                          : ""}{" "}
                        ／ 残 {measureValue(p.remaining)}
                        {p.remaining.entered > 0 && p.remaining.missing
                          ? " 小計"
                          : ""}
                      </span>
                    </div>
                    <div className="my-1 h-1.5 rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-[var(--status-resolved-chart)]"
                        style={{
                          width: `${(p.planned.minutes / largestPlan) * 100}%`,
                        }}
                      />
                    </div>
                    <details className="my-1 text-xs text-muted-foreground">
                      <summary className="cursor-pointer">工数の内訳</summary>
                      <dl className="grid grid-cols-2 gap-1 py-1">
                        {effortMeasures.map((m) => {
                          const t = sumMeasure(p.items, m.key);
                          return (
                            <div key={m.key}>
                              <dt>{m.label}</dt>
                              <dd>
                                {measureValue(t)} {measureNote(t)}
                              </dd>
                            </div>
                          );
                        })}
                        <div>
                          <dt>差（実績−計画）</dt>
                          <dd>{effortDifference(p.items)}</dd>
                        </div>
                      </dl>
                    </details>
                    {p.key !== "none" && (
                      <button
                        className="text-xs text-muted-foreground hover:underline"
                        onClick={() => onGantt(Number(p.key))}
                      >
                        ガントで確認
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <div className="rounded-lg border bg-card p-3">
            <EffortBreakdownGrid
              projectId={projectId}
              preference="planning-summary-by-phase"
              label="工程サマリー"
              scrollLabel="工程サマリーをスクロール"
              heading={<h3 className="font-semibold">工程サマリー</h3>}
              columns={phaseColumns}
              scope={filter}
              rows={byPhase}
              values={phaseValues}
              renderGroup={(row) => (
                <Link className={linkClass} {...drillLink({ phase: row.key })}>
                  {row.label}
                </Link>
              )}
            />
          </div>
          <details className="rounded-md border p-2">
            <summary className="cursor-pointer text-sm font-medium">
              状態別の内訳
            </summary>
            <EffortBreakdownGrid
              projectId={projectId}
              preference="planning-summary-by-status"
              label="状態別の内訳"
              scrollLabel="状態別の内訳表"
              columns={statusColumns}
              scope={filter}
              rows={byStatus}
              values={statusValues}
              renderGroup={(row) => <TaskStatusBadge status={row.key} />}
            />
          </details>
        </>
      )}
    </section>
  );
}

function EffortBreakdownGrid<
  Column extends string,
  Row extends {
    key: string;
    label: string;
    metrics: { key: string; total: Parameters<typeof measureValue>[0] }[];
  },
>({
  projectId,
  preference,
  label,
  scrollLabel,
  heading,
  columns,
  scope,
  rows,
  values,
  renderGroup,
}: {
  projectId: number;
  preference: string;
  label: string;
  scrollLabel: string;
  heading?: ReactNode;
  columns: readonly { key: Column; label: string }[];
  scope: EffortFilter;
  rows: Row[];
  values: Map<string, GridValue[]>;
  renderGroup: (row: Row) => ReactNode;
}) {
  const definitions = Object.fromEntries(
    columns.map(({ key, label }) => [
      key,
      {
        label,
        width: key === "group" ? 192 : key === "total" ? 98 : 132,
        required: key === "group",
      },
    ]),
  ) as GridColumns<Column>;
  const { width, elementRef, measureRef } = useGridViewportWidth();
  const layout = useOrderedGridColumns(
    projectId,
    preference,
    definitions,
    columns[0].key,
    columns[1].key,
    { fill: { available: width, candidates: [columns[0].key] } },
  );
  const indexes = new Map(columns.map(({ key }, index) => [key, index]));
  const value = (id: string, column: Column) => {
    const index = indexes.get(column);
    return index === undefined ? undefined : values.get(id)?.[index];
  };
  const rowIds = rows.map(({ key }) => key);
  const grid = useTableGrid({
    regionRef: elementRef,
    rows: rowIds,
    columns: layout.visible,
    value: ({ id, column }) => value(id, column),
    scope: JSON.stringify([scope, rowIds, layout.visible]),
  });
  const drag = useGridColumnDrag(layout.moveColumn);
  const pinned = layout.columns.filter(
    (column) => column.visible && column.fixed,
  );
  const offsets = new Map<Column, number>();
  let fixedWidth = 0;
  for (const column of pinned) {
    const cellWidth = layout.widths[column.id];
    if (fixedWidth + cellWidth > width - 120) break;
    offsets.set(column.id, fixedWidth);
    fixedWidth += cellWidth;
  }

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        {heading}
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <OrderedGridColumnSettings
            {...layout}
            widthLimited={width > 0 && offsets.size !== pinned.length}
          />
          <TableCopyButton
            count={rows.length}
            label={label + "をコピー"}
            getRows={() => [
              layout.visible.map((id) => definitions[id].label),
              ...rows.map((row) =>
                layout.visible.map((id) => value(row.key, id)),
              ),
            ]}
          />
        </div>
      </div>
      <GridCellContextMenu
        className="contents"
        grid={grid}
        columnLabel={(key) => definitions[key].label}
      >
        <GridColumnContextMenu
          {...layout}
          viewport={{
            ...grid.viewport,
            ref: measureRef,
            className: cn(
              styles.scroller,
              "[&_[data-grid-selected=true]]:bg-accent [&_[data-grid-column]:focus-visible]:outline-ring [&_[data-grid-column]:focus-visible]:-outline-offset-2 [&_[data-grid-column]:focus-visible]:outline-2",
            ),
            role: "region",
            tabIndex: 0,
            "aria-label": scrollLabel,
            style: { scrollPaddingInlineStart: fixedWidth },
          }}
        >
          <table
            role="grid"
            aria-label={label}
            aria-readonly="true"
            className={cn(styles.sheet, "table-fixed")}
            style={{
              width: layout.visible.reduce(
                (sum, id) => sum + layout.widths[id],
                0,
              ),
            }}
          >
            <colgroup>
              {layout.visible.map((id) => (
                <col key={id} style={{ width: layout.widths[id] }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {layout.columns
                  .filter((column) => column.visible)
                  .map(({ id, label, canMove }) => (
                    <th
                      key={id}
                      scope="col"
                      data-grid-column-header={id}
                      style={{ insetInlineStart: offsets.get(id) }}
                      {...(canMove ? drag.target(id) : {})}
                    >
                      <span
                        className={cn(
                          "block truncate",
                          canMove && "cursor-grab",
                        )}
                        {...(canMove ? drag.handle(id, label) : {})}
                      >
                        {label}
                      </span>
                      <GridColumnResizeHandle
                        label={label}
                        width={layout.widths[id]}
                        onPreview={(width) => layout.previewWidth(id, width)}
                        onResize={(width) => layout.onWidth(id, width)}
                        clamp={clampGridColumnWidth}
                        autoSize
                      />
                    </th>
                  ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  {layout.visible.map((id) => {
                    if (id === "group") {
                      return (
                        <th
                          key={id}
                          {...grid.cell(row.key, id)}
                          scope="row"
                          aria-label={row.label}
                          className={cn(
                            "truncate",
                            offsets.has(id) && "sticky z-1 bg-background",
                          )}
                          style={{ insetInlineStart: offsets.get(id) }}
                        >
                          {renderGroup(row)}
                        </th>
                      );
                    }
                    const metric = row.metrics.find(({ key }) => key === id);
                    const note = metric && measureNote(metric.total);
                    return (
                      <td
                        key={id}
                        {...grid.cell(row.key, id)}
                        className={cn(
                          "truncate",
                          offsets.has(id) && "sticky z-1 bg-background",
                        )}
                        style={{ insetInlineStart: offsets.get(id) }}
                      >
                        {value(row.key, id)}
                        {note && (
                          <small className="block truncate text-muted-foreground">
                            {note}
                          </small>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </GridColumnContextMenu>
      </GridCellContextMenu>
    </>
  );
}

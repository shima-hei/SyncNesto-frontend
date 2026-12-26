import Link from "next/link";

import { RatioMeter } from "@/components/shared/display/ratio-meter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getMilestoneStatusLabel } from "@/features/tasks/constants/task-options";
import type {
  MilestoneRead,
  PhaseListItem,
  ProjectRead,
  TaskOverview,
} from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";

import {
  datePercent,
  includesDate,
  milestoneDaysText,
  monthTicks,
  nextMilestone,
  periodSpan,
  phasePeriod,
  positionHeadline,
  projectElapsed,
  projectEndText,
  shortDate,
  timelineRange,
  visiblePhases,
} from "../../lib/project-position";

export function ProjectPositionSection({
  project,
  phases,
  milestones,
  tasks,
  today,
}: {
  project: ProjectRead;
  phases: PhaseListItem[];
  milestones: MilestoneRead[];
  tasks: TaskOverview | null | undefined;
  today: string;
}) {
  const elapsed = projectElapsed(project, today);
  const activeMilestones = milestones.filter(
    ({ status }) => status !== "cancelled",
  );
  const next = nextMilestone(milestones, today);
  const planningHref = `/projects/joined/${project.id}/planning`;
  return (
    <Card>
      <CardContent className="grid gap-x-10 gap-y-6 @min-[48rem]/overview:grid-cols-[minmax(13rem,19rem)_minmax(0,1fr)]">
        <section aria-labelledby="project-position-title" className="min-w-0">
          <h2 id="project-position-title" className="text-base font-semibold">
            現在地
          </h2>
          <p className="mt-2 text-2xl leading-snug font-semibold [word-break:auto-phrase] wrap-anywhere">
            {positionHeadline(phases, today)}
          </p>
          <p className="mt-0.5 text-muted-foreground tabular-nums">
            {projectEndText(project.end_date, today)}
          </p>
          <div className="mt-4 flex flex-col gap-3">
            {elapsed ? (
              <LabeledMeter
                label="期間の経過"
                value={elapsed.value}
                total={elapsed.total}
                unit="日"
              />
            ) : null}
            {tasks ? (
              <LabeledMeter
                label="タスクの完了"
                value={tasks.done}
                total={tasks.total}
                unit="件"
              />
            ) : null}
          </div>
          {activeMilestones.length > 0 ? (
            <div className="mt-4 border-t pt-3">
              <h3 className="text-xs text-muted-foreground">次の節目</h3>
              {next ? (
                <p className="mt-0.5 flex flex-wrap gap-x-3">
                  <span className="font-semibold wrap-anywhere">
                    {next.title}
                  </span>
                  <span className="tabular-nums">
                    {shortDate(next.target_date)}（
                    {milestoneDaysText(next.target_date, today)}）
                  </span>
                </p>
              ) : (
                <p className="mt-0.5">今日以降の予定はありません</p>
              )}
            </div>
          ) : null}
        </section>
        {phases.length === 0 ? (
          <div className="flex flex-col items-start gap-3 self-center">
            <p className="text-muted-foreground">
              工程とタスクの予定日を登録すると、ここに時間軸が表示されます。
            </p>
            <Button asChild variant="outline" size="sm">
              <Link href={planningHref}>計画を開く</Link>
            </Button>
          </div>
        ) : (
          <PhaseTimeline
            project={project}
            phases={phases}
            milestones={activeMilestones}
            today={today}
            planningHref={planningHref}
          />
        )}
      </CardContent>
    </Card>
  );
}

function LabeledMeter({
  label,
  value,
  total,
  unit,
}: {
  label: string;
  value: number;
  total: number;
  unit: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="flex flex-wrap justify-between gap-x-2">
        <span>{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {value} / {total}
          {unit}
        </span>
      </p>
      <RatioMeter value={value} total={total} />
    </div>
  );
}

// 文字を大きくした狭い幅では、工程名と完了数の下に時間軸を置く。
const rowClass =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 @min-[16rem]/overview:grid-cols-[5.5rem_minmax(0,1fr)_2.75rem] @min-[40rem]/overview:grid-cols-[7.5rem_minmax(0,1fr)_3.25rem] @min-[40rem]/overview:gap-x-3";

const trackClass =
  "col-span-2 row-start-2 @min-[16rem]/overview:col-span-1 @min-[16rem]/overview:row-start-auto";

// 「今日」と重ならない幅があるときだけ、両端の日付を出す。
function edgeLabelClass(distance: number) {
  if (distance <= 12) return "hidden";
  if (distance < 28) return "hidden @min-[26rem]/axis:block";
  if (distance < 46) return "hidden @min-[11rem]/axis:block";
  return "hidden @min-[6.5rem]/axis:block";
}

function PhaseTimeline({
  project,
  phases,
  milestones,
  today,
  planningHref,
}: {
  project: ProjectRead;
  phases: PhaseListItem[];
  milestones: MilestoneRead[];
  today: string;
  planningHref: string;
}) {
  const shown = visiblePhases(phases, today);
  const hidden = phases.length - shown.length;
  const range = timelineRange(project, shown, milestones, today);
  const todayPercent = range ? datePercent(range, today) : 0;
  const todayLine = (
    <span
      aria-hidden
      className="absolute top-0 -bottom-px z-10 w-0.5 -translate-x-1/2 bg-foreground"
      style={{ left: `${todayPercent}%` }}
    />
  );
  return (
    <section aria-label="工程の時間軸" className="min-w-0">
      {range ? (
        <div
          aria-hidden
          className={cn(rowClass, "text-xs leading-6 text-muted-foreground")}
        >
          <span />
          <div
            className={cn(
              trackClass,
              "@container/axis relative h-6 tabular-nums",
            )}
          >
            <span
              className={cn("absolute left-0", edgeLabelClass(todayPercent))}
            >
              {shortDate(range.start)}
            </span>
            {monthTicks(range, today).map(({ label, percent }) => (
              <span
                key={label}
                className="absolute hidden -translate-x-1/2 @min-[20rem]/axis:block"
                style={{ left: `${percent}%` }}
              >
                {label}
              </span>
            ))}
            <span
              className={cn(
                "absolute font-semibold whitespace-nowrap text-foreground",
                todayPercent < 6
                  ? "left-0"
                  : todayPercent > 94
                    ? "right-0"
                    : "-translate-x-1/2",
              )}
              style={
                todayPercent < 6 || todayPercent > 94
                  ? undefined
                  : { left: `${todayPercent}%` }
              }
            >
              今日
            </span>
            <span
              className={cn(
                "absolute right-0",
                edgeLabelClass(100 - todayPercent),
              )}
            >
              {shortDate(range.end)}
            </span>
          </div>
          <span className="text-right">完了</span>
        </div>
      ) : null}
      <ul>
        {shown.map((phase) => {
          const period = phasePeriod(phase);
          const span = range && period ? periodSpan(range, period) : null;
          const total = phase.task_count ?? 0;
          const done = phase.completed_task_count ?? 0;
          const current = includesDate(period, today);
          return (
            <li key={phase.id} className={rowClass}>
              <span
                title={phase.name}
                className={cn(
                  "my-1 line-clamp-2 leading-4 wrap-anywhere @max-[16rem]/overview:line-clamp-none @max-[16rem]/overview:leading-5",
                  current && "font-semibold",
                )}
              >
                {phase.name}
              </span>
              <div
                className={cn(
                  trackClass,
                  "relative flex min-h-8 items-center self-stretch border-b",
                )}
              >
                {span && period ? (
                  <>
                    <span className="sr-only">
                      予定 {shortDate(period.start)}〜{shortDate(period.end)}
                      {current ? "（今日を含む）" : ""}
                    </span>
                    <span
                      aria-hidden
                      title={`${phase.name}　${shortDate(period.start)}〜${shortDate(period.end)}　完了 ${done}/${total}件`}
                      className="absolute h-3.5 overflow-hidden rounded bg-[var(--status-info-bg)] ring-1 ring-[var(--status-info-border)] ring-inset"
                      style={{ left: `${span.left}%`, width: `${span.width}%` }}
                    >
                      <span
                        className="block h-full bg-[var(--status-info-chart)]"
                        style={{
                          width: `${total > 0 ? (done / total) * 100 : 0}%`,
                        }}
                      />
                    </span>
                  </>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    予定日なし
                  </span>
                )}
                {range && period ? todayLine : null}
              </div>
              <span className="text-right text-muted-foreground tabular-nums">
                <span className="sr-only">完了 </span>
                {done}/{total}
              </span>
            </li>
          );
        })}
      </ul>
      {range && milestones.length > 0 ? (
        <div className={rowClass}>
          <span className="text-muted-foreground">節目</span>
          <ul className={cn(trackClass, "relative h-8 border-b")}>
            {milestones.map((milestone) => (
              <li
                key={milestone.id}
                title={`${milestone.title}　${shortDate(milestone.target_date)}　${getMilestoneStatusLabel(milestone.status)}`}
                className={cn(
                  "absolute top-2.5 size-3 -translate-x-1/2 rotate-45 rounded-[2px] border-2 border-foreground",
                  milestone.status === "achieved" ? "bg-foreground" : "bg-card",
                )}
                style={{
                  left: `${datePercent(range, milestone.target_date)}%`,
                }}
              >
                <span className="sr-only">
                  {milestone.title} {shortDate(milestone.target_date)}{" "}
                  {getMilestoneStatusLabel(milestone.status)}
                </span>
              </li>
            ))}
            <li aria-hidden className="contents">
              {todayLine}
            </li>
          </ul>
        </div>
      ) : null}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {range ? (
          <p aria-hidden className="flex flex-wrap gap-x-4 gap-y-1">
            <LegendItem className="h-2 w-3.5 rounded-[2px] bg-[var(--status-info-chart)]">
              完了したタスクの割合
            </LegendItem>
            <LegendItem className="h-2 w-3.5 rounded-[2px] bg-[var(--status-info-bg)] ring-1 ring-[var(--status-info-border)] ring-inset">
              予定期間
            </LegendItem>
            {milestones.length > 0 ? (
              <LegendItem className="size-2.5 rotate-45 rounded-[1px] border-2 border-foreground">
                節目（塗りは達成）
              </LegendItem>
            ) : null}
          </p>
        ) : null}
        <Link
          href={planningHref}
          className="rounded-sm underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {hidden > 0 ? `ほか${hidden}工程を計画で見る` : "計画を開く"}
        </Link>
      </div>
    </section>
  );
}

function LegendItem({
  className,
  children,
}: {
  className: string;
  children: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("shrink-0", className)} />
      {children}
    </span>
  );
}

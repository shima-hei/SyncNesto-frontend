import type {
  MilestoneRead,
  PhaseListItem,
  ProjectRead,
} from "@/lib/api/generated/model";

// 案件概要の「現在地」。登録済みの日付と件数だけを使い、順調・遅れは判定しない。

export type PositionPhase = Pick<
  PhaseListItem,
  | "id"
  | "name"
  | "planned_start_date"
  | "planned_end_date"
  | "task_count"
  | "completed_task_count"
>;
export type PositionMilestone = Pick<
  MilestoneRead,
  "id" | "title" | "target_date" | "status"
>;
type ProjectDates = Pick<ProjectRead, "start_date" | "end_date">;
export type Period = { start: string; end: string };

export const PHASE_LIMIT = 6;

const dayNumber = (date: string) =>
  Date.parse(`${date}T00:00:00Z`) / 86_400_000;

export const daysBetween = (from: string, to: string) =>
  dayNumber(to) - dayNumber(from);

export function shortDate(date: string) {
  const [, month, day] = date.split("-");
  return `${Number(month)}/${Number(day)}`;
}

// 片方の日付しかない工程は、計画の画面と同じく1日だけの期間として扱う。
export function phasePeriod(phase: PositionPhase): Period | null {
  const start = phase.planned_start_date ?? phase.planned_end_date;
  const end = phase.planned_end_date ?? phase.planned_start_date;
  if (!start || !end) return null;
  return start <= end ? { start, end } : { start: end, end: start };
}

export const includesDate = (period: Period | null, date: string) =>
  period !== null && period.start <= date && date <= period.end;

export function positionHeadline(phases: PositionPhase[], today: string) {
  if (phases.length === 0) return "工程が未設定です";
  const current = phases.filter((phase) =>
    includesDate(phasePeriod(phase), today),
  );
  if (current.length > 2) return `${current.length}つの工程が進行期間中`;
  if (current.length > 0)
    return `${current.map((phase) => phase.name).join("と")}の期間中`;
  const dated = phases.flatMap((phase) => {
    const period = phasePeriod(phase);
    return period ? [{ name: phase.name, start: period.start }] : [];
  });
  if (dated.length === 0) return "工程の予定日が未設定です";
  const next = dated
    .filter(({ start }) => start > today)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  return next
    ? `次は${next.name}（${shortDate(next.start)}から）`
    : "すべての工程の予定期間を過ぎています";
}

export function projectEndText(
  endDate: string | null | undefined,
  today: string,
) {
  if (!endDate) return "案件の終了日は未設定です";
  const days = daysBetween(today, endDate);
  if (days === 0) return "終了予定日は今日です";
  return days > 0 ? `終了予定まで${days}日` : `終了予定を${-days}日超過`;
}

export function projectElapsed(project: ProjectDates, today: string) {
  if (!project.start_date || !project.end_date) return null;
  const total = daysBetween(project.start_date, project.end_date);
  if (total <= 0) return null;
  const elapsed = daysBetween(project.start_date, today);
  return { value: Math.min(total, Math.max(0, elapsed)), total };
}

// 達成・未達・中止を除き、今日以降で一番近い節目。
export function nextMilestone<T extends PositionMilestone>(
  milestones: T[],
  today: string,
): T | null {
  return (
    milestones
      .filter(
        ({ status, target_date }) =>
          (status ?? "planned") === "planned" && target_date >= today,
      )
      .sort((a, b) => a.target_date.localeCompare(b.target_date))[0] ?? null
  );
}

export function milestoneDaysText(targetDate: string, today: string) {
  const days = daysBetween(today, targetDate);
  return days === 0 ? "今日" : `あと${days}日`;
}

// 工程が多いときは今日に近い順に選び、表示は元の並び順のまま返す。
export function visiblePhases<T extends PositionPhase>(
  phases: T[],
  today: string,
): T[] {
  if (phases.length <= PHASE_LIMIT) return phases;
  const distance = (phase: T) => {
    const period = phasePeriod(phase);
    if (!period) return Number.POSITIVE_INFINITY;
    if (includesDate(period, today)) return 0;
    return period.start > today
      ? daysBetween(today, period.start)
      : daysBetween(period.end, today);
  };
  const nearest = new Set(
    phases
      .map((phase, index) => ({ phase, index, distance: distance(phase) }))
      .sort((a, b) =>
        a.distance === b.distance ? a.index - b.index : a.distance - b.distance,
      )
      .slice(0, PHASE_LIMIT)
      .map(({ phase }) => phase.id),
  );
  return phases.filter((phase) => nearest.has(phase.id));
}

// 時間軸の両端。案件・工程・節目の日付と今日がすべて収まる範囲にする。
export function timelineRange(
  project: ProjectDates,
  phases: PositionPhase[],
  milestones: PositionMilestone[],
  today: string,
): Period | null {
  const dates = [
    project.start_date,
    project.end_date,
    ...phases.flatMap((phase) => {
      const period = phasePeriod(phase);
      return period ? [period.start, period.end] : [];
    }),
    ...milestones.map(({ target_date }) => target_date),
  ].filter((date): date is string => Boolean(date));
  if (dates.length === 0) return null;
  dates.push(today);
  dates.sort();
  const range = { start: dates[0], end: dates[dates.length - 1] };
  return range.start === range.end ? null : range;
}

export const datePercent = (range: Period, date: string) =>
  (daysBetween(range.start, date) / daysBetween(range.start, range.end)) * 100;

// 予定の最終日までを塗るため、終わりは翌日の位置にする（右端は超えない）。
export function periodSpan(range: Period, period: Period) {
  const day = 100 / daysBetween(range.start, range.end);
  const left = datePercent(range, period.start);
  const right = Math.min(100, datePercent(range, period.end) + day);
  return { left, width: Math.max(right - left, 1) };
}

// 目盛り。両端と今日の文字に重なる月は省き、長い期間では間隔を空ける。
export function monthTicks(range: Period, today: string) {
  const [startYear, startMonth] = range.start.split("-").map(Number);
  const [endYear, endMonth] = range.end.split("-").map(Number);
  const months = (endYear - startYear) * 12 + endMonth - startMonth;
  const step = Math.max(1, Math.ceil(months / 6));
  const todayPercent = datePercent(range, today);
  const ticks: { label: string; percent: number }[] = [];
  for (let offset = step; offset <= months; offset += step) {
    const index = startMonth - 1 + offset;
    const year = startYear + Math.floor(index / 12);
    const month = (index % 12) + 1;
    const percent = datePercent(
      range,
      `${year}-${String(month).padStart(2, "0")}-01`,
    );
    if (percent > 10 && percent < 90 && Math.abs(percent - todayPercent) > 8)
      ticks.push({
        label: months > 11 ? `${year}/${month}` : `${month}月`,
        percent,
      });
  }
  return ticks;
}

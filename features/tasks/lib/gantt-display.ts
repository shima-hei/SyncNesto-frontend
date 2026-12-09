import { parseEstimateHours, toHourInput } from "./task-estimate";

export type GanttEffortUnit = "hours" | "minutes";

export const ganttEffortLabel = (unit: GanttEffortUnit) =>
  unit === "hours" ? "時間" : "分";

export function ganttEffortText(
  minutes: number | string | null | undefined,
  unit: GanttEffortUnit,
) {
  if (minutes == null || minutes === "") return "";
  if (typeof minutes === "string" && minutes.startsWith("工数:"))
    return minutes.slice("工数:".length);
  return unit === "hours" ? toHourInput(Number(minutes)) : String(minutes);
}

export function ganttEffortDisplay(
  minutes: number | string | null | undefined,
  unit: GanttEffortUnit,
) {
  const exact = ganttEffortText(minutes, unit);
  if (unit !== "hours" || !exact || !Number.isFinite(Number(exact)))
    return exact;
  return String(Number((Number(minutes) / 60).toFixed(2)));
}

export function ganttDateLabel(
  date: string | null | undefined,
  showYear = true,
) {
  return date ? date.slice(showYear ? 0 : 5).replaceAll("-", "/") : "—";
}

export function ganttDatesNeedYear(
  start: string | null | undefined,
  end: string | null | undefined,
  referenceYear: string,
) {
  return Boolean(
    (start && !start.startsWith(referenceYear + "-")) ||
    (end && !end.startsWith(referenceYear + "-")),
  );
}

export function parseGanttEffort(value: string, unit: GanttEffortUnit) {
  const text = value.trim();
  if (unit === "hours" && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text))
    return parseEstimateHours(text);
  if (unit === "minutes" && /^\d+$/.test(text) && Number(text) <= 2147483647)
    return Number(text);
  return null;
}

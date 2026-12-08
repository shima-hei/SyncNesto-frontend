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

export function parseGanttEffort(value: string, unit: GanttEffortUnit) {
  const text = value.trim();
  if (unit === "hours" && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text))
    return parseEstimateHours(text);
  if (unit === "minutes" && /^\d+$/.test(text) && Number(text) <= 2147483647)
    return Number(text);
  return null;
}

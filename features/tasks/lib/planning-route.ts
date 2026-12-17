const planningSearchKeys = [
  "ganttStartDate",
  "ganttEndDate",
  "ganttRangeMode",
  "ganttDisplayUnit",
  "assigneeId",
  "requirementId",
  "overviewReturn",
] as const;

export function getPlanningHref(
  projectId: number,
  source: Pick<URLSearchParams, "get">,
) {
  const params = new URLSearchParams();
  for (const key of planningSearchKeys) {
    const value = source.get(key);
    if (value !== null) params.set(key, value);
  }
  for (const [key, legacy] of [
    ["assigneeId", "ganttAssigneeId"],
    ["requirementId", "ganttRequirementId"],
  ]) {
    const value = source.get(legacy);
    if (!params.has(key) && value !== null) params.set(key, value);
  }
  if (!params.has("assigneeId") && source.get("assignee") === "me") {
    params.set("assignee", "me");
  }
  return `/projects/joined/${projectId}/planning${params.size ? `?${params}` : ""}`;
}

export function getTaskEstimateHref(projectId: number, taskId: number) {
  return `/projects/joined/${projectId}/planning?planningView=estimate&estimateTask=${taskId}`;
}

export const phaseTaskPageSizes = [20, 50, 100] as const;

// Only restore a known row anchor. The path and query are validated by
// useListNavigation, which intentionally drops arbitrary fragments.
export function planningRowAnchor(returnTo: string | null) {
  const fragment = returnTo?.split("#");
  if (fragment?.length !== 2) return "";
  const anchor = fragment[1];
  return /^planning-(?:task-[1-9]\d{0,9}|dependency-[1-9]\d{0,9}-(?:source|target))$/.test(
    anchor,
  )
    ? "#" + anchor
    : "";
}
export type PhaseTaskPage = { page: number; pageSize: number };

export function readPhaseTaskPage(value: string) {
  const parts =
    /^(shared|unclassified|[1-9]\d{0,9})\.([1-9]\d{0,9})\.(\d{2,3})$/.exec(
      value,
    );
  if (!parts || Number(parts[1]) > 2147483647) return;
  const page = Number(parts[2]);
  const pageSize = phaseTaskPageSizes.find((size) => String(size) === parts[3]);
  if (!pageSize || page > Math.ceil(2147483647 / pageSize)) return;
  return { key: parts[1], page, pageSize };
}

export function phaseTaskPages(current: string, saved: string) {
  const pages = new Map<string, PhaseTaskPage>();
  const primary = readPhaseTaskPage(current);
  if (!primary) return pages;
  // An external URL may open a single group, never a batch of arbitrary queries.
  const items = saved.split(",");
  if (items.includes(current)) {
    for (const raw of items) {
      const item = readPhaseTaskPage(raw);
      if (item && item.key !== primary.key)
        pages.set(item.key, { page: item.page, pageSize: item.pageSize });
    }
  }
  pages.set(primary.key, { page: primary.page, pageSize: primary.pageSize });
  return pages;
}

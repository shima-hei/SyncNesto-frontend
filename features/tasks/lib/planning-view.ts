export function closedPhaseKeys(value: string) {
  return new Set(value.split(",").filter(Boolean));
}
export function closedTaskIds(value: string) {
  return new Set(value.split(",").filter(Boolean).map(Number));
}
export function phaseVisibility<
  T extends { id: number; archived_at?: string | null },
>(
  allPhases: T[],
  showArchived: boolean,
  nameEditors: { has: (id: number) => boolean },
) {
  const activePhases = allPhases.filter((phase) => !phase.archived_at);
  const visiblePhases = showArchived
    ? allPhases
    : allPhases.filter(
        (phase) => !phase.archived_at || nameEditors.has(phase.id),
      );
  return { activePhases, visiblePhases };
}
export function estimatePage(
  ordered: { id: number }[],
  requestedPage: number | null,
  highlightedId: number | null,
  pageSize: number,
) {
  const page = Math.min(
    requestedPage ??
      Math.max(
        1,
        Math.floor(
          ordered.findIndex((task) => task.id === highlightedId) / pageSize,
        ) + 1,
      ),
    Math.max(1, Math.ceil(ordered.length / pageSize)),
  );
  return page;
}

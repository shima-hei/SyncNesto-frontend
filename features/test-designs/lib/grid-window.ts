export function clampCell(
  point: { row: number; col: number },
  rows: number,
  columns: number,
) {
  return {
    row: Math.max(0, Math.min(rows - 1, point.row)),
    col: Math.max(0, Math.min(columns - 1, point.col)),
  };
}
export function caseWindow<T>(filtered: T[], page: number, pageSize: number) {
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(filtered.length / pageSize) - 1),
  );
  return {
    currentPage,
    visibleCases: filtered.slice(
      currentPage * pageSize,
      (currentPage + 1) * pageSize,
    ),
  };
}

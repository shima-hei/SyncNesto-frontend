import type { TestCaseRead } from "@/lib/api/generated/model";

export type DesignSelection = { query: string; sort: string };

// Selecting another design must not carry a case, execution or progress filter.
export function caseDesignHref(
  pathname: string,
  selection?: DesignSelection,
  designId?: number,
) {
  const params = new URLSearchParams();
  if (designId !== undefined) params.set("design", String(designId));
  if (selection?.query) params.set("designQuery", selection.query);
  if (selection?.sort) params.set("designSort", selection.sort);
  const query = params.toString();
  return query ? pathname + "?" + query : pathname;
}

export type CaseFilters = {
  status?: TestCaseRead["status"] | "";
  targetItem?: string;
  activeOnly?: boolean;
  onlyUnlinkedNg?: boolean;
  issueTaskId?: number;
  onlyStale?: boolean;
  query?: string;
  page?: number;
};

export function caseListHref(
  path: string,
  filters: CaseFilters,
  caseId?: string,
) {
  const parts = new URL(path, "https://syncnesto.invalid");
  const params = parts.searchParams;
  // An execution identifies a specific historical result, not the next case.
  params.delete("execution");
  const entries = {
    case: caseId,
    caseStatus: filters.status,
    caseItem: filters.targetItem,
    activeOnly: filters.activeOnly && "1",
    unlinkedNg: filters.onlyUnlinkedNg && "1",
    issueTask: filters.issueTaskId,
    stale: filters.onlyStale && "1",
    caseQuery: filters.query,
    casePage: filters.page && filters.page > 0 ? filters.page + 1 : null,
  };
  for (const [key, value] of Object.entries(entries)) {
    if (value) params.set(key, String(value));
    else params.delete(key);
  }
  return parts.pathname + parts.search;
}

export function progressCaseHref(
  projectId: number,
  designId: number,
  targetItem: string,
  filters: Pick<CaseFilters, "status" | "onlyUnlinkedNg" | "issueTaskId">,
  caseId?: string,
  selection?: DesignSelection,
) {
  return caseListHref(
    caseDesignHref(
      "/projects/joined/" + projectId + "/test-cases",
      selection,
      designId,
    ),
    { ...filters, targetItem, activeOnly: true },
    caseId,
  );
}

export function positiveCaseParameter(raw: string | null) {
  if (!raw || !/^\d+$/.test(raw)) return;
  const n = Number(raw);
  if (Number.isSafeInteger(n) && n > 0) return n;
}

export function runCaseIds(
  filtered: readonly Pick<TestCaseRead, "id" | "active">[],
  requested: string,
) {
  const ids = filtered
    .filter((row) => row.active || row.id === requested)
    .map(({ id }) => id);
  // A case can fall outside a saved filter after the last result changes.
  return ids.includes(requested) ? ids : [requested];
}

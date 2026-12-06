import { DesignScreenListProjectsProjectIdDesignWorkspaceScreenListGetSort as Sort } from "@/lib/api/generated/model/designScreenListProjectsProjectIdDesignWorkspaceScreenListGetSort";

export const screenListLocationKeys = [
  "q",
  "page",
  "screenSort",
  "screenDirection",
  "grouped",
  "screenFilters",
] as const;

export function readScreenListPage(value: string | null, preference: number) {
  const page = value === null ? preference : Number(value);
  return Number.isSafeInteger(page) && page > 0 ? Math.min(page, 100_000) : 1;
}

export function readScreenListSort(value: string | null, preference: Sort) {
  if (value === null) return preference;
  return Object.hasOwn(Sort, value) ? Sort[value as Sort] : Sort.id;
}

export function writeScreenListHistory(
  current: Record<string, string>,
  changes: Record<string, string | null>,
) {
  const url = new URL(window.location.href);
  const original = url.href;
  for (const [key, value] of Object.entries(current))
    url.searchParams.set(key, value);
  const previous = url.href;
  if (original !== previous) window.history.replaceState(null, "", url);
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  if (previous !== url.href) window.history.pushState(null, "", url);
}

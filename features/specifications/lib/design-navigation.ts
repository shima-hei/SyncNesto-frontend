import { specificationHref, type Kind } from "./specification";

const views = {
  screen: ["list", "diagram", "layouts"],
  api: ["list", "tree", "output"],
  database: ["list", "diagram", "dictionary", "output"],
} satisfies Record<Kind, string[]>;
const filters = [
  "group",
  "screen",
  "expanded",
  "set",
  "q",
  "namespace",
  "page",
  "state",
  "implementation",
  "table",
  "dictionary",
  "columnQuery",
  "links",
  "scope",
  "direction",
  "hops",
  "designSort",
  "apiClassification",
  "dbClassification",
  "emptyDesignGroups",
  "erView",
  "grouped",
  "unclassified",
  "screenFilters",
  "screenSort",
  "screenDirection",
] as const;

export function designListHref(
  projectId: number,
  kind: Kind,
  current: Pick<URLSearchParams, "get">,
  detail: boolean,
) {
  const next = new URLSearchParams({ kind });
  const view = current.get(detail ? "from" : "view");
  if (!detail && kind === "screen" && view === "layouts") {
    next.set("view", "list");
  } else if (view && views[kind].includes(view)) {
    next.set("view", view);
  }
  for (const key of filters) {
    const value = current.get(key);
    if (value || (key === "q" && kind === "screen" && value === ""))
      next.set(key, value);
  }
  return `${specificationHref(projectId)}?${next}`;
}

export function designDetailHref(
  projectId: number,
  id: number,
  view: string,
  current: Pick<URLSearchParams, "get">,
  anchor?: { tab: string; focus?: string },
) {
  const next = new URLSearchParams({ from: view });
  const kind = current.get("kind");
  if (kind === "screen" || kind === "api" || kind === "database")
    next.set("kind", kind);
  for (const key of filters) {
    const value = current.get(key);
    if (value) next.set(key, value);
  }
  if (anchor) {
    next.set("tab", anchor.tab);
    if (anchor.focus) next.set("focus", anchor.focus);
  }
  return `${specificationHref(projectId, id)}?${next}`;
}

// Keep the open document, review anchor, filters and the edit or read route.
export function designRevisionSearch(search: string, version: number) {
  const params = new URLSearchParams(search);
  if (
    params.get("tab") !== "history" ||
    !Number.isSafeInteger(version) ||
    version < 1 ||
    params.get("version") === String(version)
  )
    return;
  params.set("version", String(version));
  return "?" + params;
}

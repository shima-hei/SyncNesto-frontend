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
  if (view && views[kind].includes(view)) next.set("view", view);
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

import { specificationHref, type Kind } from "./specification";

const views = {
  screen: ["list", "diagram", "layouts"],
  api: ["tree", "output"],
  database: ["list", "diagram", "dictionary", "output"],
} satisfies Record<Kind, string[]>;
const filters = [
  "group",
  "set",
  "q",
  "namespace",
  "page",
  "state",
  "table",
  "dictionary",
  "links",
  "scope",
  "direction",
  "hops",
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
    if (value) next.set(key, value);
  }
  if (kind === "screen" && current.get("unclassified") === "1")
    next.set("unclassified", "1");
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

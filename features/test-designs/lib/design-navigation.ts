export type DesignTarget = "table" | "item";

export function designTargetHref(
  path: string,
  target: DesignTarget,
  id: string,
) {
  const url = new URL(path, "https://syncnesto.invalid");
  const params = url.searchParams;
  params.delete("patternComment");
  if (target === "item") {
    params.delete("table");
    params.delete("tab");
    params.delete("case");
    params.delete("execution");
  }
  params.set(target, id);
  return url.pathname + url.search;
}

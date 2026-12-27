import type { ScreenState } from "@/lib/api/generated/model";
export function designPage(value: string | null) {
  return Math.min(100_000, Math.max(1, Math.trunc(Number(value) || 1)));
}
export function defaultDesignTab(
  kind: string,
  status: string,
  provisional: boolean,
) {
  return kind === "screen" && ["in_review", "approved"].includes(status)
    ? "spec"
    : provisional
      ? "usage"
      : "content";
}
export function canvasExtent(
  nodes: ReadonlyArray<{ id: number }>,
  point: (id: number) => { x: number; y: number },
  sizes: ReadonlyMap<number, { width: number; height: number }>,
) {
  const width = Math.max(
    780,
    ...nodes.map((node) => point(node.id).x + sizes.get(node.id)!.width + 52),
  );
  const height = Math.max(
    520,
    ...nodes.map((node) => point(node.id).y + sizes.get(node.id)!.height + 88),
  );

  return { width, height };
}
export function screenListOrder(
  params: Pick<URLSearchParams, "has" | "get">,
  preferredDirection: "asc" | "desc",
  preferredGrouping: boolean,
) {
  const direction: "asc" | "desc" = params.has("screenDirection")
    ? params.get("screenDirection") === "desc"
      ? "desc"
      : "asc"
    : preferredDirection;
  return {
    direction,
    grouped: params.has("grouped")
      ? params.get("grouped") === "1"
      : preferredGrouping,
  };
}
export function diagramScope(
  groupId: string,
  screenId: number | undefined,
  expanded: boolean,
) {
  const collapsed = !groupId && !screenId && !expanded;
  const contextKey = screenId
    ? `screen:${screenId}`
    : groupId || (collapsed ? "overview" : "all");

  return { collapsed, contextKey };
}
export function wireframePreview(
  states: ScreenState[],
  preview: boolean,
  previewState: string,
  previewAudience: string,
) {
  const stateNames = [
    ...new Set(states.flatMap((item) => (item.name ? [item.name] : []))),
  ];
  const audiences = new Map(
    states.flatMap((item) =>
      item.audience
        ? [[item.audience_id ?? item.audience, item.audience] as const]
        : [],
    ),
  );
  const previewRules = preview
    ? states.filter(
        (rule) =>
          (rule.name || rule.audience) &&
          (!rule.name || rule.name === previewState) &&
          (!rule.audience ||
            (rule.audience_id ?? rule.audience) === previewAudience),
      )
    : [];

  return { stateNames, audiences, previewRules };
}

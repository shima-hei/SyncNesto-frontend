import type { DesignNode, ScreenListRead } from "@/lib/api/generated/model";

export type TreeScreen = Pick<
  DesignNode,
  "id" | "kind" | "title" | "version" | "group_ids"
>;

// The diagram endpoint only accepts "unclassified" for API and database nodes.
// Use the screen list's own membership and layout exclusions for this branch.
export function unclassifiedTreePage(data: ScreenListRead) {
  return {
    nodes: data.items.map((row): TreeScreen => ({
      id: row.id,
      kind: "screen",
      title: row.title,
      version: row.version,
      group_ids: row.groups.map((group) => group.id),
    })),
    total: data.total,
    next: data.page * data.page_size < data.total ? data.page + 1 : undefined,
  };
}

export function screenSearchId(query: string) {
  const match = /^SCR-(\d{1,10})$/i.exec(query);
  const id = match ? Number(match[1]) : 0;
  return id > 0 && id <= 2_147_483_647 ? id : undefined;
}

import type { CollectionRead, DesignNode } from "@/lib/api/generated/model";
export const noGroup = "unclassified";

// Selecting a group filters to direct membership. Expanding it also reveals its descendants.
export function indexDesignGroups<
  Node extends Pick<DesignNode, "id" | "group_ids">,
>(groups: Pick<CollectionRead, "id" | "parent_id">[], nodes: Node[]) {
  const parents = new Map(groups.map((group) => [group.id, group.parent_id]));
  const contents = new Map<string, { direct: Node[]; total: number }>();
  for (const node of nodes) {
    const visited = new Set<string>();
    for (const id of new Set(
      node.group_ids?.length ? node.group_ids : [noGroup],
    )) {
      let current: string | null | undefined = id;
      while (current && !visited.has(current)) {
        visited.add(current);
        const entry = contents.get(current) ?? { direct: [], total: 0 };
        entry.total++;
        contents.set(current, entry);
        current = parents.get(current);
      }
      contents.get(id)!.direct.push(node);
    }
  }
  return contents;
}

import type { CollectionRead } from "@/lib/api/generated/model";

export const selectClass =
  "h-8 min-w-0 rounded-md border bg-background px-2 text-sm";

export function orderedGroups(
  groups: CollectionRead[],
  parent: string | null = null,
  depth = 0,
): { item: CollectionRead; depth: number }[] {
  return groups
    .filter((item) => (item.parent_id ?? null) === parent)
    .flatMap((item) => [
      { item, depth },
      ...orderedGroups(groups, item.id, depth + 1),
    ]);
}

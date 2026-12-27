// A required column can remain visible without occupying the first slot.
export function orderedGridColumnIds<Id extends string>(
  available: ReadonlyMap<Id, unknown>,
  saved: string,
  primary: Id | null,
  pinned: Id | null,
): Id[] {
  const ids = new Set<Id>();
  if (primary !== null && available.has(primary)) ids.add(primary);
  if (pinned !== null && available.has(pinned)) ids.add(pinned);
  for (const key of saved.split(",")) {
    if (available.has(key as Id)) ids.add(key as Id);
  }
  for (const id of available.keys()) ids.add(id);
  return [...ids];
}

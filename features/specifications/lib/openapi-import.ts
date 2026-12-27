import type { OpenApiChange } from "@/lib/api/generated/model";

export function selectableOperation(item: OpenApiChange) {
  return item.action === "add" || item.action === "edit";
}

// Take versions from the current preview, never from a previous attempt.
export function importSelections(
  changes: OpenApiChange[],
  excluded: ReadonlySet<string>,
) {
  return Object.fromEntries(
    changes
      .filter((item) => selectableOperation(item) && !excluded.has(item.key))
      .map((item) => [item.key, item.version ?? 0]),
  );
}

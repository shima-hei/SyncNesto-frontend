import type {
  ProjectActivity,
  RequirementChangeLogListResponse,
} from "@/lib/api/generated/model";

// The activity API uses the same kind and ID fields for a document and an item.
export function needsRequirementTarget(item: ProjectActivity) {
  return (
    item.kind === "requirement" &&
    !!item.document_id &&
    item.target_id === String(item.document_id)
  );
}

export function requirementTargetRange(items: ProjectActivity[]) {
  const ambiguous = items.filter(needsRequirementTarget);
  const newest = ambiguous[0];
  if (!newest) return;
  const sameDocument = ambiguous.every(
    (item) => item.document_id === newest.document_id,
  );
  return {
    changed_at_from: ambiguous[ambiguous.length - 1].occurred_at,
    changed_at_to: newest.occurred_at,
    ...(sameDocument && {
      document_id: newest.document_id,
      target_id: newest.document_id,
    }),
    page_size: 100,
  };
}

// Retain only routing metadata. An incomplete page cannot prove a unique match.
export function requirementTargets({
  items,
  total,
}: RequirementChangeLogListResponse) {
  if (items.length !== total) return [];
  return items
    .filter(
      (row) =>
        row.target_type === "requirement" ||
        row.target_type === "requirement_document",
    )
    .map(({ document_id, target_id, changed_at, action, target_type }) => ({
      document_id,
      target_id,
      changed_at,
      action,
      target_type,
    }));
}

export function requirementTarget(
  item: ProjectActivity,
  targets: ReturnType<typeof requirementTargets>,
) {
  const matches = targets.filter(
    (row) =>
      row.document_id === item.document_id &&
      String(row.target_id) === item.target_id &&
      row.changed_at === item.occurred_at &&
      row.action === item.action.replaceAll(".", "_"),
  );
  return matches.length === 1 ? matches[0].target_type : undefined;
}

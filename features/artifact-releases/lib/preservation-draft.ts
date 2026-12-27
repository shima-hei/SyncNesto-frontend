import type {
  PreservationPreview,
  PreservationSource,
} from "@/lib/api/generated/model";

type Choice = PreservationSource & { filename: string; byte_size: number };
export type PreservationDraft = {
  search: string;
  documentPage: number;
  documentId: number;
  choices: Choice[];
  confirmed: { value: PreservationPreview; requestId: string } | null;
};

export const emptyPreservationDraft: PreservationDraft = {
  search: "",
  documentPage: 1,
  documentId: 0,
  choices: [],
  confirmed: null,
};

export type PreservationDrafts = ReadonlyMap<string, PreservationDraft>;
type Change = (current: PreservationDraft) => PreservationDraft;

export function changePreservationDraft(
  drafts: PreservationDrafts,
  id: string,
  change: Change,
): PreservationDrafts {
  const current = drafts.get(id) ?? emptyPreservationDraft;
  const next = change(current);
  if (next === current) return drafts;
  return new Map(drafts).set(id, next);
}

// A response can arrive after switching releases and revising the selection.
export function confirmPreservation(
  draft: PreservationDraft,
  choices: Choice[],
  confirmed: NonNullable<PreservationDraft["confirmed"]>,
): PreservationDraft {
  return draft.choices === choices ? { ...draft, confirmed } : draft;
}

export function finishPreservation(
  draft: PreservationDraft,
  requestId: string,
): PreservationDraft {
  return draft.confirmed?.requestId === requestId
    ? { ...draft, choices: [], confirmed: null }
    : draft;
}

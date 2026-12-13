import type { VerdictDetail } from "@/lib/api/generated/model";

export type VerdictAction = "decide" | "cancel" | "withdraw";
export type VerdictConfirmation = {
  kind: VerdictAction;
  version: number;
  reviewVersion: number;
};

export function canConfirmVerdict(
  confirmation: VerdictConfirmation,
  row: Pick<
    VerdictDetail,
    "version" | "review_version" | "can_review" | "can_cancel" | "can_withdraw"
  >,
  decisionReady: boolean,
) {
  if (row.version !== confirmation.version) return false;
  if (confirmation.kind === "decide")
    return (
      row.can_review &&
      decisionReady &&
      row.review_version === confirmation.reviewVersion
    );
  return confirmation.kind === "cancel" ? row.can_cancel : row.can_withdraw;
}

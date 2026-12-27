import type {
  ApprovalCancelInput,
  ApprovalDecisionInput,
  FixedApprovalRead,
} from "@/lib/api/generated/model";

export type ApprovalAttempt = {
  id: string;
  projectId: number;
  scope: string;
  input: ApprovalDecisionInput | ApprovalCancelInput;
};

// 履歴には操作IDがない。入力と一致しても自分の送信成功とは断定しない。
export function approvalRecovery(
  attempt: ApprovalAttempt,
  latest: FixedApprovalRead,
) {
  if (
    attempt.id !== latest.id ||
    attempt.projectId !== latest.project_id ||
    attempt.scope !== latest.scope_digest ||
    latest.version < attempt.input.version
  )
    return "mismatch";
  if (latest.status !== "requested") return "closed";
  const allowed =
    "decision" in attempt.input ? latest.can_decide : latest.can_cancel;
  return latest.version === attempt.input.version && allowed
    ? "review"
    : "blocked";
}

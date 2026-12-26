import { MutationFeedback } from "@/components/shared/forms/mutation-feedback";
import type {
  DraftSyncState,
  LocalDraftReason,
} from "@/lib/draft/form-draft-sync";

const messages = {
  conflict: "下書きの版が競合しました。入力を控えて再読込してください。",
  unknown: "下書きの保存結果を確認できません。入力を控えて再読込してください。",
  error: "下書きを同期できません。移動前に入力を控えてください。",
};

export function RequirementDraftStatus({
  dirty,
  saving,
  draft,
}: {
  dirty: boolean;
  saving: boolean;
  draft: {
    draftState: DraftSyncState;
    loadingDraft: boolean;
    localOnly?: LocalDraftReason;
  };
}) {
  const state = draft.draftState;
  if (saving) return <MutationFeedback state="pending" />;
  if (draft.loadingDraft)
    return <MutationFeedback state="pending" label="下書きを確認中…" />;
  if (state === "conflict" || state === "unknown" || state === "error") {
    return (
      <p role="alert" className="w-full text-sm text-(--status-danger-fg)">
        {messages[state]}
      </p>
    );
  }
  if (state === "pending")
    return <MutationFeedback state="pending" label="下書きを同期中…" />;
  if (draft.localOnly)
    return (
      <p role="status" className="w-full text-sm text-muted-foreground">
        {dirty
          ? "未保存。下書きはこの端末のみに記録します。"
          : "再読み込みすると、サーバーの下書きを再確認します。"}
      </p>
    );
  return dirty ? <MutationFeedback state="dirty" label="未保存" /> : null;
}

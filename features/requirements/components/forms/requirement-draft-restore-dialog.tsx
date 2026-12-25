"use client";

import { useState } from "react";
import { ConflictResolutionDialog } from "@/components/shared/dialogs/conflict-resolution-dialog";
import { DraftRestoreDialog } from "@/components/shared/dialogs/draft-restore-dialog";
import type { useFormDraft } from "@/hooks/use-form-draft";
import {
  compareRequirementEdit,
  type RequirementEditDraft,
} from "../../lib/requirement-edit";

export function RequirementDraftRestoreDialog<
  T extends Record<string, string | boolean | undefined>,
>({
  draft,
  current,
  fieldLabels,
}: {
  draft: ReturnType<typeof useFormDraft<RequirementEditDraft<T>>>;
  current?: T;
  fieldLabels: Partial<Record<keyof T & string, string>>;
}) {
  const { pendingDraft, restoreDraft, restoreSelectedDraft } = draft;
  const [comparing, setComparing] = useState<typeof pendingDraft>(null);
  if (!pendingDraft) return null;
  const edit = current && compareRequirementEdit(current, pendingDraft.values);
  if (current && edit && comparing === pendingDraft && edit.fields.length) {
    return (
      <ConflictResolutionDialog
        open
        requireChoice
        title="下書きと現在の内容を比較"
        description="差がある項目ごとに、編集に使う内容を選んでください。この操作では正式に保存されません。"
        submitLabel="編集画面に反映"
        fields={edit.fields}
        fieldLabels={fieldLabels}
        currentValues={current}
        localValues={edit.local}
        onOpenChange={(open) => !open && setComparing(null)}
        onResolve={restoreSelectedDraft}
      />
    );
  }
  return (
    <DraftRestoreDialog
      open
      updatedAt={pendingDraft.updatedAt}
      localOnly={draft.localOnly}
      onRestore={() => {
        if (!edit) restoreDraft();
        else if (edit.fields.length) setComparing(pendingDraft);
        else restoreSelectedDraft(edit.local);
      }}
      onDiscard={draft.discardDraft}
    />
  );
}

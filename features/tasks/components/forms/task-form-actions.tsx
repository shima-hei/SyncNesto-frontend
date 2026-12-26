import { MutationFeedback } from "@/components/shared/forms/mutation-feedback";
import { Button } from "@/components/ui/button";

export type TaskSaveRecovery = {
  checking: boolean;
  onCheck: () => Promise<void>;
};

export function TaskFormActions({
  submitLabel = "変更を保存",
  isPending,
  dirty = false,
  disabled,
  onCancel,
  cancelDisabled,
  recovery,
}: {
  submitLabel?: string;
  isPending: boolean;
  dirty?: boolean;
  disabled?: boolean;
  onCancel?: () => void;
  cancelDisabled?: boolean;
  recovery?: TaskSaveRecovery;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
      <div className="min-w-20">
        <MutationFeedback
          state={
            recovery
              ? "unknown"
              : isPending
                ? "pending"
                : dirty
                  ? "dirty"
                  : "idle"
          }
        />
      </div>
      <div className="ml-auto flex flex-wrap justify-end gap-2">
        {recovery ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-task-save-recovery
            disabled={recovery.checking}
            onClick={() => void recovery.onCheck()}
          >
            {recovery.checking ? "確認中…" : "保存結果を確認"}
          </Button>
        ) : (
          <>
            {onCancel && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPending || cancelDisabled}
                onClick={onCancel}
              >
                キャンセル
              </Button>
            )}
            <Button type="submit" size="sm" disabled={isPending || disabled}>
              {submitLabel}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

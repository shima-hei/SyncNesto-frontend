import { MutationFeedback } from "@/components/shared/forms/mutation-feedback";
import { Button } from "@/components/ui/button";

export function TaskFormActions({
  submitLabel = "変更を保存",
  isPending,
  disabled,
  onCancel,
  cancelDisabled,
}: {
  submitLabel?: string;
  isPending: boolean;
  disabled?: boolean;
  onCancel?: () => void;
  cancelDisabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
      <div className="min-w-20">
        <MutationFeedback state={isPending ? "pending" : "idle"} />
      </div>
      <div className="ml-auto flex flex-wrap justify-end gap-2">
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
      </div>
    </div>
  );
}

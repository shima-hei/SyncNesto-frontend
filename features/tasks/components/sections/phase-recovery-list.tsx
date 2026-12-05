import { Button } from "@/components/ui/button";
import { MutationFeedback } from "@/components/shared/forms/mutation-feedback";
import type { PhaseRecovery } from "../../lib/phase-action-recovery";

function operationLabel(entry: PhaseRecovery) {
  if (entry.kind === "details") return "工程設定";
  if (entry.kind === "transfer") return "所属移動と無効化";
  if (entry.action === "archive") return "アーカイブ";
  if (entry.action === "restore") return "復元";
  return entry.phaseId === null ? "工程の追加" : "工程の編集";
}

export function PhaseRecoveryList({
  entries,
  onResume,
  isDisabled,
}: {
  entries: PhaseRecovery[];
  onResume: (entry: PhaseRecovery, trigger: HTMLButtonElement) => void;
  isDisabled?: (entry: PhaseRecovery) => boolean;
}) {
  if (!entries.length) return null;
  return (
    <div className="flex flex-col gap-1 rounded-md border bg-card px-3 py-2">
      <MutationFeedback
        state="unknown"
        label="結果を確認する工程操作があります"
      />
      <ul className="space-y-1">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <span className="min-w-0 text-sm wrap-anywhere">
              {entry.label} · {operationLabel(entry)}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDisabled?.(entry)}
              onClick={(event) => onResume(entry, event.currentTarget)}
            >
              照合を再開
              <span className="sr-only">
                （{entry.label}・{operationLabel(entry)}）
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

import { LoaderCircleIcon } from "lucide-react";
import { ApiError } from "@/lib/api/error";
import { cn } from "@/lib/utils";

export type MutationState =
  | "idle"
  | "dirty"
  | "pending"
  | "success"
  | "error"
  | "conflict"
  | "unknown"
  | "readonly";

export function mutationFailure(error: unknown): MutationState {
  if (error instanceof ApiError) {
    if (error.status === 409) return "conflict";
    if (error.status >= 400 && error.status < 500 && error.status !== 408)
      return "error";
  }
  return "unknown";
}

const statusLabels: Record<MutationState, string> = {
  idle: "",
  dirty: "未保存",
  pending: "保存中…",
  success: "保存済み",
  error: "保存失敗",
  conflict: "版の競合",
  unknown: "保存結果を確認してください",
  readonly: "閲覧専用",
};

export function MutationFeedback({
  state,
  label,
  announce = true,
}: {
  state: MutationState;
  label?: string;
  announce?: boolean;
}) {
  const message = label ?? statusLabels[state];
  return (
    <span
      role={announce ? "status" : undefined}
      aria-atomic={announce ? "true" : undefined}
      className={cn(
        "inline-flex min-h-5 min-w-0 shrink-0 items-center gap-1 truncate text-xs text-muted-foreground",
        state === "dirty" && "text-(--status-warning-fg)",
        (state === "unknown" || state === "conflict" || state === "error") &&
          "text-(--status-danger-fg)",
      )}
    >
      {state === "pending" && (
        <LoaderCircleIcon
          className="size-3 motion-safe:animate-spin"
          aria-hidden
        />
      )}
      {message}
    </span>
  );
}

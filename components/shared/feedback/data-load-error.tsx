"use client";

import { Button } from "@/components/ui/button";
import { dataLoadFailure } from "@/lib/messages/api-error-message";

export function DataLoadError({
  resourceName,
  error,
  onRetry,
  isRetrying = false,
}: {
  resourceName: string;
  error?: unknown;
  onRetry: () => void;
  isRetrying?: boolean;
}) {
  const { message, canRetry } = dataLoadFailure(resourceName, error);
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 border-y py-4 text-sm"
    >
      <p className="min-w-0 wrap-anywhere">{message}</p>
      {canRetry && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isRetrying}
          onClick={onRetry}
        >
          {isRetrying ? "再試行中…" : "再試行"}
        </Button>
      )}
    </div>
  );
}

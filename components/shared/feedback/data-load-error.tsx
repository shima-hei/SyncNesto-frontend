"use client";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/error";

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
  const forbidden = error instanceof ApiError && error.status === 403;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 border-y py-4 text-sm"
    >
      <p>
        {forbidden
          ? `${resourceName}を閲覧する権限がありません。`
          : `${resourceName}を取得できませんでした。通信状態を確認してください。`}
      </p>
      {!forbidden && (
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

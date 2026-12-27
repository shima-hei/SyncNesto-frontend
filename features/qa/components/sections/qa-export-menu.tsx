"use client";

import { DownloadIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FieldError } from "@/components/ui/field";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";

import {
  QA_EXPORT_FORMATS,
  type QaExportFormat,
  qaExportFilename,
} from "../../lib/qa-transfer";

/** 出力・取り込みの失敗理由。APIが返した理由（件数の上限・列の不足など）をそのまま見せる。 */
export function qaTransferErrorMessage(error: unknown, fallback: string) {
  if (
    error instanceof ApiError &&
    [400, 403, 404, 409].includes(error.status) &&
    error.message
  )
    return error.message;
  return getApiErrorMessage(error, fallback) ?? fallback;
}

/**
 * 一覧の現在の絞り込み条件で、xlsxかCSV（UTF-8・BOM付き）を出力する。
 * ``path`` は社内なら ``/projects/{id}/qa-items/export``、招待ゲストなら共有側のパス。
 */
export function QaExportMenu({
  path,
  params,
  label,
}: {
  path: string;
  params: Record<string, unknown>;
  label: string;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function download(format: QaExportFormat) {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const blob = await apiClient<Blob>(path, {
        params: { ...params, format },
        responseType: "blob",
        cache: "no-store",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = qaExportFilename(label, format);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (caught) {
      setError(qaTransferErrorMessage(caught, "出力できませんでした。"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            aria-busy={pending}
          >
            <DownloadIcon data-icon="inline-start" />
            {pending ? "出力中…" : "出力"}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {QA_EXPORT_FORMATS.map((format) => (
            <DropdownMenuItem
              key={format.value}
              onSelect={() => void download(format.value)}
            >
              {format.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {error ? (
        <FieldError className="max-w-72 text-right">{error}</FieldError>
      ) : null}
    </div>
  );
}

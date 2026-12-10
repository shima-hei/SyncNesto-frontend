"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";

export function GanttWorkbookDialog({
  projectId,
  start,
  end,
  rows,
  hasUnsaved,
}: {
  projectId: number;
  start: string;
  end: string;
  rows: number[];
  hasUnsaved: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<"visible" | "all">("visible");
  const [from, setFrom] = useState(start);
  const [through, setThrough] = useState(end);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  function toggle(next: boolean) {
    if (saving) return;
    if (next) {
      setFrom(start);
      setThrough(end);
      setError("");
    }
    setOpen(next);
  }
  async function download() {
    if (saving || !from || !through || from > through) return;
    setSaving(true);
    setError("");
    try {
      const blob = await apiClient<Blob>(
        `/projects/${projectId}/gantt/export`,
        {
          method: "POST",
          body: JSON.stringify({
            audience: "internal",
            scope,
            start: from,
            end: through,
            task_ids: scope === "visible" ? rows : [],
          }),
          responseType: "blob",
          cache: "no-store",
        },
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `gantt-${projectId}-${from}-${through}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setOpen(false);
    } catch (err) {
      setError(getApiErrorMessage(err) ?? "Excelを出力できませんでした。");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          Excel出力
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>ガントをExcelに出力</DialogTitle>
          <DialogDescription>
            サーバーで確定したデータを出力し、タスクごとの版を記載します。
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void download();
          }}
        >
          <label className="grid gap-1 text-sm">
            出力先
            <select
              className="h-8 rounded-md border bg-background px-2"
              aria-label="出力先"
              defaultValue="internal"
            >
              <option value="internal">社内向け</option>
              <option value="external" disabled>
                社外向け（公開項目未設定）
              </option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            対象範囲
            <select
              className="h-8 rounded-md border bg-background px-2"
              aria-label="対象範囲"
              value={scope}
              onChange={(event) => setScope(event.target.value as typeof scope)}
            >
              <option value="visible">表示中のタスク（{rows.length}件）</option>
              <option value="all">案件の全タスク</option>
            </select>
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              開始
              <Input
                required
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm">
              終了
              <Input
                required
                type="date"
                value={through}
                onChange={(event) => setThrough(event.target.value)}
              />
            </label>
          </div>
          {hasUnsaved && (
            <p className="text-sm text-muted-foreground">
              未保存・保存結果確認中の変更は、サーバーで確定済みの値で出力されます。
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="submit"
              disabled={saving || !from || !through || from > through}
            >
              {saving ? "出力中…" : "確定データを出力"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { InspectorSheetContent } from "@/components/shared/detail/inspector-sheet-content";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/error";
import { createTaskProjectsProjectIdTasksPost } from "@/lib/api/generated/tasks/tasks";
import { toTsv, type TableDelimiter } from "@/lib/tables/tabular-text";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import {
  invalidateTaskProjectSurfaces,
  invalidateRequirementTaskList,
  invalidateRequirementTaskProgress,
} from "../../lib/task-cache";
import { toTaskCreate } from "../../lib/task-mappers";
import {
  parseTaskBatch,
  taskBatchLimit,
  type TaskBatchRow,
} from "../../lib/task-batch-import";
import type { TaskFormValues } from "../../types/task-form";

type Result = { state: "saved" | "failed" | "unknown"; message: string };

export function TaskBatchCreate({
  projectId,
  parentTitle,
  defaults,
}: {
  projectId: number;
  parentTitle?: string;
  defaults: TaskFormValues;
}) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("タスク名\t説明\n");
  const [delimiter, setDelimiter] = useState<TableDelimiter>("\t");
  const [preview, setPreview] = useState<TaskBatchRow[]>([]);
  const [results, setResults] = useState<Record<number, Result>>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [confirmReconciliation, setConfirmReconciliation] = useState(false);
  const inFlight = useRef(false);
  const fileRevision = useRef(0);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      fileRevision.current += 1;
    };
  }, []);
  const hasResults = Object.keys(results).length > 0;
  const hasUnknown = Object.values(results).some(
    (row) => row.state === "unknown",
  );
  useEffect(() => {
    if (!pending) return;
    const prevent = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [pending]);

  async function readFile(file: File) {
    const revision = ++fileRevision.current;
    setPreview([]);
    setError("");
    setText("");
    if (file.size > taskBatchLimit.bytes) {
      setError("アップロードできるファイルは1 MiBまでです。");
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      let input: string;
      try {
        input = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      } catch {
        input = new TextDecoder("shift_jis", { fatal: true }).decode(buffer);
      }
      if (revision !== fileRevision.current) return;
      setDelimiter(file.name.toLowerCase().endsWith(".tsv") ? "\t" : ",");
      setText(input);
    } catch {
      if (revision === fileRevision.current)
        setError(
          "ファイルを読み込めませんでした。UTF-8またはShift_JISのCSV・TSVを選択してください。",
        );
    }
  }

  function editRemaining() {
    const headings = `タスク名${delimiter}説明\n`;
    const remaining = preview.filter(
      (row) =>
        results[row.line]?.state !== "saved" &&
        results[row.line]?.state !== "unknown",
    );
    const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;
    setText(
      headings +
        (delimiter === "\t"
          ? toTsv(
              remaining.map((row) => [
                { value: row.title },
                { value: row.description },
              ]),
            )
          : remaining
              .map((row) =>
                [quote(row.title), quote(row.description)].join(delimiter),
              )
              .join("\n")),
    );
    setPreview([]);
    setResults({});
    setConfirmReconciliation(false);
  }

  async function register() {
    if (inFlight.current) return;
    const remaining = preview.filter(
      ({ line }) =>
        results[line]?.state !== "saved" && results[line]?.state !== "unknown",
    );
    if (!remaining.length) return;
    inFlight.current = true;
    setPending(true);
    try {
      for (const row of remaining) {
        if (!mounted.current) break;
        let result: Result;
        try {
          const task = await createTaskProjectsProjectIdTasksPost(
            projectId,
            toTaskCreate(
              { ...defaults, title: row.title, description: row.description },
              user?.id,
            ),
          );
          result = { state: "saved", message: `登録済み ${task.task_code}` };
        } catch (cause) {
          const rejected =
            cause instanceof ApiError &&
            cause.status >= 400 &&
            cause.status < 500 &&
            cause.status !== 408;
          result = rejected
            ? {
                state: "failed",
                message:
                  getApiErrorMessage(cause, "登録できませんでした。") ??
                  "登録できませんでした。",
              }
            : {
                state: "unknown",
                message: "結果不明。タスク一覧で登録状況を確認してください。",
              };
        }
        setResults((current) => ({ ...current, [row.line]: result }));
        if (result.state !== "saved") break;
      }
      const refresh: Promise<unknown>[] = [
        invalidateTaskProjectSurfaces(client, projectId),
      ];
      const requirement = Number(defaults.requirementId);
      if (requirement > 0) {
        refresh.push(
          invalidateRequirementTaskList(client, requirement),
          invalidateRequirementTaskProgress(client, requirement),
        );
      }
      await Promise.all(refresh);
    } finally {
      setPending(false);
      inFlight.current = false;
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!inFlight.current) setOpen(next);
      }}
    >
      <SheetTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          表から一括登録
        </Button>
      </SheetTrigger>
      <InspectorSheetContent preference="task-batch">
        <SheetHeader className="border-b pe-14">
          <SheetTitle>タスクを表から登録</SheetTitle>
          <SheetDescription>
            {parentTitle
              ? `「${parentTitle}」の子タスク`
              : "このプロジェクトのタスク"}
            を作成します。1回につき20件まで。
          </SheetDescription>
        </SheetHeader>
        <div className="grid min-h-0 gap-4 overflow-y-auto p-4">
          <Field>
            <FieldLabel htmlFor="task-batch-delimiter">区切り文字</FieldLabel>
            <select
              id="task-batch-delimiter"
              className="h-9 rounded-md border bg-background px-2"
              value={delimiter}
              disabled={pending || hasResults}
              onChange={(event) => {
                const next = event.target.value as TableDelimiter;
                fileRevision.current += 1;
                if (text === `タスク名${delimiter}説明\n`)
                  setText(`タスク名${next}説明\n`);
                setDelimiter(next);
                setPreview([]);
                setError("");
              }}
            >
              <option value={"\t"}>タブ区切り（Excelから貼り付け）</option>
              <option value=",">カンマ区切り（CSV）</option>
            </select>
          </Field>
          <Field>
            <FieldLabel htmlFor="task-batch-file">CSV・TSVファイル</FieldLabel>
            <Input
              id="task-batch-file"
              type="file"
              accept=".csv,.tsv,text/csv,text/tab-separated-values"
              disabled={pending || hasResults}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) void readFile(file);
                event.currentTarget.value = "";
              }}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="task-batch-text">貼り付ける表</FieldLabel>
            <Textarea
              id="task-batch-text"
              aria-describedby="task-batch-help"
              rows={5}
              value={text}
              readOnly={pending || hasResults}
              onChange={(event) => {
                fileRevision.current += 1;
                setText(event.target.value);
                setPreview([]);
                setError("");
              }}
            />
            <p id="task-batch-help" className="text-xs text-muted-foreground">
              見出しは「タスク名」と、必要に応じて「説明」を指定します。
            </p>
          </Field>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {!hasResults && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="justify-self-start"
              disabled={pending}
              onClick={() => {
                try {
                  setPreview(parseTaskBatch(text, delimiter));
                  setError("");
                } catch (cause) {
                  setPreview([]);
                  setError(
                    cause instanceof Error
                      ? cause.message
                      : "内容を確認してください。",
                  );
                }
              }}
            >
              登録内容を確認
            </Button>
          )}
          {preview.length > 0 && (
            <>
              <ul
                aria-label="登録するタスク"
                className="divide-y border-y text-sm"
              >
                {preview.map((row) => (
                  <li key={row.line} className="grid min-w-0 gap-1 py-2">
                    <p className="font-medium wrap-anywhere">
                      {row.line}行目 · {row.title}
                    </p>
                    {row.description && (
                      <p
                        className="line-clamp-2 whitespace-pre-wrap wrap-anywhere text-muted-foreground"
                        title={row.description}
                      >
                        {row.description}
                      </p>
                    )}
                    <p
                      className={
                        results[row.line]?.state === "failed"
                          ? "text-destructive"
                          : "text-muted-foreground"
                      }
                    >
                      {results[row.line]?.message ?? "未登録"}
                    </p>
                  </li>
                ))}
              </ul>
              <p role="status" className="text-sm text-muted-foreground">
                {pending
                  ? "登録中…"
                  : `登録済み ${Object.values(results).filter((row) => row.state === "saved").length} / ${preview.length}件`}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={() => void register()}
                  disabled={
                    pending ||
                    hasUnknown ||
                    preview.every((row) => results[row.line]?.state === "saved")
                  }
                >
                  {hasResults ? "未登録から再開" : `${preview.length}件を登録`}
                </Button>
                {hasResults && !pending && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      hasUnknown
                        ? setConfirmReconciliation(true)
                        : editRemaining()
                    }
                  >
                    {hasUnknown ? "照合して作業を再開" : "未登録の表を編集"}
                  </Button>
                )}
                {hasUnknown && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOpen(false)}
                  >
                    閉じて一覧で確認
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </InspectorSheetContent>
      <ConfirmDialog
        open={confirmReconciliation}
        onOpenChange={setConfirmReconciliation}
        title="結果不明の行を照合しましたか？"
        description="照合した行を、次の登録の入力から除外します。登録状況はタスク一覧で確認できます。"
        confirmLabel="照合済みとして進む"
        onConfirm={editRemaining}
      />
    </Sheet>
  );
}

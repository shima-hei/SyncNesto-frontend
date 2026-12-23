"use client";

import { useQueryClient } from "@tanstack/react-query";
import { UploadIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { QaImportPreview } from "@/lib/api/generated/model";
import {
  commitQaImportProjectsProjectIdQaItemsImportCommitPost as commitImport,
  previewQaImportProjectsProjectIdQaItemsImportPreviewPost as previewImport,
} from "@/lib/api/generated/qa/qa";
import { formatDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";

import { QA_VISIBILITY_LABELS } from "../../lib/qa";
import { qaKeys } from "../../lib/qa-keys";
import {
  decodeQaCsv,
  QA_IMPORT_MAX_BYTES,
  qaImportPlan,
} from "../../lib/qa-transfer";
import { qaTransferErrorMessage } from "./qa-export-menu";

type Loaded = { name: string; content: string; preview: QaImportPreview };

const WIDE_ONLY = "hidden sm:table-cell";

function RowResult({ errors }: { errors: string[] }) {
  if (!errors.length)
    return <span className="text-muted-foreground">登録できます</span>;
  return (
    <ul className="flex flex-col gap-0.5 text-destructive">
      {errors.map((message) => (
        <li key={message}>{message}</li>
      ))}
    </ul>
  );
}

/**
 * CSVから新規の質問を取り込む（QA-009）。ファイルを選ぶとプレビューだけを行い、
 * 「登録」を押すまで何も保存しない。誤りのある行は理由とともに示し、
 * 誤りのない行だけ登録するか、取り込みをやめるかを選ぶ。
 */
export function QaImportDialog({ projectId }: { projectId: number }) {
  const id = useId();
  const cache = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [skipErrors, setSkipErrors] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  function reset() {
    setLoaded(null);
    setSkipErrors(true);
    setError("");
    if (input.current) input.current.value = "";
  }

  function toggle(next: boolean) {
    if (pending) return;
    if (!next) reset();
    setOpen(next);
  }

  async function choose(file: File | undefined) {
    setLoaded(null);
    setError("");
    if (!file) return;
    if (file.size > QA_IMPORT_MAX_BYTES) {
      setError("ファイルが大きすぎます。2MB以下のCSVを選んでください。");
      return;
    }
    setPending(true);
    try {
      const content = decodeQaCsv(await file.arrayBuffer());
      const preview = await previewImport(projectId, { content });
      setLoaded({ name: file.name, content, preview });
      setSkipErrors(true);
    } catch (caught) {
      setError(qaTransferErrorMessage(caught, "CSVを確認できませんでした。"));
    } finally {
      setPending(false);
    }
  }

  const preview = loaded?.preview;
  const plan = preview ? qaImportPlan(preview.valid, preview.invalid) : null;
  const commitLabel = !preview
    ? "登録"
    : preview.invalid > 0 && !skipErrors
      ? "取り込みをやめる"
      : `${preview.valid}件を登録`;

  async function commit() {
    if (!loaded || !preview || !plan || pending) return;
    if (preview.invalid > 0 && !skipErrors) {
      toggle(false);
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await commitImport(projectId, {
        content: loaded.content,
        on_error: plan.onError,
      });
      await cache.invalidateQueries({ queryKey: qaKeys.all(projectId) });
      const codes = result.created.map((row) => row.qa_code);
      toast.success(
        `${codes.length}件の質問を登録しました（${codes[0]}${
          codes.length > 1 ? `〜${codes.at(-1)}` : ""
        }）。`,
      );
      setPending(false);
      toggle(false);
    } catch (caught) {
      setPending(false);
      setError(qaTransferErrorMessage(caught, "登録できませんでした。"));
    }
  }

  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline">
          <UploadIcon data-icon="inline-start" />
          CSV取り込み
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-cols-1 overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>CSVから質問を取り込む</DialogTitle>
          <DialogDescription>
            新しい質問だけを登録します。内容を確認してから登録するまで、何も保存しません。
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor={`${id}-file`}>CSVファイル</FieldLabel>
          <Input
            ref={input}
            id={`${id}-file`}
            type="file"
            accept=".csv,text/csv"
            disabled={pending}
            onChange={(event) => void choose(event.target.files?.[0])}
          />
          <FieldDescription>
            1行目は見出しです。「件名」は必須で、「質問内容」「分類」「回答者」（メールアドレスか氏名）「回答希望日」（YYYY-MM-DD）「公開範囲」（社内限定・顧客公開）を読み取ります。それ以外の列は使いません。IDのある行（出力した既存の質問）は取り込めません。文字コードはUTF-8とShift_JISに対応しています。
          </FieldDescription>
        </Field>

        {preview ? (
          <section
            aria-labelledby={`${id}-summary`}
            className="flex min-w-0 flex-col gap-3"
          >
            <p id={`${id}-summary`} className="text-sm" role="status">
              {loaded?.name}：{preview.total}行のうち、
              <strong>{preview.valid}行</strong>を登録できます。
              {preview.invalid > 0 ? (
                <span className="text-destructive">
                  {preview.invalid}行に誤りがあります。
                </span>
              ) : null}
            </p>
            <div className="max-h-80 overflow-auto rounded-md border">
              <Table>
                <TableHeader className="sticky top-0 bg-background">
                  <TableRow>
                    <TableHead className="w-14">行</TableHead>
                    <TableHead>件名</TableHead>
                    <TableHead className={WIDE_ONLY}>回答者</TableHead>
                    <TableHead className={WIDE_ONLY}>回答希望日</TableHead>
                    <TableHead className={WIDE_ONLY}>公開範囲</TableHead>
                    <TableHead className={cn(WIDE_ONLY, "w-64")}>
                      確認結果
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.rows.map((row) => (
                    <TableRow
                      key={row.line}
                      className={cn(row.errors.length && "bg-destructive/5")}
                    >
                      <TableCell className="tabular-nums">{row.line}</TableCell>
                      <TableCell
                        className="whitespace-normal sm:max-w-72 sm:truncate"
                        title={row.title}
                      >
                        {row.title || "—"}
                        {/* 狭い画面では列を省き、確認結果を件名の下に出す。 */}
                        <div className="mt-1 sm:hidden">
                          <RowResult errors={row.errors} />
                        </div>
                      </TableCell>
                      <TableCell className={cn(WIDE_ONLY, "max-w-32 truncate")}>
                        {row.answerer?.name ?? "—"}
                      </TableCell>
                      <TableCell className={WIDE_ONLY}>
                        {row.due_date ? formatDate(row.due_date) : "—"}
                      </TableCell>
                      <TableCell className={WIDE_ONLY}>
                        {QA_VISIBILITY_LABELS[row.visibility]}
                      </TableCell>
                      <TableCell className={cn(WIDE_ONLY, "whitespace-normal")}>
                        <RowResult errors={row.errors} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {preview.invalid > 0 && preview.valid > 0 ? (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-medium">
                  誤りのある行の扱い
                </legend>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name={`${id}-mode`}
                    checked={skipErrors}
                    onChange={() => setSkipErrors(true)}
                  />
                  誤りのない{preview.valid}行だけ登録する
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name={`${id}-mode`}
                    checked={!skipErrors}
                    onChange={() => setSkipErrors(false)}
                  />
                  取り込みをやめる（何も登録しない）
                </label>
              </fieldset>
            ) : null}
            {preview.valid === 0 ? (
              <p className="text-sm text-muted-foreground">
                登録できる行がありません。CSVを直してから、もう一度選んでください。
              </p>
            ) : null}
          </section>
        ) : null}
        {error ? <FieldError>{error}</FieldError> : null}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => toggle(false)}
          >
            キャンセル
          </Button>
          <Button
            type="button"
            disabled={pending || !plan?.canCommit}
            aria-busy={pending}
            onClick={() => void commit()}
          >
            {pending ? "処理中…" : commitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

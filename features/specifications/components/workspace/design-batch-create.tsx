"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  MutationFeedback,
  mutationFailure,
} from "@/components/shared/forms/mutation-feedback";
import { ApiError } from "@/lib/api/error";
import {
  parseDelimitedText,
  toSpreadsheetTsv,
  type TableDelimiter,
} from "@/lib/tables/tabular-text";
import { ScreenWorkPane } from "./screen-work-pane";
import { useDesignFormGuard } from "./use-design-form-guard";

type PreviewRow = { line: number; title: string };
type RowResult = { state: "success" | "error" | "unknown"; note: string };
const limits = { rows: 20, bytes: 1024 * 1024 };

export function DesignBatchCreate({
  projectId,
  kind,
  title,
  scope,
  save,
  refresh,
  close,
  guardRef,
}: {
  projectId: number;
  kind: "api" | "database";
  title: string;
  scope: string;
  save: (title: string) => Promise<string>;
  refresh: () => Promise<unknown>;
  close: () => void;
  guardRef: RefObject<(() => boolean) | null>;
}) {
  const [text, setText] = useState("名称\n");
  const [delimiter, setDelimiter] = useState<TableDelimiter>("\t");
  const [preview, setPreview] = useState<PreviewRow[]>([]);
  const [mapping, setMapping] = useState<{
    columns: string[];
    name: number;
    header: boolean;
  }>();
  const [results, setResults] = useState<Record<number, RowResult>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const sequence = useRef(0);
  const mounted = useRef(false);
  const hasResults = Object.keys(results).length > 0;
  const unresolved = Object.values(results).some(
    (result) => result.state === "unknown",
  );
  const dirty = text !== "名称\n";
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const allow = useDesignFormGuard({
    busy,
    dirty,
    pending,
    guardRef,
    message: "一括登録の入力と確認結果を閉じますか？",
  });
  const cancel = () => {
    if (allow()) close();
  };

  function validate() {
    setError("");
    try {
      const rows = parseDelimitedText(text, delimiter, limits);
      const first = rows[0]?.values ?? [];
      const width = rows.reduce(
        (max, row) => Math.max(max, row.values.length),
        0,
      );
      const suggested = first.findIndex((value) =>
        /^(名称|API名|論理名|名前|name|title)$/i.test(value.trim()),
      );
      const header = mapping?.header ?? suggested >= 0;
      const name = mapping?.name ?? Math.max(0, suggested);
      if (width > 1 && !mapping) {
        setMapping({
          columns: Array.from(
            { length: width },
            (_, index) => first[index] ?? "",
          ),
          name,
          header,
        });
        return;
      }
      const seen = new Set<string>();
      const next = rows.slice(header ? 1 : 0).map(({ line, values }) => {
        const title = values[name]?.trim() ?? "";
        if (!title || title.length > 200)
          throw new Error(`${line}行目に200文字以内の名称を入力してください。`);
        if (seen.has(title))
          throw new Error(`${line}行目の名称が同じ入力内で重複しています。`);
        seen.add(title);
        return { line, title };
      });
      if (!next.length || next.length > limits.rows)
        throw new Error(`1件以上${limits.rows}件以内で入力してください。`);
      setPreview(next);
    } catch (cause) {
      setPreview([]);
      setError((cause as Error).message);
    }
  }

  async function register() {
    if (busy.current || unresolved) return;
    busy.current = true;
    setPending(true);
    try {
      for (const row of preview) {
        if (!mounted.current) break;
        if (results[row.line]?.state === "success") continue;
        try {
          const note = await save(row.title);
          setResults((current) => ({
            ...current,
            [row.line]: { state: "success", note },
          }));
        } catch (error) {
          const state =
            mutationFailure(error) === "unknown" ? "unknown" : "error";
          setResults((current) => ({
            ...current,
            [row.line]: {
              state,
              note:
                state === "unknown"
                  ? "一覧で照合するまで再送できません。"
                  : (error as Error).message,
            },
          }));
          if (!(error instanceof ApiError && [409, 422].includes(error.status)))
            break;
        }
      }
      await refresh();
    } finally {
      setPending(false);
      busy.current = false;
    }
  }

  function resume() {
    if (unresolved && !window.confirm("一覧で結果不明の行を照合しましたか？"))
      return;
    const remaining = preview.filter(
      (row) =>
        results[row.line]?.state !== "success" &&
        results[row.line]?.state !== "unknown",
    );
    setText(
      toSpreadsheetTsv([["名称"], ...remaining.map((row) => [row.title])]),
    );
    setDelimiter("\t");
    setMapping(undefined);
    setResults({});
    setPreview([]);
    setError("");
  }
  return (
    <ScreenWorkPane
      projectId={projectId}
      preference={`design:${kind}:batch`}
      title={title}
      busy={pending}
      close={cancel}
    >
      <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-4">
        <p className="text-sm text-muted-foreground">
          {scope} に名称だけで下書きを登録します。1回20件まで。
        </p>
        <label className="grid gap-1 text-sm">
          区切り文字
          <select
            className="h-8 rounded border bg-background px-2"
            disabled={pending || hasResults}
            value={delimiter}
            onChange={(event) => {
              setDelimiter(event.target.value as TableDelimiter);
              setMapping(undefined);
              setPreview([]);
            }}
          >
            <option value={"\t"}>タブ（Excel）</option>
            <option value=",">カンマ（CSV）</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          CSV／TSVファイル
          <Input
            type="file"
            accept=".csv,.tsv,text/csv,text/tab-separated-values"
            disabled={pending || hasResults}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              const revision = ++sequence.current;
              setMapping(undefined);
              setPreview([]);
              setError("");
              if (file.size > limits.bytes) {
                setError("ファイルは1 MiBまでです。");
                return;
              }
              try {
                const data = await file.arrayBuffer();
                let next: string;
                try {
                  next = new TextDecoder("utf-8", { fatal: true }).decode(data);
                } catch {
                  next = new TextDecoder("shift_jis", { fatal: true }).decode(
                    data,
                  );
                }
                if (!mounted.current || revision !== sequence.current) return;
                setDelimiter(
                  file.name.toLowerCase().endsWith(".csv") ? "," : "\t",
                );
                setText(next);
              } catch {
                if (revision === sequence.current)
                  setError("ファイルを読み込めませんでした。");
              }
            }}
          />
        </label>
        <label className="grid gap-1 text-sm">
          貼り付ける名称
          <Textarea
            value={text}
            disabled={pending || hasResults}
            onChange={(event) => {
              sequence.current++;
              setText(event.target.value);
              setMapping(undefined);
              setPreview([]);
              setError("");
            }}
          />
        </label>
        {mapping && !hasResults && (
          <fieldset
            disabled={pending}
            className="grid gap-2 rounded-md border p-2 text-sm"
          >
            <legend>列の対応</legend>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={mapping.header}
                onChange={(event) => {
                  setMapping({ ...mapping, header: event.target.checked });
                  setPreview([]);
                }}
              />
              1行目は見出し
            </label>
            <label className="grid gap-1">
              名称に使用する列
              <select
                className="h-8 min-w-0 rounded border bg-background px-2"
                value={mapping.name}
                onChange={(event) => {
                  setMapping({ ...mapping, name: Number(event.target.value) });
                  setPreview([]);
                }}
              >
                {mapping.columns.map((column, index) => (
                  <option key={index} value={index}>
                    {index + 1}列目{column ? ` · ${column.slice(0, 80)}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-muted-foreground">
              名称以外の列は取り込みません。固有項目は各設計の詳細から編集できます。
            </p>
          </fieldset>
        )}
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        {!!preview.length && (
          <>
            <ul className="divide-y border-y text-sm" aria-label="登録する設計">
              {preview.map((row) => (
                <li key={row.line} className="py-1 wrap-anywhere">
                  <span>
                    {row.line}行目 · {row.title}
                  </span>
                  {results[row.line] && (
                    <div>
                      <MutationFeedback state={results[row.line].state} />{" "}
                      <span>{results[row.line].note}</span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {pending && <MutationFeedback state="pending" />}
          </>
        )}
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t px-4 py-3">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={cancel}
        >
          {hasResults ? "閉じる" : "キャンセル"}
        </Button>
        {hasResults ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={resume}
          >
            {unresolved ? "照合して残りを編集" : "未登録行を編集"}
          </Button>
        ) : preview.length ? (
          <Button
            type="button"
            size="sm"
            disabled={pending}
            onClick={() => void register()}
          >
            {preview.length}件を登録
          </Button>
        ) : (
          <Button type="button" size="sm" disabled={pending} onClick={validate}>
            登録内容を確認
          </Button>
        )}
      </footer>
    </ScreenWorkPane>
  );
}

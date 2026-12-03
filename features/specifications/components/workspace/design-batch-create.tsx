"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  MutationFeedback,
  mutationFailure,
} from "@/components/shared/forms/mutation-feedback";
import {
  parseDelimitedText,
  type TableDelimiter,
} from "@/lib/tables/tabular-text";
import { ScreenWorkPane } from "./screen-work-pane";

type PreviewRow = { line: number; title: string };
type RowResult = { state: "success" | "error" | "unknown"; note: string };
const limits = { rows: 20, bytes: 1024 * 1024 };

export function DesignBatchCreate({
  title,
  scope,
  save,
  refresh,
  close,
  guardRef,
}: {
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
  useEffect(() => {
    const allow = () =>
      !busy.current &&
      (!dirty || window.confirm("一括登録の入力と確認結果を閉じますか？"));
    guardRef.current = allow;
    const before = (event: BeforeUnloadEvent) => {
      if (dirty || busy.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", before);
    return () => {
      if (guardRef.current === allow) guardRef.current = null;
      window.removeEventListener("beforeunload", before);
    };
  }, [dirty, guardRef]);

  function validate() {
    setError("");
    try {
      const rows = parseDelimitedText(text, delimiter, limits);
      const start = /^(名称|API名|論理名)$/i.test(
        rows[0]?.values[0].trim() ?? "",
      )
        ? 1
        : 0;
      const next = rows.slice(start).map(({ line, values }) => {
        const title = values[0].trim();
        if (values.length !== 1 || !title || title.length > 200)
          throw new Error(
            `${line}行目に200文字以内の名称を1列だけ入力してください。`,
          );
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
      "名称\n" +
        remaining
          .map((row) => `"${row.title.replaceAll('"', '""')}"`)
          .join("\n"),
    );
    setResults({});
    setPreview([]);
    setError("");
  }
  return (
    <ScreenWorkPane
      title={title}
      busy={pending}
      close={() => {
        if (guardRef.current?.() !== false) close();
      }}
    >
      <div className="grid max-h-[75dvh] gap-3 overflow-y-auto p-4">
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
              setPreview([]);
              setError("");
            }}
          />
        </label>
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        {!hasResults && (
          <Button type="button" variant="outline" onClick={validate}>
            登録内容を確認
          </Button>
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
            {!hasResults && (
              <Button disabled={pending} onClick={() => void register()}>
                {preview.length}件を登録
              </Button>
            )}
            {hasResults && !pending && (
              <Button variant="outline" onClick={resume}>
                {unresolved ? "照合して残りを編集" : "未登録行を編集"}
              </Button>
            )}
          </>
        )}
      </div>
    </ScreenWorkPane>
  );
}

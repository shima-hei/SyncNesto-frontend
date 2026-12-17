"use client";

import { useRef, useState } from "react";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { planGridPaste } from "@/lib/tables/grid-paste";
import { getConflictCurrent } from "@/lib/api/conflict";
import {
  compareGridChange,
  type GridConflict,
} from "@/lib/tables/grid-conflict";
import type { GridAddress, GridRange } from "@/lib/tables/grid-geometry";

type TitleItem = { id: number; title: string; version: number };
type TitleChange = {
  id: number;
  before: string;
  after: string;
  version: number;
};

export function useGridTitlePaste<
  Column extends string,
  Saved extends TitleItem,
>({
  rows,
  projectId,
  columns,
  scope,
  comparisonScope,
  getItem,
  maxLength,
  save,
  reconcile,
  label,
  titleLabel = "名称",
}: {
  rows: readonly number[];
  projectId: number;
  columns: readonly Column[];
  scope: string;
  comparisonScope: string;
  getItem: (id: number) => TitleItem | undefined;
  maxLength: number;
  save: (change: TitleChange) => Promise<Saved>;
  reconcile: (saved: Saved[]) => Promise<unknown>;
  label: (id: number) => string;
  titleLabel?: string;
}) {
  const [preview, setPreview] = useState<{
    scope: string;
    changes: TitleChange[];
  }>();
  const [pending, setPending] = useState(false);
  const [single, setSingle] = useState<{
    scope: string;
    change: TitleChange;
  }>();
  const [allowPartial, setAllowPartial] = useState(false);
  const [status, setStatus] = useState("");
  const [comparison, setComparison] = useState<{
    scope: string;
    value: GridConflict;
  }>();
  const [unknown, setUnknown] = useState<number>();
  const [protectedItem, setProtectedItem] = useState<number>();
  const inFlight = useRef(false);
  if (preview && preview.scope !== scope && !pending) {
    setPreview(undefined);
    setStatus(
      "一覧の表示が変わりました。貼り付け内容をもう一度確認してください。",
    );
  }
  if (single && single.scope !== scope) setSingle(undefined);
  if (
    comparison &&
    (comparison.scope !== comparisonScope || !getItem(comparison.value.id))
  )
    setComparison(undefined);

  function compare(change: TitleChange, current: unknown) {
    const value = compareGridChange(
      {
        id: change.id,
        project_id: projectId,
        version: change.version,
        title: change.before,
      },
      { title: change.after },
      current,
    );
    if (value) setComparison({ scope: comparisonScope, value });
  }

  function prepare(
    text: string,
    address: GridAddress<number, Column>,
    range?: GridRange<number, Column>,
  ) {
    if (inFlight.current) return;
    if (single) {
      setStatus("編集中の名称を保存または取り消してください。");
      return;
    }
    if (unknown !== undefined) {
      setStatus(`先に ${label(unknown)} の保存結果を一覧で照合してください。`);
      return;
    }
    setStatus("");
    setComparison(undefined);
    setProtectedItem(undefined);
    setAllowPartial(false);
    try {
      const cells = planGridPaste(text, rows, columns, address, range, true);
      const changes = cells.flatMap(({ address, value }) => {
        const after = value.trim();
        if (!after) return [];
        const item = getItem(address.id);
        if (address.column !== "title" || !item) {
          if (item) setProtectedItem(item.id);
          throw new Error(
            "貼り付け更新は名称列が対象です。ID・詳細設定・状態は一覧から更新できません。",
          );
        }
        if (after.length > maxLength)
          throw new Error(
            `${label(item.id)} の名称は${maxLength}文字までです。`,
          );
        return after !== item.title
          ? [{ id: item.id, before: item.title, after, version: item.version }]
          : [];
      });
      if (cells.length === 1 && changes.length === 1)
        setSingle({ scope, change: changes[0] });
      else if (changes.length) setPreview({ scope, changes });
      else setStatus("貼り付けで変わる名称はありません。");
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "貼り付け内容を確認できませんでした。",
      );
    }
  }

  async function apply() {
    if (!preview || inFlight.current) return;
    const { changes } = preview;
    if (changes.length > 1 && !allowPartial) return;
    const stale = changes.find(
      (change) => getItem(change.id)?.version !== change.version,
    );
    if (preview.scope !== scope || stale) {
      if (stale && preview.scope === scope)
        compare(stale, { ...getItem(stale.id), project_id: projectId });
      setStatus(
        "一覧または版が変わりました。貼り付け内容をもう一度確認してください。",
      );
      setPreview(undefined);
      return;
    }
    inFlight.current = true;
    setPending(true);
    const saved: Saved[] = [];
    const failures: number[] = [];
    let conflict = false;
    let interrupted: number | undefined;
    try {
      for (const change of changes) {
        try {
          saved.push(await save(change));
        } catch (error) {
          if (mutationFailure(error) === "unknown") {
            interrupted = change.id;
            setUnknown(change.id);
            break;
          }
          failures.push(change.id);
          if (mutationFailure(error) === "conflict") {
            conflict = true;
            compare(change, getConflictCurrent(error));
          }
          break;
        }
      }
      await reconcile(saved);
      const remaining =
        changes.length -
        saved.length -
        failures.length -
        (interrupted === undefined ? 0 : 1);
      setStatus(
        [
          `保存済み ${saved.length}件`,
          failures.length
            ? `${conflict ? "版の競合" : "失敗"} ${failures.length}件（${failures.map(label).join("、")}）`
            : "",
          interrupted === undefined ? "" : `結果不明 ${label(interrupted)}`,
          remaining ? `未処理 ${remaining}件` : "",
        ]
          .filter(Boolean)
          .join(" · "),
      );
    } finally {
      setPreview(undefined);
      setPending(false);
      inFlight.current = false;
    }
  }

  return {
    prepare,
    apply,
    pending,
    status,
    comparison: comparison?.value,
    unknown,
    protectedItem,
    single: single?.change,
    closeSingle: () => setSingle(undefined),
    allowPartial,
    setAllowPartial,
    rows: preview?.changes.map((change) => ({
      key: String(change.id),
      label: `${label(change.id)} · 版 ${change.version} · ${titleLabel}`,
      before: change.before,
      after: change.after,
    })),
    close: () => setPreview(undefined),
    finishReconciliation: () => setUnknown(undefined),
  };
}

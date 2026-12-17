"use client";

import { useRef, useState } from "react";
import type { EntityListPaste } from "@/components/shared/grids/entity-list-table";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { gridConflictCurrent, TitleEditBlocked } from "./grid-title-editor";
import { usePasteComparison } from "./use-paste-comparison";
import {
  compareGridChange,
  type ConflictSource,
} from "@/lib/tables/grid-conflict";
import {
  saveListChanges,
  type ListPastePlan,
  type ListSaveResult,
} from "@/lib/tables/entity-list-paste";

export function useEntityListPaste<
  Row extends ConflictSource,
  Values extends { title?: string; priority?: string },
  Read extends Row = Row,
>({
  items,
  projectId,
  documentId,
  canUpdate,
  save,
  batch,
  readForSave,
  read,
  refresh,
  plan,
  code,
  describe,
  priorityLabel,
  afterSave,
}: {
  items: readonly Row[];
  projectId: number;
  documentId?: number;
  canUpdate: boolean;
  save: (row: Row, data: Values, current?: Read) => Promise<unknown>;
  batch?: {
    save: (
      changes: ListPastePlan<Row, Values>["changes"],
      onSaved?: (count: number) => void,
    ) => Promise<ListSaveResult<Row, Values>>;
    reconcile: () => Promise<string>;
  };
  readForSave?: (id: number) => Promise<Read>;
  read: (id: number) => Promise<Read>;
  refresh: (row: Read) => Promise<void>;
  plan: (
    cells: EntityListPaste<string>["cells"],
    items: readonly Row[],
  ) => ListPastePlan<Row, Values>;
  code: (row: Row) => string;
  describe: (latest: Row, values: Values) => string;
  priorityLabel?: (priority?: string) => string;
  afterSave?: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<ListPastePlan<Row, Values>>();
  const [allowPartial, setAllowPartial] = useState(false);
  const [pending, setPending] = useState(false);
  const [unknown, setUnknown] = useState<{
    row: Row;
    values: Values;
    uncertainIds?: number[];
    saved: number;
    remaining: string;
    summary: string;
  }>();
  const [status, setStatus] = useState("");
  const { comparison, setComparison } = usePasteComparison(
    projectId,
    canUpdate,
    documentId,
  );
  const busy = useRef(false);
  const restore = useRef<() => void>(undefined);
  const findRow = (id: number) => items.find((row) => row.id === id);
  const restoreFocus = () => restore.current?.();
  if (
    draft &&
    !pending &&
    (!canUpdate || draft.changes.some(({ row }) => !findRow(row.id)))
  )
    setDraft(undefined);

  function prepare(paste: EntityListPaste<string>) {
    if (busy.current || !canUpdate) return;
    if (unknown) {
      setStatus(
        unknown.uncertainIds
          ? unknown.summary + "。保存結果を先に確認してください。"
          : `${code(unknown.row)} の保存結果を先に確認してください。`,
      );
      return;
    }
    if (draft?.single) {
      setStatus("編集中の値を保存または取り消してください。");
      return;
    }
    setStatus("");
    setComparison(undefined);
    setAllowPartial(false);
    const next = plan(paste.cells, items);
    if (!next.rows.length) {
      setStatus("貼り付けで変わる値はありません。");
      return;
    }
    restore.current = paste.restoreFocus;
    setDraft(next);
  }

  function close() {
    if (draft?.single) requestAnimationFrame(restoreFocus);
    setDraft(undefined);
  }

  async function apply(onSaved?: (count: number) => void) {
    if (
      !draft ||
      busy.current ||
      draft.rows.some(({ error }) => error) ||
      !canUpdate
    )
      return;
    if (draft.changes.length > 1 && !allowPartial) return;
    const stale = draft.changes.find(
      ({ row }) => findRow(row.id)?.version !== row.version,
    );
    if (stale) {
      setComparison(
        compareGridChange(
          stale.row,
          stale.values,
          findRow(stale.row.id),
          priorityLabel,
        ),
      );
      setStatus("対象の版が変わりました。貼り付けをやり直してください。");
      close();
      return;
    }
    busy.current = true;
    setPending(true);
    let failure = "";
    try {
      const result =
        batch && draft.changes.length > 1
          ? await batch.save(draft.changes, onSaved)
          : await saveListChanges(draft.changes, save, readForSave, onSaved);
      const uncertainIds = result.failure?.uncertainIds;
      const remaining = draft.changes.slice(
        result.saved + (uncertainIds?.length ?? Number(!!result.failure)),
      );
      const unprocessed = remaining.length
        ? `未処理（${remaining.map(({ row }) => code(row)).join("、")}）`
        : "";
      const summary = () =>
        [`保存済み ${result.saved}件`, failure, unprocessed]
          .filter(Boolean)
          .join(" · ");
      if (result.failure) {
        const { change, error } = result.failure;
        const failureState =
          error instanceof TitleEditBlocked
            ? error.conflict
              ? "conflict"
              : "error"
            : mutationFailure(error);
        const label =
          failureState === "unknown"
            ? "結果不明"
            : failureState === "conflict"
              ? "版の競合"
              : "失敗";
        failure = `${code(change.row)} ${label}`;
        if (error instanceof TitleEditBlocked)
          failure += "（" + error.message + "）";
        if (failureState === "conflict") {
          setComparison(
            compareGridChange(
              // 個別要件の応答には案件IDがなく、親定義書のIDを照合する。
              change.row.document_id !== undefined
                ? change.row
                : { ...change.row, project_id: projectId },
              change.values,
              gridConflictCurrent(error),
              priorityLabel,
            ),
          );
        }
        if (failureState === "unknown") {
          if (uncertainIds)
            failure = `結果不明（${uncertainIds.map((id) => "#" + id).join("、")}）`;
          setUnknown({
            ...change,
            uncertainIds,
            saved: result.saved,
            remaining: unprocessed,
            summary: summary(),
          });
        }
      }
      setStatus(summary());
      await afterSave?.();
    } finally {
      close();
      setPending(false);
      busy.current = false;
    }
  }

  async function reconcile() {
    if (!unknown || busy.current || !canUpdate) return;
    busy.current = true;
    setPending(true);
    try {
      if (unknown.uncertainIds) {
        if (!batch) throw new Error();
        const result = await batch.reconcile();
        setStatus(
          [
            unknown.saved ? `照合前に保存済み ${unknown.saved}件` : "",
            result,
            unknown.remaining,
          ]
            .filter(Boolean)
            .join(" · "),
        );
        setUnknown(undefined);
        return;
      }
      const latest = await read(unknown.row.id);
      if (latest.id !== unknown.row.id || latest.version < unknown.row.version)
        throw new Error();
      await refresh(latest);
      const current = describe(latest, unknown.values);
      setStatus(`${code(latest)} の版 ${latest.version} を取得。${current}`);
      setUnknown(undefined);
    } catch (error) {
      if (unknown.uncertainIds) {
        const detail =
          error instanceof TitleEditBlocked
            ? error.message
            : "保存結果を確認できませんでした。";
        setStatus(unknown.summary + "。" + detail);
        return;
      }
      if (error instanceof TitleEditBlocked) {
        setStatus(error.message);
        return;
      }
      setStatus(`${code(unknown.row)} の保存結果を確認できませんでした。`);
    } finally {
      setPending(false);
      busy.current = false;
    }
  }

  return {
    prepare,
    apply,
    close,
    restoreFocus,
    reconcile,
    status,
    comparison,
    unknown,
    pending,
    preview: draft && !draft.single ? draft : undefined,
    single: draft?.single ? draft.changes[0] : undefined,
    setSingleValues: (values: Values) =>
      setDraft((draft) =>
        draft?.single
          ? {
              ...draft,
              changes: [{ ...draft.changes[0], values }],
            }
          : draft,
      ),
    allowPartial,
    setAllowPartial,
  };
}

"use client";

import { useRef, useState } from "react";
import type { EntityListPaste } from "@/components/shared/grids/entity-list-table";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { TitleEditBlocked } from "./grid-title-editor";
import {
  saveListChanges,
  type ListPastePlan,
} from "@/lib/tables/entity-list-paste";

export function useEntityListPaste<
  Row extends { id: number; version: number },
  Values extends object,
  Read extends Row = Row,
>({
  items,
  canUpdate,
  save,
  readForSave,
  read,
  refresh,
  plan,
  code,
  describe,
  afterSave,
}: {
  items: readonly Row[];
  canUpdate: boolean;
  save: (row: Row, data: Values, current?: Read) => Promise<unknown>;
  readForSave?: (id: number) => Promise<Read>;
  read: (id: number) => Promise<Read>;
  refresh: (row: Read) => Promise<void>;
  plan: (
    cells: EntityListPaste<string>["cells"],
    items: readonly Row[],
  ) => ListPastePlan<Row, Values>;
  code: (row: Row) => string;
  describe: (latest: Row, values: Values) => string;
  afterSave?: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<ListPastePlan<Row, Values>>();
  const [allowPartial, setAllowPartial] = useState(false);
  const [pending, setPending] = useState(false);
  const [unknown, setUnknown] = useState<{ row: Row; values: Values }>();
  const [status, setStatus] = useState("");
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
      setStatus(`${code(unknown.row)} の保存結果を先に確認してください。`);
      return;
    }
    if (draft?.single) {
      setStatus("編集中の値を保存または取り消してください。");
      return;
    }
    setStatus("");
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
    if (
      draft.changes.some(({ row }) => findRow(row.id)?.version !== row.version)
    ) {
      setStatus("対象の版が変わりました。貼り付けをやり直してください。");
      close();
      return;
    }
    busy.current = true;
    setPending(true);
    let failure = "";
    try {
      const result = await saveListChanges(
        draft.changes,
        save,
        readForSave,
        onSaved,
      );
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
        if (failureState === "unknown") setUnknown(change);
      }
      const remaining = draft.changes.slice(
        result.saved + Number(Boolean(failure)),
      );
      setStatus(
        [
          `保存済み ${result.saved}件`,
          failure,
          remaining.length
            ? `未処理（${remaining.map(({ row }) => code(row)).join("、")}）`
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
      );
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
      const latest = await read(unknown.row.id);
      if (latest.id !== unknown.row.id || latest.version < unknown.row.version)
        throw new Error();
      await refresh(latest);
      const current = describe(latest, unknown.values);
      setStatus(`${code(latest)} の版 ${latest.version} を取得。${current}`);
      setUnknown(undefined);
    } catch (error) {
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

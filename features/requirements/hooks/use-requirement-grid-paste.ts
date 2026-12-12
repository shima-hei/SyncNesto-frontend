"use client";

import { useRef, useState } from "react";
import type { EntityListPaste } from "@/components/shared/grids/entity-list-table";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import {
  planRequirementGridPaste,
  requirementGridCode,
  type RequirementGridRow,
  type RequirementGridValues,
  type RequirementGridChange,
} from "../lib/requirement-grid-paste";
import { getRequirementPriorityLabel } from "../constants/requirement-options";

export function useRequirementGridPaste<Row extends RequirementGridRow>({
  items,
  canUpdate,
  save,
  read,
  refresh,
}: {
  items: readonly Row[];
  canUpdate: boolean;
  save: (row: Row, data: RequirementGridValues) => Promise<unknown>;
  read: (id: number) => Promise<Row>;
  refresh: (row: Row) => Promise<void>;
}) {
  const [draft, setDraft] =
    useState<ReturnType<typeof planRequirementGridPaste<Row>>>();
  const [allowPartial, setAllowPartial] = useState(false);
  const [pending, setPending] = useState(false);
  const [unknown, setUnknown] = useState<RequirementGridChange<Row>>();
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
      setStatus(
        `${requirementGridCode(unknown.row)} の保存結果を先に確認してください。`,
      );
      return;
    }
    if (draft?.single) {
      setStatus("編集中の値を保存または取り消してください。");
      return;
    }
    setStatus("");
    setAllowPartial(false);
    const plan = planRequirementGridPaste(paste.cells, items);
    if (!plan.rows.length) {
      setStatus("貼り付けで変わる値はありません。");
      return;
    }
    restore.current = paste.restoreFocus;
    setDraft(plan);
  }

  function close() {
    if (draft?.single) requestAnimationFrame(restoreFocus);
    setDraft(undefined);
  }

  async function apply() {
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
    const saved: string[] = [];
    let failure = "";
    try {
      for (const change of draft.changes) {
        try {
          await save(change.row, change.values);
          saved.push(requirementGridCode(change.row));
        } catch (error) {
          const failureState = mutationFailure(error);
          const label =
            failureState === "unknown"
              ? "結果不明"
              : failureState === "conflict"
                ? "版の競合"
                : "失敗";
          failure = `${requirementGridCode(change.row)} ${label}`;
          if (failureState === "unknown") setUnknown(change);
          break;
        }
      }
      const remaining = draft.changes.slice(
        saved.length + Number(Boolean(failure)),
      );
      setStatus(
        [
          `保存済み ${saved.length}件`,
          failure,
          remaining.length
            ? `未処理（${remaining.map(({ row }) => requirementGridCode(row)).join("、")}）`
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
      );
    } finally {
      close();
      setPending(false);
      busy.current = false;
    }
  }

  async function reconcile() {
    if (!unknown || busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      const latest = await read(unknown.row.id);
      if (latest.id !== unknown.row.id || latest.version < unknown.row.version)
        throw new Error();
      await refresh(latest);
      const current = [
        unknown.values.title !== undefined
          ? `現在の名前は ${latest.title} です。`
          : "",
        unknown.values.priority !== undefined && "requirement_code" in latest
          ? `現在の優先度は ${getRequirementPriorityLabel(latest.priority)} です。`
          : "",
      ];
      setStatus(
        `${requirementGridCode(latest)} の版 ${latest.version} を取得。${current.join("")}`,
      );
      setUnknown(undefined);
    } catch {
      setStatus(
        `${requirementGridCode(unknown.row)} の保存結果を確認できませんでした。`,
      );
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
    setSingleValue: (value: string) =>
      setDraft((draft) =>
        draft?.single
          ? {
              ...draft,
              changes: [{ ...draft.changes[0], values: { priority: value } }],
            }
          : draft,
      ),
    allowPartial,
    setAllowPartial,
  };
}

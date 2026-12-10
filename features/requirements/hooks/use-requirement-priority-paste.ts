"use client";

import { useRef, useState } from "react";
import type { EntityListPaste } from "@/components/shared/grids/entity-list-table";
import type { GridPastePreviewRow } from "@/components/shared/grids/grid-paste-preview";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import type { RequirementRead } from "@/lib/api/generated/model";
import { readRequirementProjectsProjectIdRequirementsRequirementIdGet as readRequirement } from "@/lib/api/generated/requirements/requirements";
import {
  getRequirementPriorityLabel,
  REQUIREMENT_PRIORITY_OPTIONS,
} from "../constants/requirement-options";

type Change = { row: RequirementRead; value: string };
type Draft = {
  rows: GridPastePreviewRow[];
  changes: Change[];
  single: boolean;
};

export function useRequirementPriorityPaste({
  projectId,
  requirements,
  canUpdate,
  save,
  refresh,
}: {
  projectId: number;
  requirements: readonly RequirementRead[];
  canUpdate: boolean;
  save: (row: RequirementRead, data: { priority: string }) => Promise<unknown>;
  refresh: (row: RequirementRead) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Draft>();
  const [allowPartial, setAllowPartial] = useState(false);
  const [pending, setPending] = useState(false);
  const [unknown, setUnknown] = useState<Change>();
  const [status, setStatus] = useState("");
  const busy = useRef(false);
  const restore = useRef<() => void>(undefined);
  const findRow = (id: number) => requirements.find((row) => row.id === id);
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
        `${unknown.row.requirement_code} の保存結果を先に確認してください。`,
      );
      return;
    }
    if (draft?.single) {
      setStatus("編集中の優先度を保存または取り消してください。");
      return;
    }
    setStatus("");
    setAllowPartial(false);
    const changes: Change[] = [];
    const rows: GridPastePreviewRow[] = [];
    for (const { address, value } of paste.cells) {
      const row = findRow(address.id);
      const input = value.trim();
      if (!input) continue;
      const priority = REQUIREMENT_PRIORITY_OPTIONS.find(
        ({ value, label }) =>
          input.toLowerCase() === value.toLowerCase() ||
          input.toLowerCase() === label.toLowerCase(),
      );
      const editable = address.column === "priority" && row;
      if (editable && priority?.value === row.priority) continue;
      rows.push({
        key: `${address.id}:${address.column}`,
        label: `${row?.requirement_code ?? address.id}${address.column === "priority" ? " · 優先度" : ""}`,
        before: editable ? getRequirementPriorityLabel(row.priority) : "",
        after: editable && priority ? priority.label : input,
        error: !editable
          ? "貼り付けで更新できない列です。"
          : !priority
            ? "優先度の候補にない値です。"
            : undefined,
      });
      if (editable && priority) changes.push({ row, value: priority.value });
    }
    if (!rows.length) {
      setStatus("貼り付けで変わる優先度はありません。");
      return;
    }
    restore.current = paste.restoreFocus;
    setDraft({
      rows,
      changes,
      single: paste.cells.length === 1 && changes.length === 1,
    });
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
          await save(change.row, { priority: change.value });
          saved.push(change.row.requirement_code);
        } catch (error) {
          const failureState = mutationFailure(error);
          const label =
            failureState === "unknown"
              ? "結果不明"
              : failureState === "conflict"
                ? "版の競合"
                : "失敗";
          failure = `${change.row.requirement_code} ${label}`;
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
            ? `未処理（${remaining.map(({ row }) => row.requirement_code).join("、")}）`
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
      const latest = await readRequirement(projectId, unknown.row.id);
      if (latest.id !== unknown.row.id || latest.version < unknown.row.version)
        throw new Error();
      await refresh(latest);
      setStatus(
        `${latest.requirement_code} の版 ${latest.version} を取得。現在の優先度は ${getRequirementPriorityLabel(latest.priority)} です。`,
      );
      setUnknown(undefined);
    } catch {
      setStatus(
        `${unknown.row.requirement_code} の保存結果を確認できませんでした。`,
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
              changes: [{ ...draft.changes[0], value }],
            }
          : draft,
      ),
    allowPartial,
    setAllowPartial,
  };
}

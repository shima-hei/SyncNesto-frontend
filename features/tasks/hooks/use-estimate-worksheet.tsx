"use client";
import {
  useState,
  useRef,
  useEffect,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { EstimateWorksheetRow, TaskRead } from "@/lib/api/generated/model";
import { toSpreadsheetTsv } from "@/lib/tables/tabular-text";
import { getAdjacentGridCell } from "@/lib/tables/grid-geometry";
import { useGridPointerRange } from "@/components/shared/grids/use-grid-pointer-range";
import { guardCellComposition } from "@/lib/tables/cell-composition";
import type { Measure } from "../lib/effort-workspace";
import { ApiError } from "@/lib/api/error";
import {
  getEstimateWorksheetProjectsProjectIdEstimateWorksheetGet,
  getGetTaskEstimateTasksTaskIdEstimateGetQueryKey,
  updateEstimateWorksheetProjectsProjectIdEstimateWorksheetPatch,
} from "@/lib/api/generated/task-estimates/task-estimates";
import {
  bounds,
  fromTsv,
  toTsv,
  type CellAddress,
} from "../lib/estimate-worksheet-range";
import { invalidateTaskProjectSurfaces } from "../lib/task-cache";
import {
  mutationFailure,
  type MutationState,
} from "@/components/shared/forms/mutation-feedback";
import { useWorksheetSaveAttempt } from "./use-worksheet-save-attempt";

import {
  draftError,
  fieldError,
  sheetFields,
  sheetLabels,
  startingValues,
  worksheetChange,
  worksheetSaveResult,
  type SheetDraft,
  type SheetDrafts,
  type SheetField,
  type SheetMethod,
} from "../lib/estimate-worksheet";

type GridField = SheetField | Measure;
type GridCell = { id: number; field: GridField };

type WorksheetChange = { cell: CellAddress; value: string };
type WorksheetPreviewRow = WorksheetChange & {
  previous: string;
  title: string;
  version: number;
};

export function useEstimateWorksheet(
  grid: React.RefObject<HTMLTableElement | null>,
  projectId: number,
  requestedMethod: SheetMethod,
  tasks: TaskRead[],
  rows: EstimateWorksheetRow[],
  writable: boolean,
  detailId: number | null,
  measures: readonly Measure[],
) {
  const client = useQueryClient();
  const [localDrafts, setDrafts] = useState<SheetDrafts>({});
  const { attempt, remember, actorId } = useWorksheetSaveAttempt(projectId);
  const drafts = attempt ?? localDrafts;
  const [selection, select] = useState<{
    anchor: GridCell;
    end: GridCell;
  } | null>(null);
  const [editor, setEditor] = useState<{
    cell: CellAddress;
    initial: string;
  } | null>(null);
  const [pending, setPending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<MutationState>();
  const blocked = failure === "conflict" || failure === "readonly";
  const canEdit = writable && !attempt && !blocked;
  const [pastePreview, setPastePreview] = useState<{
    scope: string;
    changes: WorksheetPreviewRow[];
  }>();
  const lock = useRef(false);
  const [feedback, setFeedback] = useState("");
  const method = Object.values(drafts)[0]?.values.method ?? requestedMethod;
  const internalFocus = useRef(false);
  const fields: readonly SheetField[] = sheetFields[method];
  const gridFields: readonly GridField[] = [
    ...fields,
    ...measures.filter((field) => method !== "simple" || field !== "estimated"),
  ];
  const ids = tasks.map((t) => t.id);
  const pasteScope = JSON.stringify([
    projectId,
    method,
    ids,
    detailId,
    measures,
  ]);
  const [selectionScope, setSelectionScope] = useState(pasteScope);
  if (selectionScope !== pasteScope) {
    setSelectionScope(pasteScope);
    select(null);
    setEditor(null);
  }
  const byId = new Map(rows.map((r) => [r.task_id, r]));
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const entries = Object.values(drafts);
  const count = entries.length;
  const range =
    selection && bounds(ids, gridFields, selection.anchor, selection.end);
  const rangeSize = range
    ? (range.bottom - range.top + 1) * (range.right - range.left + 1)
    : 0;
  useEffect(() => {
    if (!count) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [count]);
  function draftFor(id: number): SheetDraft | undefined {
    if (drafts[id]) return drafts[id];
    const base = byId.get(id),
      task = taskById.get(id);
    if (
      !base ||
      !task ||
      task.estimated_basis !== "own" ||
      (base.current.method && base.current.method !== method)
    )
      return;
    return { base, values: startingValues(base, method), title: task.title };
  }
  function update(changes: WorksheetChange[]) {
    if (!canEdit || lock.current) return;
    if (
      changes.some(({ cell }) => cell.id === detailId) &&
      document.querySelector(
        'aside [data-effort-dirty="true"], aside [data-effort-pending="true"]',
      )
    ) {
      toast.error("先に詳細の編集を保存または取り消してください。");
      return;
    }
    const next = { ...drafts };
    for (const {
      cell: { id, field },
      value,
    } of changes) {
      const draft = next[id] ?? draftFor(id);
      if (!draft || draft.values.method !== method)
        throw new Error(
          "選択範囲に別の方式または入力対象外のタスクがあります。",
        );
      const values = { ...draft.values, [field]: value };
      const original = startingValues(draft.base, method);
      if (
        (!draft.base.current.method || draft.base.current.method === method) &&
        fields.every((f) => values[f] === original[f])
      )
        delete next[id];
      else next[id] = { ...draft, values };
    }
    if (Object.keys(next).length > 100)
      throw new Error(
        "一度に保存できるのは100件までです。先に変更を保存してください。",
      );
    setDrafts(next);
    setFeedback("");
    setFailure(undefined);
  }
  function selectCell(cell: GridCell, extend = false) {
    select((old) => ({
      anchor:
        extend &&
        old &&
        ids.includes(old.anchor.id) &&
        gridFields.includes(old.anchor.field)
          ? old.anchor
          : cell,
      end: cell,
    }));
  }
  function cellElement({ id, field }: GridCell) {
    return grid.current?.querySelector<HTMLElement>(
      `[data-sheet-id="${id}"][data-field="${field}"]`,
    );
  }
  function focus(cell: GridCell) {
    const target = cellElement(cell);
    if (!target || target.matches(":disabled")) return false;
    internalFocus.current = true;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
    internalFocus.current = false;
    return true;
  }
  const { interceptDragClick, ...pointer } = useGridPointerRange<
    number,
    GridField
  >({
    disabled: pending || checking,
    allowReadOnlyInputs: true,
    getAddress(element) {
      const node = element?.closest<HTMLElement>("[data-sheet-id][data-field]");
      if (!node || !grid.current?.contains(node) || node.matches(":disabled"))
        return;
      const id = Number(node.dataset.sheetId);
      const column = gridFields.find((key) => key === node.dataset.field);
      if (column && ids.includes(id)) return { id, column };
    },
    focusCell({ id, column }) {
      setEditor(null);
      focus({ id, field: column });
    },
    onRange(anchor, end) {
      select({
        anchor: { id: anchor.id, field: anchor.column },
        end: { id: end.id, field: end.column },
      });
    },
  });
  function read(cell: CellAddress) {
    return draftFor(cell.id)?.values[cell.field] ?? "";
  }
  function isInputField(field: GridField): field is SheetField {
    return fields.some((candidate) => candidate === field);
  }
  function readGridCell(cell: GridCell) {
    const shown = cellElement(cell)?.dataset.sheetValue;
    if (shown !== undefined) return shown;
    return isInputField(cell.field)
      ? read({ id: cell.id, field: cell.field })
      : "";
  }
  function inSelection(cell: GridCell) {
    const row = ids.indexOf(cell.id);
    const column = gridFields.indexOf(cell.field);
    return (
      !!range &&
      row >= range.top &&
      row <= range.bottom &&
      column >= range.left &&
      column <= range.right
    );
  }
  function begin(cell: CellAddress, initial = read(cell)) {
    selectCell(cell);
    if (canEdit && !lock.current) setEditor({ cell, initial });
  }
  const [conversion, setConversion] = useState<SheetDraft | null>(null);
  function convert(task: TaskRead) {
    const base = byId.get(task.id);
    if (
      task.estimated_basis !== "own" ||
      !base?.current.method ||
      !canEdit ||
      lock.current
    )
      return;
    if (count >= 100) {
      toast.error("先に100件の変更を保存してください。");
      return;
    }
    setConversion({
      base,
      title: task.title,
      values: startingValues(base, method),
    });
  }
  function confirmConversion() {
    if (!conversion || !canEdit || lock.current) return;
    if (
      conversion.base.task_id === detailId &&
      document.querySelector(
        'aside [data-effort-dirty="true"], aside [data-effort-pending="true"]',
      )
    ) {
      setConversion(null);
      toast.error("先に詳細の編集を保存または取り消してください。");
      return;
    }
    setDrafts({ ...drafts, [conversion.base.task_id]: conversion });
    setConversion(null);
    setFeedback("");
  }
  function preparePaste(text: string, cell: CellAddress, fill = false) {
    const parsed = fromTsv(text);
    const selected =
      range &&
      selection &&
      ids.indexOf(cell.id) >= range.top &&
      ids.indexOf(cell.id) <= range.bottom &&
      gridFields.indexOf(cell.field) >= range.left &&
      gridFields.indexOf(cell.field) <= range.right
        ? range
        : bounds(ids, gridFields, cell, cell);
    if (!selected) return;
    const scalar = parsed.length === 1 && parsed[0].length === 1;
    const height =
      scalar || fill ? selected.bottom - selected.top + 1 : parsed.length;
    const width =
      scalar || fill ? selected.right - selected.left + 1 : parsed[0].length;
    if (
      selected.top + height > ids.length ||
      selected.left + width > gridFields.length
    )
      throw new Error("貼り付け範囲が表示中の入力セルを超えています。");
    if (
      !scalar &&
      rangeSize > 1 &&
      (height !== selected.bottom - selected.top + 1 ||
        width !== selected.right - selected.left + 1)
    )
      throw new Error("コピー元と選択範囲の行数・列数を合わせてください。");
    const changes: WorksheetPreviewRow[] = [];
    for (let r = 0; r < height; r++)
      for (let c = 0; c < width; c++) {
        const field = gridFields[selected.left + c];
        if (!isInputField(field))
          throw new Error("選択範囲に貼り付けできない工数が含まれています。");
        const pasted = (scalar ? parsed[0][0] : parsed[fill ? 0 : r][c]).trim();
        const id = ids[selected.top + r];
        const target = draftFor(id);
        if (!target)
          throw new Error("選択範囲に入力できない行が含まれています。");
        const previous = target.values[field];
        // A blank spreadsheet value leaves the draft untouched. Delete explicitly at the cell.
        if (pasted === "" || pasted === previous) continue;
        const error = fieldError(field, pasted);
        if (error) throw new Error(error);
        changes.push({
          cell: { id, field },
          value: pasted,
          previous,
          title: target.title,
          version: target.base.version,
        });
      }
    if (!changes.length) {
      setFeedback("貼り付けで変わる入力値はありません。");
      return;
    }
    setEditor(null);
    setPastePreview({ scope: pasteScope, changes });
  }
  function confirmPaste() {
    if (!pastePreview) return;
    try {
      const { changes } = pastePreview;
      if (
        pastePreview.scope !== pasteScope ||
        !canEdit ||
        changes.some(
          ({ cell, previous, version }) =>
            byId.get(cell.id)?.version !== version ||
            draftFor(cell.id)?.values[cell.field] !== previous,
        )
      )
        throw new Error(
          "表または保存済みの版が変更されました。貼り付けをやり直してください。",
        );
      update(changes);
      select({
        anchor: changes[0].cell,
        end: changes[changes.length - 1].cell,
      });
    } catch (error) {
      setFeedback((error as Error).message);
    } finally {
      setPastePreview(undefined);
    }
  }
  function copy(e: ClipboardEvent<HTMLElement>, cell: GridCell) {
    if (
      editor &&
      e.currentTarget instanceof HTMLInputElement &&
      e.currentTarget.selectionStart !== e.currentTarget.selectionEnd &&
      rangeSize <= 1
    )
      return;
    const rect = range ?? bounds(ids, gridFields, cell, cell);
    if (!rect) return;
    const matrix = ids.slice(rect.top, rect.bottom + 1).map((id) =>
      gridFields.slice(rect.left, rect.right + 1).map((field) => {
        const value = readGridCell({ id, field });
        const numeric = value.endsWith(" h")
          ? value.slice(0, -2).replaceAll(",", "")
          : value;
        return field !== "referenceWork" &&
          numeric.trim() !== "" &&
          Number.isFinite(Number(numeric))
          ? Number(numeric)
          : value;
      }),
    );
    e.clipboardData.setData("text/plain", toSpreadsheetTsv(matrix));
    e.preventDefault();
  }
  const canFill =
    canEdit &&
    !!range &&
    range.top !== range.bottom &&
    gridFields.slice(range.left, range.right + 1).every(isInputField);
  function fillDown() {
    if (!range || !selection || !canFill || !isInputField(selection.end.field))
      return;
    const first = gridFields
      .slice(range.left, range.right + 1)
      .map((field) => readGridCell({ id: ids[range.top], field }));
    try {
      preparePaste(
        toTsv([first]),
        { id: selection.end.id, field: selection.end.field },
        true,
      );
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  function moveCell(e: KeyboardEvent<HTMLElement>, cell: GridCell) {
    const next = getAdjacentGridCell(
      ids,
      gridFields,
      { id: cell.id, column: cell.field },
      e.key,
    );
    if (next && focus({ id: next.id, field: next.column })) {
      e.preventDefault();
      selectCell({ id: next.id, field: next.column }, e.shiftKey);
    }
  }
  function result(id: number, field: GridField, value: string) {
    const cell = { id, field };
    return {
      tabIndex: 0,
      "data-sheet-id": id,
      "data-field": field,
      "data-sheet-value": value,
      "data-range": inSelection(cell) || undefined,
      onFocus: (event: React.FocusEvent<HTMLTableCellElement>) => {
        if (event.target === event.currentTarget && !internalFocus.current)
          selectCell(cell);
      },
      onMouseDown: (event: React.MouseEvent<HTMLTableCellElement>) => {
        if (
          event.target instanceof Element &&
          event.target.closest("button,a,input,select")
        )
          return;
        if (event.shiftKey) {
          event.preventDefault();
          focus(cell);
          selectCell(cell, true);
        }
      },
      onCopy: (event: ClipboardEvent<HTMLTableCellElement>) => {
        if (event.target === event.currentTarget) copy(event, cell);
      },
      onPaste: (event: ClipboardEvent<HTMLTableCellElement>) => {
        if (
          event.target !== event.currentTarget ||
          !event.clipboardData.types.includes("text/plain")
        )
          return;
        event.preventDefault();
        setFeedback(
          "この工数には貼り付けできません。見積の入力セルを選択してください。",
        );
      },
      onKeyDown: (event: KeyboardEvent<HTMLTableCellElement>) => {
        if (
          event.target !== event.currentTarget ||
          event.nativeEvent.isComposing
        )
          return;
        if (event.key === "Escape") {
          selectCell(cell);
          return;
        }
        if (event.key === "Enter" || event.key === "F2") {
          const button = event.currentTarget.querySelector<HTMLButtonElement>(
            "button[data-cell]:not(:disabled)",
          );
          if (button) {
            event.preventDefault();
            button.click();
          }
          return;
        }
        if (!event.altKey && !event.ctrlKey && !event.metaKey)
          moveCell(event, cell);
      },
    };
  }
  function key(
    e: KeyboardEvent<HTMLInputElement>,
    cell: CellAddress,
    editing: boolean,
  ) {
    if (guardCellComposition(e)) return;
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === "d" &&
      rangeSize > 1
    ) {
      e.preventDefault();
      fillDown();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (editing && editor) update([{ cell, value: editor.initial }]);
      setEditor(null);
      selectCell(cell);
      return;
    }
    if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault();
      if (editing) setEditor(null);
      else {
        begin(cell);
        e.currentTarget.select();
      }
      return;
    }
    if (e.key === "Tab") {
      const editable = ids
        .filter((id) => draftFor(id))
        .flatMap((id) => fields.map((field) => ({ id, field })));
      const i = editable.findIndex(
          (c) => c.id === cell.id && c.field === cell.field,
        ),
        next = editable[i + (e.shiftKey ? -1 : 1)];
      setEditor(null);
      if (next) {
        e.preventDefault();
        focus(next);
        begin(next);
        grid.current?.querySelector<HTMLInputElement>("input:focus")?.select();
      }
      return;
    }
    if (!editing && e.key.startsWith("Arrow")) {
      moveCell(e, cell);
      return;
    }
    if (
      !editing &&
      (e.key.length === 1 || e.key === "Delete" || e.key === "Backspace") &&
      canEdit &&
      draftFor(cell.id)
    ) {
      e.preventDefault();
      begin(cell);
      try {
        update([{ cell, value: e.key.length === 1 ? e.key : "" }]);
      } catch (err) {
        toast.error((err as Error).message);
      }
    }
  }
  function input(task: TaskRead, field: SheetField) {
    const cell = { id: task.id, field },
      draft = draftFor(task.id);
    const editing = editor?.cell.id === task.id && editor.cell.field === field;
    return (
      <input
        data-sheet-id={task.id}
        data-field={field}
        data-range={inSelection(cell) || undefined}
        aria-label={task.title + "の" + sheetLabels[field]}
        inputMode={field === "referenceWork" ? "text" : "decimal"}
        value={draft?.values[field] ?? ""}
        placeholder="未入力"
        autoComplete="off"
        readOnly={!editing || pending || !canEdit}
        disabled={!draft || pending}
        onFocus={() => {
          if (!internalFocus.current) selectCell(cell);
        }}
        onMouseDown={(e) => {
          if (e.shiftKey) {
            e.preventDefault();
            focus(cell);
            selectCell(cell, true);
            setEditor(null);
          }
        }}
        onClick={(e) => {
          if (!e.shiftKey && canEdit && !editing) {
            begin(cell);
            e.currentTarget.select();
          }
        }}
        onBlur={() => setEditor(null)}
        onKeyDown={(e) => key(e, cell, !!editing)}
        onChange={(e) => {
          try {
            update([{ cell, value: e.target.value }]);
          } catch (err) {
            toast.error((err as Error).message);
          }
        }}
        onCopy={(e) => copy(e, cell)}
        onPaste={(e) => {
          if (
            !canEdit ||
            pending ||
            editing ||
            !e.clipboardData.types.includes("text/plain")
          )
            return;
          e.preventDefault();
          try {
            preparePaste(e.clipboardData.getData("text/plain"), cell);
          } catch (err) {
            toast.error((err as Error).message);
          }
        }}
      />
    );
  }
  async function discard(onConfirm: () => void) {
    if (
      lock.current ||
      attempt ||
      (count &&
        !window.confirm(
          "一覧の未保存の見積を破棄して、保存済みの値を読み直しますか？",
        ))
    )
      return;
    onConfirm();
    setEditor(null);
    setDrafts({});
    setFeedback("");
    setFailure(undefined);
    await invalidateTaskProjectSurfaces(client, projectId);
  }
  async function refreshSavedRows(saved: SheetDraft[]) {
    await Promise.all([
      invalidateTaskProjectSurfaces(client, projectId),
      ...saved.map(({ base }) =>
        client.invalidateQueries({
          queryKey: getGetTaskEstimateTasksTaskIdEstimateGetQueryKey(
            base.task_id,
          ),
        }),
      ),
    ]);
    setFeedback(`${saved.length}件の見積を保存しました。`);
  }

  function showConflict() {
    setFailure("conflict");
    setFeedback(
      "他の更新と競合しました。入力をコピーしてから「変更を破棄」で最新版を読み直してください。",
    );
  }

  async function checkSave() {
    if (!attempt || lock.current) return;
    lock.current = true;
    setChecking(true);
    const submitted = Object.values(attempt);
    try {
      const latest =
        await getEstimateWorksheetProjectsProjectIdEstimateWorksheetGet(
          projectId,
          { task_ids: submitted.map(({ base }) => base.task_id) },
          { cache: "no-store" },
        );
      const result = worksheetSaveResult(submitted, latest, actorId);
      setDrafts(result === "saved" ? {} : attempt);
      remember(null);
      if (result === "saved") {
        setFailure(undefined);
        await refreshSavedRows(submitted);
      } else if (result === "unchanged") {
        setFailure(undefined);
        setFeedback("見積はまだ反映されていません。入力を保持しています。");
      } else {
        showConflict();
      }
    } catch {
      setFeedback(
        "保存結果を読み取れませんでした。接続を確認して、もう一度照合してください。",
      );
    } finally {
      lock.current = false;
      setChecking(false);
    }
  }

  async function save() {
    if (!canEdit || !count || lock.current) return;
    for (const d of entries) {
      const reason = draftError(d.values);
      if (reason) {
        setFeedback(d.title + "：" + reason);
        return;
      }
    }
    lock.current = true;
    setPending(true);
    setEditor(null);
    setPastePreview(undefined);
    setConversion(null);
    setFeedback("");
    setFailure(undefined);
    remember(drafts);
    try {
      await updateEstimateWorksheetProjectsProjectIdEstimateWorksheetPatch(
        projectId,
        { rows: entries.map(worksheetChange) },
      );
      remember(null);
      setDrafts({});
      await refreshSavedRows(entries);
    } catch (e) {
      const state = mutationFailure(e);
      if (state !== "unknown") remember(null);
      if (state === "conflict") {
        showConflict();
      } else if (e instanceof ApiError && e.status === 403) {
        setFailure("readonly");
        setFeedback("保存する権限がありません。入力は表に残っています。");
      } else if (state === "error") {
        setFailure("error");
        setFeedback("見積を保存できませんでした。入力を見直してください。");
      } else {
        setFeedback("保存結果を確認してください。入力を保持しています。");
      }
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return {
    method,
    pointer: { ...pointer, onClickCapture: interceptDragClick },
    input,
    result,
    convert,
    conversion,
    pastePreview,
    cancelPaste: () => setPastePreview(undefined),
    clearSelection: () => {
      select(null);
      setPastePreview(undefined);
    },
    confirmPaste,
    cancelConversion: () => setConversion(null),
    confirmConversion,
    drafts,
    byId,
    fields,
    save,
    checkSave,
    discard,
    count,
    pending: pending || checking,
    checking,
    needsCheck: !pending && !!attempt,
    canSave: canEdit && !pending && !!count,
    canDiscard: !attempt && !pending,
    status:
      pending || checking
        ? "pending"
        : attempt
          ? "unknown"
          : (failure ?? (count ? "dirty" : "success")),
    feedback,
    fillDown,
    canFill,
  };
}

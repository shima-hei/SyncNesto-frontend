"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { GridPastePreview } from "@/components/shared/grids/grid-paste-preview";
import { GridToolbar } from "@/components/shared/grids/grid-toolbar";
import { GridColumnContextMenu } from "@/components/shared/grids/grid-column-context-menu";
import {
  GridContextMenu,
  GridContextMenuItem,
} from "@/components/shared/grids/grid-context-menu";
import { GridCopyItem } from "@/components/shared/grids/grid-cell-context-menu";
import {
  designMenuAction,
  designMenuTarget,
  type DesignRect,
} from "../../lib/design-menu";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import { OrderedGridColumnSettings } from "@/components/shared/grids/ordered-grid-column-settings";
import { useGridColumnDrag } from "@/components/shared/grids/use-grid-column-drag";
import { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";
import { useProjectViewKey } from "@/hooks/use-project-view-preference";
import { usePathname, useSearchParams } from "next/navigation";
import {
  snapshotColumnKey,
  snapshotColumnSlots,
  type SnapshotTable,
} from "../../lib/snapshot-columns";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";
import { guardCellComposition } from "@/lib/tables/cell-composition";
import { frozenColumnCount, projectSelection } from "../../lib/grid-view";
import {
  BoldIcon,
  HelpCircleIcon,
  MessageSquareIcon,
  MoreHorizontalIcon,
  PlusIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import type { CellStyle, DesignLayout } from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";
import { gridTextHeight, maxItemHeight } from "../../lib/row-height";
import { GridCellText, GridCellTextDialog } from "./grid-cell-text";
import { getCellColors, getContrastingHexColor } from "../../lib/cell-colors";
import {
  readClipboard,
  toHtml,
  toTsv,
  type ClipboardCell,
} from "../../lib/clipboard";

export type GridColumn = {
  key: string;
  label: string;
  options?: string[];
  readOnly?: boolean;
};
export type GridRow = {
  id: string;
  values: Record<string, string>;
  sectionStart?: boolean;
  spacer?: boolean;
  groupId?: string;
  groupLabel?: string;
  groupStart?: boolean;
};
export type CellEdit = {
  row: number;
  key: string;
  value: string;
  style?: CellStyle;
};
type DraftPasteCell = {
  edit: CellEdit;
  rowId: string | undefined;
  before: string;
  beforeStyle: CellStyle | undefined;
  label: string;
  error?: string;
};
type Point = { row: number; col: number };
function defaultColumnWidth(sheet: string, key: string) {
  if (sheet === "items" && key === "code") return 100;
  return sheet === "matrix"
    ? key === "factor"
      ? 140
      : key === "level"
        ? 180
        : 120
    : 180;
}
type ViewScope = { projectId: number; designId: number; tableId?: string };
type Props = {
  snapshot?: SnapshotTable;
  viewScope?: ViewScope;
  viewOnly?: boolean;
  columnAddLabel?: string;
  focusRowId?: string;
  focusColumnKey?: string;
  renderCell?: (row: GridRow, column: GridColumn) => ReactNode;
  toolbarStart?: ReactNode;
  structureMenuItems?: ReactNode;
  structureRowAddLabel?: string;
  cellCommentCount?: (row: GridRow, column: GridColumn) => number;
  onCellComment?: (row: GridRow, column: GridColumn) => void;
  toggleOnClick?: boolean;
  toggleStartRow?: number;
  appendRow?: boolean;
  onSelection?: (rowId: string, columnKey: string) => void;
  onToggle?: (row: number, key: string) => void;
  canDeleteColumn?: (key: string) => boolean;
  sheet: string;
  columns: GridColumn[];
  rows: GridRow[];
  layout: DesignLayout;
  readOnly: boolean;
  onEdit: (edits: CellEdit[], requiredRows: number) => void;
  onLayout: (layout: DesignLayout) => void;
  onAdd: () => void;
  onDelete: (ids: string[]) => void;
  onInsert?: (beforeId: string, spacer: boolean) => void;
  onAddColumn?: () => void;
  onDeleteColumn?: (key: string) => void;
  onUndo: () => void;
  onRedo: () => void;
};

export function DesignGrid(props: Props) {
  if (props.snapshot)
    return (
      <SnapshotGrid
        {...props}
        snapshot={props.snapshot}
        readOnly
        viewOnly
        viewScope={undefined}
      />
    );
  if (props.viewOnly)
    return <PersonalGrid {...props} readOnly viewScope={undefined} />;
  if (!props.viewScope) return <GridBody {...props} />;
  return <PersonalGrid {...props} />;
}

function SnapshotGrid(props: Props & { snapshot: SnapshotTable }) {
  const { projectId, source, table } = props.snapshot;
  const path = usePathname();
  const discussion = useSearchParams().get("view") === "discussion";
  // 共有URLでは選択中の社内組織を使わない。本人と公開版・認可世代で分離する。
  const { key } = useProjectViewKey(projectId ?? "system", "snapshot");
  const identity =
    key && path && source
      ? JSON.stringify([key, path, discussion, source, props.sheet, table])
      : "";
  const [ready, setReady] = useState<{ identity: string; digest: string }>();
  useEffect(() => {
    if (!identity) return;
    let active = true;
    snapshotColumnKey(identity)
      .then((digest) => {
        if (active && window.sessionStorage) setReady({ identity, digest });
      })
      .catch(() => {
        /* 利用不可の場合は一時表示のままにする */
      });
    return () => {
      active = false;
    };
  }, [identity]);
  const snapshotKey = ready?.identity === identity ? ready.digest : undefined;
  return <PersonalGrid key={identity} {...props} snapshotKey={snapshotKey} />;
}

function PersonalGrid(props: Props & { snapshotKey?: string }) {
  const scope = props.viewScope;
  const { columns, sheet, layout, focusColumnKey } = props;
  const matrix = sheet === "matrix";
  const slots = props.snapshot
    ? snapshotColumnSlots(columns.map((c) => c.key))
    : undefined;
  const columnId = (key: string) => (slots ? slots.slot(key) : key);
  const definitions = Object.fromEntries(
    columns.map(({ key, label }, i) => [
      columnId(key),
      {
        label,
        width:
          layout.widths?.[`${sheet}:${key}`] ?? defaultColumnWidth(sheet, key),
        required: i === 0 || (matrix && i === 1) || key === focusColumnKey,
      },
    ]),
  );
  const ordered = useOrderedGridColumns<string>(
    props.snapshotKey
      ? { snapshot: props.snapshotKey }
      : (scope?.projectId ?? "transient"),
    scope
      ? `test-design:${scope.designId}:${sheet}:${scope.tableId ?? ""}:columns`
      : `snapshot:${sheet}:columns`,
    definitions,
    columnId(columns[0].key),
    columns[1] ? columnId(columns[1].key) : null,
    { titleFixedByDefault: matrix, keepTitleSecond: matrix },
  );
  const view = slots ? slots.restore(ordered) : ordered;
  const byKey = new Map(columns.map((column) => [column.key, column]));
  return (
    <GridColumnContextMenu {...view}>
      <GridBody
        {...props}
        columns={view.visible.map((id) => byKey.get(id)!)}
        view={view}
      />
    </GridColumnContextMenu>
  );
}

function GridBody({
  snapshotKey,
  viewOnly = false,
  sheet,
  columns: currentColumns,
  view,
  rows: dataRows,
  layout,
  readOnly,
  onEdit,
  onLayout,
  onAdd,
  onDelete,
  onInsert,
  onAddColumn,
  onDeleteColumn,
  onUndo,
  onRedo,
  appendRow = false,
  onSelection,
  onToggle,
  canDeleteColumn = (key) => key.startsWith("custom_"),
  renderCell,
  toolbarStart,
  structureMenuItems,
  structureRowAddLabel = "水準の行を追加",
  cellCommentCount,
  onCellComment,
  toggleOnClick = false,
  toggleStartRow = 4,
  focusRowId,
  focusColumnKey,
  columnAddLabel = "列を追加",
}: Props & {
  snapshotKey?: string;
  view?: ReturnType<typeof useOrderedGridColumns<string>>;
}) {
  const drag = useGridColumnDrag<string>((id, target) =>
    view?.moveColumn(id, target),
  );
  const [editing, setEditing] = useState<{
    point: Point;
    value: string;
    select?: boolean;
  } | null>(null);
  const [previous, setPrevious] = useState(currentColumns);
  // 別タブでの表示変更が IME 入力や編集の確定先を変えないよう、編集中は列を維持。
  const columns = editing ? previous : currentColumns;
  const [pasted, setPasted] = useState<DraftPasteCell[]>();
  const [clearBlanks, setClearBlanks] = useState(false);
  const dataLength = dataRows.length;
  const rows = useMemo(
    () =>
      appendRow && !readOnly && dataRows.length < 10000
        ? [...dataRows, { id: "new-item", values: {} }]
        : dataRows,
    [dataRows, appendRow, readOnly],
  );
  const container = useRef<HTMLDivElement>(null);
  const [reading, setReading] = useState<{ rowId: string; key: string }>();
  const readingRow = reading && rows.find((row) => row.id === reading.rowId);
  const readingColumn =
    reading && columns.find((column) => column.key === reading.key);
  const dragging = useRef(false);
  const [initialPoint] = useState(() => ({
    row: Math.max(
      0,
      dataRows.findIndex((r) => r.id === focusRowId),
    ),
    col: focusColumnKey
      ? Math.max(
          0,
          columns.findIndex((column) => column.key === focusColumnKey),
        )
      : focusRowId || appendRow
        ? 2
        : 0,
  }));
  const [selectionKind, setSelectionKind] = useState<"cell" | "row" | "column">(
    "cell",
  );
  const [hasSelection, setHasSelection] = useState(!!focusRowId);
  const [anchorState, setAnchor] = useState<Point>(initialPoint);
  const [activeState, setActive] = useState<Point>(initialPoint);
  const clampPoint = (point: Point): Point => ({
    row: Math.max(0, Math.min(rows.length - 1, point.row)),
    col: Math.max(0, Math.min(columns.length - 1, point.col)),
  });
  const anchor = clampPoint(anchorState);
  const active = clampPoint(activeState);
  const focusedOnMount = useRef(false);
  if (!editing && currentColumns !== previous) {
    setPrevious(currentColumns);
    if (
      view &&
      (previous.length !== columns.length ||
        previous.some((column, i) => column.key !== columns[i].key))
    ) {
      const point = projectSelection(
        previous.map((c) => c.key),
        columns.map((c) => c.key),
        activeState,
      );
      setAnchor(point);
      setActive(point);
      setSelectionKind("cell");
      setHasSelection(false);
    }
  }
  const editingRef = useRef(editing);
  const input = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const blurPending = useRef(false);
  useLayoutEffect(() => {
    const node = input.current;
    if (!node || composing.current) return;
    const value = editing?.value ?? "";
    if (node.value !== value) {
      node.value = value;
      node.setSelectionRange(value.length, value.length);
      // 既存値で編集を開始したときだけ、末尾の入力位置を表示する。
      if (value && !editing?.select) node.scrollTop = node.scrollHeight;
    }
    if (editing && !editing.select && !editingRef.current) {
      // 表内の選択が見えていても、ページ下端で編集欄が途切れることがある。
      const bounds = node.getBoundingClientRect();
      if (bounds.bottom > window.innerHeight || bounds.top < 0)
        node.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [editing, active.row, active.col]);
  useEffect(() => {
    editingRef.current = editing;
  }, [editing]);
  const [scrollTop, setScrollTop] = useState(0);
  const [horizontal, setHorizontal] = useState({ left: 0, width: 1600 });
  const corner = useRef<HTMLDivElement>(null);
  const [{ gutter, header }, setGridBounds] = useState({
    gutter: 48,
    header: 36,
  });
  const textScale = Math.max(1, header / 36);
  const matrixFocus =
    sheet === "matrix" && focusColumnKey && view
      ? {
          index: columns.findIndex((column) => column.key === focusColumnKey),
          width: view.widths[focusColumnKey],
        }
      : undefined;
  const requested = view
    ? view.titleFixed && columns[1]?.key === view.columns[1]?.id
      ? 2
      : 1
    : sheet === "matrix" && horizontal.width >= 600
      ? 2
      : 1;
  const frozenColumns = view
    ? frozenColumnCount(
        horizontal.width,
        columns.slice(0, requested).map((c) => view.widths[c.key]),
        requested,
        matrixFocus,
        gutter,
      )
    : requested;
  useEffect(() => {
    const node = container.current;
    const cell = corner.current;
    if (!node || !cell) return;
    // 行番号と見出しは rem 単位。文字倍率が変わったら固定位置と編集欄も合わせる。
    const observer = new ResizeObserver(() => {
      const { width, height } = cell.getBoundingClientRect();
      if (width && height)
        setGridBounds((current) =>
          current.gutter === width && current.header === height
            ? current
            : { gutter: width, header: height },
        );
      setHorizontal({ left: node.scrollLeft, width: node.clientWidth });
    });
    observer.observe(node);
    observer.observe(cell);
    return () => observer.disconnect();
  }, []);
  const [dragSize, setDragSize] = useState<{
    key: string;
    value: number;
    row: boolean;
  } | null>(null);
  const minRow = Math.min(anchor.row, active.row),
    maxRow = Math.min(rows.length - 1, Math.max(anchor.row, active.row));
  const minCol = Math.min(anchor.col, active.col),
    maxCol = Math.min(columns.length - 1, Math.max(anchor.col, active.col));
  const styleKey = (r: string, key: string) => `${sheet}:${r}:${key}`;
  const personalWidths = view?.widths;
  const autoHeights = useMemo(
    () =>
      new Map(
        rows.map((row) => [
          row.id,
          Math.max(
            Math.ceil(36 * textScale),
            // Pattern cells only contain a single marker. Only the two labels can wrap.
            ...(sheet === "matrix"
              ? [
                  ["factor", row.values.factor ?? ""],
                  ["level", row.values.level ?? ""],
                ]
              : Object.entries(row.values)
            ).map(([key, value]) =>
              gridTextHeight(
                sheet,
                value,
                personalWidths?.[key] ??
                  layout.widths?.[`${sheet}:${key}`] ??
                  defaultColumnWidth(sheet, key),
                textScale,
              ),
            ),
          ),
        ]),
      ),
    [rows, layout.widths, sheet, personalWidths, textScale],
  );
  const height = (row: GridRow) =>
    Math.max(
      autoHeights.get(row.id) ?? 36,
      editing && rows[editing.point.row]?.id === row.id
        ? gridTextHeight(
            sheet,
            editing.value,
            personalWidths?.[columns[editing.point.col].key] ??
              layout.widths?.[`${sheet}:${columns[editing.point.col].key}`] ??
              defaultColumnWidth(sheet, columns[editing.point.col].key),
            textScale,
          )
        : 36,
      dragSize?.row && dragSize.key === row.id
        ? dragSize.value
        : (layout.heights?.[`${sheet}:${row.id}`] ?? 36),
    );
  const offsets = (() => {
    const result = [0];
    rows.forEach((row) => result.push(result.at(-1)! + height(row)));
    return result;
  })();
  useEffect(() => {
    const node = container.current;
    if (!node || focusedOnMount.current) return;
    // ペインの実幅で固定列が決まるまで、初回の移動を消費しない。
    const matrixTarget = sheet === "matrix" && !!focusColumnKey;
    if (
      matrixTarget &&
      (!node.clientWidth || horizontal.width !== node.clientWidth)
    )
      return;
    focusedOnMount.current = true;
    node.scrollTop = Math.max(0, (offsets[initialPoint.row] ?? 0) - 100);
    if (focusColumnKey) {
      const left = columns
        .slice(0, initialPoint.col)
        .reduce(
          (total, column) =>
            total +
            (personalWidths?.[column.key] ??
              layout.widths?.[`${sheet}:${column.key}`] ??
              defaultColumnWidth(sheet, column.key)),
          gutter,
        );
      const frozenWidth =
        initialPoint.col >= frozenColumns
          ? columns
              .slice(0, frozenColumns)
              .reduce(
                (total, column) =>
                  total +
                  (personalWidths?.[column.key] ??
                    layout.widths?.[`${sheet}:${column.key}`] ??
                    defaultColumnWidth(sheet, column.key)),
                gutter,
              )
          : 0;
      node.scrollLeft =
        matrixTarget && initialPoint.col < frozenColumns
          ? 0
          : Math.max(
              0,
              left -
                (matrixTarget
                  ? frozenWidth
                  : Math.max(frozenWidth, node.clientWidth / 3)),
            );
      if (matrixTarget)
        node.scrollIntoView({ block: "nearest", inline: "nearest" });
      node.focus({ preventScroll: true });
    }
  }, [
    columns,
    focusColumnKey,
    gutter,
    horizontal.width,
    initialPoint,
    layout.widths,
    personalWidths,
    offsets,
    sheet,
    frozenColumns,
  ]);
  let first = 0;
  while (first < rows.length && offsets[first + 1] < scrollTop - 150) first++;
  let last = first;
  while (last < rows.length && offsets[last] < scrollTop + 850) last++;
  let contextRow = first;
  while (contextRow < rows.length - 1 && offsets[contextRow] < scrollTop)
    contextRow++;
  const width = (key: string) =>
    !dragSize?.row && dragSize?.key === key
      ? dragSize.value
      : (personalWidths?.[key] ??
        layout.widths?.[`${sheet}:${key}`] ??
        defaultColumnWidth(sheet, key));
  const totalWidth = columns.reduce((n, c) => n + width(c.key), gutter);
  let columnLeft = gutter;
  const visibleColumns: { column: GridColumn; c: number; left: number }[] = [];
  for (let c = 0; c < columns.length; c++) {
    const column = columns[c];
    const left = columnLeft;
    columnLeft += width(column.key);
    if (
      sheet !== "matrix" ||
      c < 2 ||
      (columnLeft >= horizontal.left - 300 &&
        left < horizontal.left + horizontal.width + 300)
    )
      visibleColumns.push({ column, c, left });
  }

  function select(point: Point, extend = false, reveal = true) {
    setHasSelection(true);
    setSelectionKind("cell");
    const next = {
      row: Math.max(0, Math.min(rows.length - 1, point.row)),
      col: Math.max(0, Math.min(columns.length - 1, point.col)),
    };
    setActive(next);
    if (rows[next.row] && columns[next.col])
      onSelection?.(rows[next.row].id, columns[next.col].key);
    if (!extend) setAnchor(next);
    if (!reveal) return;
    const el = container.current;
    if (el) {
      const top = offsets[next.row] ?? 0;
      const bottom = Math.min(
        top + el.clientHeight,
        header + (offsets[next.row + 1] ?? top) + 8,
      );
      if (top < el.scrollTop) el.scrollTop = top;
      else if (bottom > el.scrollTop + el.clientHeight)
        el.scrollTop = bottom - el.clientHeight;
      const left = columns
        .slice(0, next.col)
        .reduce((n, c) => n + width(c.key), gutter);
      const frozenWidth =
        next.col >= frozenColumns
          ? columns
              .slice(0, frozenColumns)
              .reduce((n, c) => n + width(c.key), gutter)
          : 0;
      if (next.col < frozenColumns) return;
      if (left < el.scrollLeft + frozenWidth)
        el.scrollLeft = Math.max(0, left - frozenWidth);
      else if (
        left + width(columns[next.col]?.key ?? "") >
        el.scrollLeft + el.clientWidth
      )
        el.scrollLeft =
          left + width(columns[next.col]?.key ?? "") - el.clientWidth;
    }
  }

  function commit() {
    if (composing.current) return;
    const edit = editingRef.current;
    if (!edit) return;
    editingRef.current = null;
    setEditing(null);
    const key = columns[edit.point.col]?.key;
    if (key && rows[edit.point.row] && !columns[edit.point.col].readOnly)
      onEdit([{ row: edit.point.row, key, value: edit.value }], rows.length);
  }

  function move(key: string, shift: boolean) {
    let { row, col } = active;
    if (key === "Tab") {
      col += shift ? -1 : 1;
      if (col >= columns.length) {
        col = 0;
        row++;
      }
      if (col < 0) {
        col = columns.length - 1;
        row--;
      }
    } else if (key === "Enter") row += shift ? -1 : 1;
    else if (key === "ArrowDown") row++;
    else if (key === "ArrowUp") row--;
    else if (key === "ArrowLeft") col--;
    else if (key === "ArrowRight") col++;
    if (appendRow && row >= rows.length && editingRef.current === null) {
      setActive({ row, col });
      setAnchor({ row, col });
    } else select({ row, col }, shift && key.startsWith("Arrow"));
  }

  function clear() {
    if (readOnly) return;
    const edits: CellEdit[] = [];
    for (let r = minRow; r <= maxRow; r++)
      for (let c = minCol; c <= maxCol; c++)
        edits.push({ row: r, key: columns[c].key, value: "" });
    onEdit(edits, rows.length);
  }

  function selectRow(row: number) {
    setHasSelection(true);
    setSelectionKind("row");
    setAnchor({ row, col: 0 });
    setActive({ row, col: columns.length - 1 });
    onSelection?.(rows[row].id, columns[active.col]?.key ?? "");
    container.current?.focus({ preventScroll: true });
  }

  function beginEdit(point: Point) {
    const { row, col } = point;
    if (readOnly || !rows[row] || !columns[col] || columns[col].readOnly)
      return;
    const selector = container.current?.querySelector<HTMLElement>(
      `[id="${sheet}-${row}-${col}"] [data-pattern-selector], [id="${sheet}-${row}-${col}"] select`,
    );
    if (selector) {
      selector.focus({ preventScroll: true });
      if (selector.matches("button")) selector.click();
      return;
    }
    flushSync(() =>
      setEditing({
        point,
        select: !!columns[col].options,
        value: rows[row].values[columns[col].key] ?? "",
      }),
    );
  }

  function keyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (guardCellComposition(e, composing.current)) return;
    if (e.target !== e.currentTarget && e.target !== input.current) {
      if ((e.target as HTMLElement).tagName === "SELECT" && e.key === "Tab") {
        e.preventDefault();
        move(e.key, e.shiftKey);
        container.current?.focus({ preventScroll: true });
      }
      return;
    }
    if (editing) return;
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      const expand = container.current?.querySelector<HTMLButtonElement>(
        `#${sheet}-${active.row}-${active.col} [data-expand-cell]`,
      );
      if (expand) {
        e.preventDefault();
        expand.click();
        return;
      }
    }
    if (e.key === " " && onToggle && !readOnly) {
      e.preventDefault();
      onToggle(active.row, columns[active.col].key);
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (!readOnly) (e.shiftKey ? onRedo : onUndo)();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      if (!readOnly) onRedo();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") {
      e.preventDefault();
      setSelectionKind("cell");
      setAnchor({ row: 0, col: 0 });
      setActive({ row: rows.length - 1, col: columns.length - 1 });
      return;
    }
    if (
      [
        "ArrowDown",
        "ArrowUp",
        "ArrowLeft",
        "ArrowRight",
        "Enter",
        "Tab",
      ].includes(e.key)
    ) {
      if (
        e.key === "Tab" &&
        (!rows.length ||
          (e.shiftKey && active.row === 0 && active.col === 0) ||
          (!e.shiftKey &&
            active.row === rows.length - 1 &&
            active.col === columns.length - 1))
      )
        return;
      e.preventDefault();
      move(e.key, e.shiftKey);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      clear();
      return;
    }
    if (
      !readOnly &&
      !columns[active.col]?.readOnly &&
      rows[active.row] &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      e.key === "F2"
    ) {
      e.preventDefault();
      beginEdit(active);
    }
  }

  const selection = {
    top: minRow,
    bottom: maxRow,
    left: minCol,
    right: maxCol,
  };
  function clipboardCells(rect: DesignRect) {
    const data: ClipboardCell[][] = [];
    for (let r = rect.top; r <= rect.bottom; r++) {
      data.push([]);
      for (let c = rect.left; c <= rect.right; c++)
        data.at(-1)!.push({
          value: rows[r].values[columns[c].key] ?? "",
          style: layout.cells?.[styleKey(rows[r].id, columns[c].key)],
        });
    }
    return data;
  }

  function copy(e: ClipboardEvent, cut: boolean) {
    if (e.target !== container.current && e.target !== input.current) return;
    if (editing || (cut && readOnly)) return;
    const data = clipboardCells(selection);
    e.preventDefault();
    e.clipboardData.setData("text/plain", toTsv(data));
    e.clipboardData.setData("text/html", toHtml(data));
    if (cut) clear();
  }

  function paste(e: ClipboardEvent) {
    if (e.target !== container.current && e.target !== input.current) return;
    if (
      readOnly ||
      editing ||
      pasted ||
      !e.clipboardData.types.some(
        (type) => type === "text/plain" || type === "text/html",
      )
    )
      return;
    e.preventDefault();
    if (
      e.clipboardData.getData("text/plain").length > 5_000_000 ||
      e.clipboardData.getData("text/html").length > 5_000_000
    ) {
      toast.error("貼り付けデータが大きすぎます");
      return;
    }
    const data = readClipboard(e.clipboardData);
    if (
      minRow + data.length > 10000 ||
      data.some((r) => r.length + minCol > columns.length)
    ) {
      toast.error("貼り付け先の列が不足しているか、10,000行を超えています");
      return;
    }
    if (!data.length || !data[0].length) return;
    const cells: DraftPasteCell[] = data.flatMap((source, r) =>
      source.map((cell, c) => {
        const row = minRow + r;
        const target = dataRows[row];
        const column = columns[minCol + c];
        const before = target?.values[column.key] ?? "";
        const error = column.readOnly
          ? "編集できない列です"
          : cell.value.length > 20000
            ? "セルは20,000文字までです"
            : !target && !appendRow
              ? "貼り付け先の行がありません"
              : cell.value &&
                  column.options &&
                  !column.options.includes(cell.value)
                ? "選択肢にありません"
                : undefined;
        return {
          edit: { row, key: column.key, ...cell },
          rowId: target?.id,
          before,
          beforeStyle: target
            ? layout.cells?.[styleKey(target.id, column.key)]
            : undefined,
          label: `${target?.values.code || `${row + 1}行目`} · ${column.label}`,
          error,
        };
      }),
    );
    if (cells.length === 1 && !cells[0].error && cells[0].edit.value !== "") {
      onEdit([cells[0].edit], Math.max(dataLength, minRow + 1));
      return;
    }
    setClearBlanks(false);
    setPasted(cells);
  }

  const pasteTargets = pasted?.filter(
    ({ edit }) => clearBlanks || edit.value !== "",
  );
  const pasteErrors = pasteTargets?.filter(({ error }) => error).length ?? 0;
  const pasteChanged = !!pasteTargets?.some(
    ({ edit, rowId, before, beforeStyle }) => {
      const row = dataRows[edit.row];
      const column = columns.find(({ key }) => key === edit.key);
      return (
        row?.id !== rowId ||
        (row?.values[edit.key] ?? "") !== before ||
        (row && layout.cells?.[styleKey(row.id, edit.key)] !== beforeStyle) ||
        !column ||
        column.readOnly ||
        (edit.value && column.options && !column.options.includes(edit.value))
      );
    },
  );

  function applyPaste() {
    if (!pasteTargets?.length || readOnly || pasteErrors || pasteChanged)
      return;
    onEdit(
      pasteTargets.map(({ edit }) => edit),
      Math.max(dataLength, pasteTargets.at(-1)!.edit.row + 1),
    );
    setPasted(undefined);
  }

  function format(style: CellStyle) {
    const cells = { ...layout.cells };
    for (let r = minRow; r <= maxRow; r++)
      for (let c = minCol; c <= maxCol; c++) {
        const key = styleKey(rows[r].id, columns[c].key);
        cells[key] = { ...cells[key], ...style };
      }
    onLayout({ ...layout, cells });
    container.current?.focus({ preventScroll: true });
  }

  function resize(
    e: React.PointerEvent,
    key: string,
    isRow: boolean,
    initial: number,
  ) {
    if (readOnly) return;
    e.preventDefault();
    e.stopPropagation();
    const start = isRow ? e.clientY : e.clientX;
    let value = initial;
    const onMove = (event: PointerEvent) => {
      value = Math.round(
        Math.max(
          isRow ? 28 : 60,
          Math.min(
            isRow ? maxItemHeight : 1200,
            initial + (isRow ? event.clientY : event.clientX) - start,
          ),
        ),
      );
      setDragSize({ key, row: isRow, value });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setDragSize(null);
      const field = isRow ? "heights" : "widths";
      onLayout({
        ...layout,
        [field]: { ...layout[field], [`${sheet}:${key}`]: value },
      });
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
  }

  const currentStyle =
    rows[active.row] && columns[active.col]
      ? layout.cells?.[styleKey(rows[active.row].id, columns[active.col].key)]
      : undefined;
  const showSize = hasSelection && selectionKind !== "cell";
  const labelClass = showSize
    ? "sr-only @min-[32rem]/tools:not-sr-only"
    : undefined;
  const content = (
    <div className="@container/tools flex min-w-0 flex-col gap-2">
      {readingRow && readingColumn && (
        <GridCellTextDialog
          label={`${rows.indexOf(readingRow) + 1}行目 · ${readingColumn.label}`}
          value={readingRow.values[readingColumn.key] ?? ""}
          onClose={() => setReading(undefined)}
          restoreFocus={() => container.current?.focus({ preventScroll: true })}
        />
      )}
      {pasted && (
        <GridPastePreview
          cellCount={pasted.length}
          description={`反映先は編集中の設計書です${pasted.length > 100 ? "（先頭100セルを表示）" : ""}`}
          rows={pasted
            .slice(0, 100)
            .map(({ label, before, edit, error }, index) => ({
              key: String(index),
              label,
              before,
              after:
                !clearBlanks && !edit.value
                  ? "変更なし"
                  : (error ?? (edit.value || "消去")),
            }))}
          applyLabel="下書きに反映"
          approveDisabled={
            readOnly || !pasteTargets?.length || pasteErrors > 0 || pasteChanged
          }
          onApply={applyPaste}
          onClose={() => setPasted(undefined)}
          restoreFocus={() => container.current?.focus({ preventScroll: true })}
          feedback={
            <div className="mr-auto flex flex-col gap-1 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={clearBlanks}
                  onChange={(event) => setClearBlanks(event.target.checked)}
                />
                空欄の貼り付けで値を消去
              </label>
              {pasteErrors > 0 && (
                <p role="alert">
                  貼り付けできないセルが {pasteErrors} 件あります。
                </p>
              )}
              {pasteChanged && (
                <p role="alert">
                  貼り付け先が変わりました。取り消して選び直してください。
                </p>
              )}
            </div>
          }
        />
      )}

      {sheet === "matrix" && !viewOnly && (
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="組み合わせの構造操作"
        >
          {toolbarStart}
          <Button
            size="sm"
            variant="outline"
            disabled={readOnly}
            onClick={onAddColumn}
          >
            <PlusIcon data-icon="inline-start" />
            {columnAddLabel}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="組み合わせの操作"
              >
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuGroup>
                {structureMenuItems}
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={readOnly} onSelect={onAdd}>
                  {structureRowAddLabel}
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  disabled={readOnly || !rows.length}
                  onSelect={() =>
                    onDelete(
                      rows.slice(minRow, maxRow + 1).map((row) => row.id),
                    )
                  }
                >
                  選択行を削除
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  disabled={
                    readOnly || !canDeleteColumn(columns[active.col]?.key ?? "")
                  }
                  onSelect={() => onDeleteColumn?.(columns[active.col].key)}
                >
                  選択列を削除
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      {!viewOnly ? (
        <GridToolbar
          label="セルの書式設定"
          className="flex-col flex-nowrap items-stretch gap-0 border-y @min-[51rem]/tools:flex-row @min-[51rem]/tools:gap-2"
        >
          <div className="flex h-10 shrink-0 items-center gap-1 overflow-x-auto px-1 whitespace-nowrap [scrollbar-width:thin] @min-[24rem]/tools:gap-2 [&>*]:shrink-0">
            {sheet !== "matrix" && (
              <>
                {onInsert && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={readOnly}
                      onClick={() =>
                        onInsert(rows[active.row]?.id ?? "", false)
                      }
                    >
                      <PlusIcon data-icon="inline-start" />行
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={readOnly}
                      onClick={() => onInsert(rows[active.row]?.id ?? "", true)}
                    >
                      <PlusIcon data-icon="inline-start" />
                      区切り
                    </Button>
                  </>
                )}
                {!appendRow && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={readOnly}
                    onClick={onAdd}
                  >
                    行を追加
                  </Button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="行・列の操作"
                    >
                      <MoreHorizontalIcon />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuGroup>
                      {onAddColumn && (
                        <DropdownMenuItem
                          disabled={readOnly}
                          onSelect={onAddColumn}
                        >
                          {columnAddLabel}
                        </DropdownMenuItem>
                      )}
                      {hasSelection && selectionKind === "row" && (
                        <DropdownMenuItem
                          variant="destructive"
                          disabled={readOnly || active.row >= dataLength}
                          onSelect={() =>
                            onDelete(
                              rows
                                .slice(minRow, Math.min(maxRow + 1, dataLength))
                                .map((r) => r.id),
                            )
                          }
                        >
                          選択行を削除
                        </DropdownMenuItem>
                      )}
                      {hasSelection &&
                        selectionKind === "column" &&
                        onDeleteColumn &&
                        canDeleteColumn(columns[active.col]?.key ?? "") && (
                          <DropdownMenuItem
                            variant="destructive"
                            disabled={readOnly}
                            onSelect={() =>
                              onDeleteColumn(columns[active.col].key)
                            }
                          >
                            選択列を削除
                          </DropdownMenuItem>
                        )}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
            {view && (
              <OrderedGridColumnSettings
                {...view}
                widthLimited={frozenColumns < requested}
              />
            )}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="ml-auto @min-[51rem]/tools:ml-0"
                  aria-label="キーボード操作・ヘルプ"
                >
                  <HelpCircleIcon />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 text-xs">
                {" "}
                <p className="pt-1">
                  {view &&
                    "列設定と見出しのドラッグは自分の表示にだけ反映されます。列を選んで「設計書の列幅」を変更すると、保存時に共有されます。 "}
                  {dataLength}行{" "}
                  {appendRow && "· 末尾の空行へ入力すると項目を作成"} · ドラッグ
                  / Shift＋矢印で範囲選択 · F2 / ダブルクリックで編集 ·
                  Alt＋Enterでセル内改行 · Enterで下、Tabで右へ移動 ·
                  Ctrl/⌘＋C/X/V/Z · Escで編集取消
                  {sheet === "items" &&
                    " · 省略されたセルはCtrl/⌘＋Enterで全文を表示"}
                  {sheet === "matrix" &&
                    " · ○ 水準は因子ごとに1つ、● 期待値は複数選択できます。クリック / Spaceで選択・解除。"}
                </p>
              </PopoverContent>
            </Popover>
          </div>
          <div className="flex h-10 min-w-0 items-center gap-1 overflow-x-auto px-1 whitespace-nowrap [scrollbar-width:thin] @min-[32rem]/tools:gap-2 [&>*]:shrink-0">
            <span className="sr-only">書式</span>
            <Button
              size="sm"
              variant="outline"
              disabled={readOnly || !hasSelection}
              aria-label="太字"
              title="太字"
              aria-pressed={currentStyle?.bold ?? false}
              className={cn(
                currentStyle?.bold && "border-primary bg-primary/10",
              )}
              onClick={() => format({ bold: !currentStyle?.bold })}
            >
              <BoldIcon />
            </Button>
            <label className="flex items-center gap-1 text-sm">
              <span className={labelClass}>配置</span>
              <select
                aria-label="文字配置"
                disabled={readOnly || !hasSelection}
                value={currentStyle?.align ?? "left"}
                onChange={(e) =>
                  format({ align: e.target.value as CellStyle["align"] })
                }
              >
                <option value="left">左</option>
                <option value="center">中央</option>
                <option value="right">右</option>
              </select>
            </label>
            <label className="flex items-center gap-1 text-sm">
              <span className={labelClass}>背景</span>
              <input
                aria-label="背景色"
                title="背景色"
                type="color"
                className="h-7 w-7 @min-[32rem]/tools:w-9"
                disabled={readOnly || !hasSelection}
                value={currentStyle?.background ?? "#ffffff"}
                onChange={(e) => format({ background: e.target.value })}
              />
            </label>
            <label className="flex items-center gap-1 text-sm">
              <span className={labelClass}>文字</span>
              <input
                aria-label="文字色"
                title="文字色"
                type="color"
                className="h-7 w-7 @min-[32rem]/tools:w-9"
                disabled={readOnly || !hasSelection}
                value={currentStyle?.color ?? "#000000"}
                onChange={(e) => format({ color: e.target.value })}
              />
            </label>

            {showSize && (
              <>
                <Separator orientation="vertical" className="h-5" />
                <span className="hidden text-xs text-muted-foreground @min-[32rem]/tools:inline">
                  サイズ
                </span>
                {selectionKind === "column" && (
                  <label className="text-sm">
                    設計書の列幅
                    <input
                      aria-label="設計書の列幅"
                      type="number"
                      min={60}
                      max={1200}
                      className="w-16"
                      disabled={readOnly}
                      key={`${columns[active.col].key}:${layout.widths?.[`${sheet}:${columns[active.col].key}`]}`}
                      defaultValue={
                        layout.widths?.[
                          `${sheet}:${columns[active.col].key}`
                        ] ?? defaultColumnWidth(sheet, columns[active.col].key)
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") event.currentTarget.blur();
                      }}
                      onBlur={(e) => {
                        const n = e.currentTarget.valueAsNumber;
                        const key = columns[active.col].key;
                        if (!Number.isFinite(n) || n < 60 || n > 1200) {
                          e.currentTarget.value = e.currentTarget.defaultValue;
                          return;
                        }
                        if (n === Number(e.currentTarget.defaultValue)) return;
                        view?.clearWidth(key);
                        onLayout({
                          ...layout,
                          widths: {
                            ...layout.widths,
                            [`${sheet}:${columns[active.col].key}`]: n,
                          },
                        });
                      }}
                    />
                  </label>
                )}
                {selectionKind === "row" && (
                  <label className="text-sm">
                    行高
                    <input
                      aria-label="行高"
                      type="number"
                      min={28}
                      max={maxItemHeight}
                      className="w-16"
                      disabled={readOnly || !rows[active.row]}
                      value={rows[active.row] ? height(rows[active.row]) : 36}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (n >= 28 && n <= maxItemHeight && rows[active.row])
                          onLayout({
                            ...layout,
                            heights: {
                              ...layout.heights,
                              [`${sheet}:${rows[active.row].id}`]: n,
                            },
                          });
                      }}
                    />
                  </label>
                )}
              </>
            )}
          </div>
        </GridToolbar>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {view && (
            <OrderedGridColumnSettings
              {...view}
              widthLimited={frozenColumns < requested}
            />
          )}
          <p className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground">
            読み取り専用 · 矢印 / Shift＋矢印で選択 · Ctrl/⌘＋Cでコピー
            {sheet === "items" &&
              " · 省略されたセルはCtrl/⌘＋Enterで全文を表示"}
            {view && (
              <span className="block">
                {snapshotKey
                  ? "列設定はこのタブに保存します。固定版の内容は変わりません。"
                  : "列の変更はこの表を閉じると元に戻ります。"}
                {view.columns.length > view.visible.length &&
                  ` 非表示 ${view.columns.length - view.visible.length}列`}
              </span>
            )}
          </p>
        </div>
      )}
      <div
        ref={container}
        role="grid"
        aria-label={`${sheet}の表`}
        aria-rowcount={rows.length + 1}
        aria-colcount={columns.length + 1}
        aria-readonly={readOnly}
        aria-activedescendant={
          rows[active.row] ? `${sheet}-${active.row}-${active.col}` : undefined
        }
        tabIndex={0}
        className="relative h-[max(360px,calc(100dvh-340px))] max-w-full overflow-auto border outline-none focus:ring-2 focus:ring-ring"
        style={{
          height:
            sheet === "matrix"
              ? Math.min(560, Math.max(200, (offsets.at(-1) ?? 0) + header + 4))
              : undefined,
          scrollPaddingInlineStart: view
            ? columns
                .slice(0, frozenColumns)
                .reduce((n, c) => n + width(c.key), gutter)
            : undefined,
        }}
        onScroll={(e) => {
          setScrollTop(e.currentTarget.scrollTop);
          setHorizontal({
            left: e.currentTarget.scrollLeft,
            width: e.currentTarget.clientWidth,
          });
        }}
        onKeyDown={keyDown}
        onFocus={(e) => {
          if (e.target === e.currentTarget)
            input.current?.focus({ preventScroll: true });
        }}
        onCopy={(e) => copy(e, false)}
        onCut={(e) => copy(e, true)}
        onPaste={paste}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerLeave={() => {
          dragging.current = false;
        }}
      >
        <textarea
          ref={input}
          data-design-editing={editing ? "" : undefined}
          tabIndex={-1}
          aria-label={`${active.row + 1}行目 ${columns[active.col]?.label ?? "セル"}`}
          readOnly={
            readOnly || columns[active.col]?.readOnly || !rows[active.row]
          }
          className={cn(
            "absolute z-20 resize-none bg-background p-1 text-sm text-foreground outline-none",
            (!editing || editing.select) && "pointer-events-none opacity-0",
          )}
          style={{
            left:
              columns
                .slice(0, active.col)
                .reduce((n, c) => n + width(c.key), gutter) +
              (active.col < frozenColumns ? horizontal.left : 0),
            top: header + (offsets[active.row] ?? 0),
            width: width(columns[active.col]?.key ?? ""),
            height: rows[active.row] ? height(rows[active.row]) : 36,
          }}
          onCompositionStart={() => {
            composing.current = true;
            if (!editingRef.current) {
              const next = { point: active, value: input.current?.value ?? "" };
              editingRef.current = next;
              setEditing(next);
            }
          }}
          onCompositionEnd={(e) => {
            composing.current = false;
            const next = { point: active, value: e.currentTarget.value };
            editingRef.current = next;
            setEditing(next);
            if (blurPending.current)
              queueMicrotask(() => {
                blurPending.current = false;
                commit();
              });
          }}
          onChange={(e) => {
            const next = { point: active, value: e.currentTarget.value };
            editingRef.current = next;
            setEditing(next);
          }}
          onBlur={(e) => {
            if (
              (e.relatedTarget as HTMLElement | null)?.tagName === "SELECT" &&
              columns[active.col]?.options
            )
              return;
            if (composing.current) blurPending.current = true;
            else commit();
          }}
          onKeyDown={(e) => {
            if (guardCellComposition(e, composing.current)) return;
            if (!editingRef.current) return;
            e.stopPropagation();
            if (e.key === "Enter" && e.altKey) {
              e.preventDefault();
              const node = e.currentTarget;
              const start = node.selectionStart;
              node.setRangeText("\n", start, node.selectionEnd, "end");
              const next = { point: active, value: node.value };
              editingRef.current = next;
              setEditing(next);
            } else if (e.key === "Escape") {
              e.preventDefault();
              editingRef.current = null;
              setEditing(null);
            } else if (e.key === "Tab" || e.key === "Enter") {
              e.preventDefault();
              commit();
              move(e.key, e.shiftKey);
            }
          }}
        />
        <div
          role="row"
          className="sticky top-0 z-10 flex h-9 bg-muted"
          style={{ width: totalWidth }}
        >
          <div
            ref={corner}
            role="columnheader"
            className="sticky left-0 z-20 w-12 shrink-0 border-r bg-muted"
          />
          {visibleColumns.map(({ column, c, left }) => (
            <div
              role="columnheader"
              data-grid-column-header={view ? column.key : undefined}
              {...(view?.columns.find((option) => option.id === column.key)
                ?.canMove
                ? drag.target(column.key)
                : {})}
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  event.stopPropagation();
                  event.currentTarget.click();
                }
              }}
              key={column.key}
              className="relative shrink-0 truncate border-r px-2 py-2 text-xs font-medium"
              style={{
                width: width(column.key),
                ...(sheet === "matrix"
                  ? ({
                      position: c < frozenColumns ? "sticky" : "absolute",
                      left,
                      zIndex: c < frozenColumns ? 2 : 0,
                      background: "var(--muted)",
                    } as const)
                  : c < frozenColumns
                    ? {
                        position: "sticky" as const,
                        left,
                        zIndex: 2,
                        background: "var(--muted)",
                      }
                    : {}),
              }}
              onClick={(event) => {
                if ((event.target as HTMLElement).closest('[role="separator"]'))
                  return;
                setHasSelection(true);
                setSelectionKind("column");
                setAnchor({ row: 0, col: c });
                setActive({ row: rows.length - 1, col: c });
                onSelection?.(rows[active.row]?.id ?? "", column.key);
                container.current?.focus({ preventScroll: true });
              }}
            >
              <span
                className="block truncate"
                {...(view?.columns.find((option) => option.id === column.key)
                  ?.canMove
                  ? drag.handle(column.key, column.label)
                  : {})}
              >
                {sheet === "matrix" && c === 0 && scrollTop > 0
                  ? `因子 · ${rows[Math.max(0, contextRow - (offsets[contextRow] === scrollTop ? 0 : 1))]?.groupLabel ?? ""}`
                  : column.label}
              </span>
              {view ? (
                <GridColumnResizeHandle
                  label={column.label}
                  width={width(column.key)}
                  clamp={clampGridColumnWidth}
                  autoSize
                  onPreview={(value) =>
                    setDragSize(
                      value === undefined
                        ? null
                        : { key: column.key, row: false, value },
                    )
                  }
                  onResize={(value) => {
                    if (value !== view.widths[column.key])
                      view.onWidth(column.key, value);
                  }}
                />
              ) : (
                <span
                  role="separator"
                  aria-label={`${column.label}の幅`}
                  aria-orientation="vertical"
                  className="absolute inset-y-0 right-0 w-1 cursor-col-resize"
                  onPointerDown={(e) =>
                    resize(e, column.key, false, width(column.key))
                  }
                />
              )}
            </div>
          ))}
          {sheet === "matrix" && onAddColumn && !viewOnly && (
            <button
              type="button"
              aria-label="組み合わせ列を追加"
              disabled={readOnly}
              className="absolute top-0 h-9 w-10 border bg-muted text-lg"
              style={{ left: totalWidth }}
              onClick={onAddColumn}
            >
              ＋
            </button>
          )}
        </div>
        <div
          style={{
            height: offsets.at(-1),
            width: totalWidth,
            position: "relative",
          }}
        >
          {rows.slice(first, last).map((row, index) => {
            const r = first + index;
            return (
              <div
                role="row"
                aria-rowindex={r + 2}
                key={row.id}
                className={cn("absolute flex", row.spacer && "bg-muted/60")}
                style={{
                  top: offsets[r],
                  height: height(row),
                  width: totalWidth,
                }}
              >
                <div
                  role="rowheader"
                  className="sticky left-0 z-10 w-12 shrink-0 border-b border-r bg-muted p-2 text-xs"
                  onClick={(e) => {
                    if (!e.ctrlKey) selectRow(r);
                  }}
                >
                  {row.spacer ? "区切" : r + 1}
                  {!readOnly && (
                    <span
                      role="separator"
                      aria-label={`${r + 1}行目の高さ`}
                      aria-orientation="horizontal"
                      className="absolute inset-x-0 bottom-0 h-1 cursor-row-resize"
                      onPointerDown={(e) => {
                        if (e.button === 0 && !e.ctrlKey)
                          resize(e, row.id, true, height(row));
                      }}
                    />
                  )}
                </div>
                {visibleColumns.map(({ column: col, c, left }) => {
                  const selected =
                    r >= minRow && r <= maxRow && c >= minCol && c <= maxCol;
                  const s = layout.cells?.[styleKey(row.id, col.key)];
                  const colors = getCellColors(s);
                  const isEditing =
                    editing?.point.row === r && editing.point.col === c;
                  const comments = cellCommentCount?.(row, col) ?? 0;
                  return (
                    <div
                      role="gridcell"
                      data-grid-column={view ? col.key : undefined}
                      title={row.values[col.key] || undefined}
                      id={`${sheet}-${r}-${c}`}
                      aria-colindex={c + 2}
                      aria-selected={selected}
                      key={col.key}
                      className={cn(
                        "group/cell relative shrink-0 overflow-hidden whitespace-pre-wrap border-b border-r px-2 py-1 text-sm",
                        sheet === "items" &&
                          col.key === "code" &&
                          "px-[min(0.5rem,8px)]",
                        row.sectionStart && "border-t-2 border-t-foreground/50",
                        row.groupStart &&
                          !row.sectionStart &&
                          "border-t border-t-border",
                        sheet === "matrix" && c === 1 && "pl-4",
                        row.spacer && "border-b-2 border-b-border/80",
                        selected &&
                          "ring-1 ring-inset ring-[var(--grid-selection-color)]",
                        active.row === r && active.col === c && "ring-2",
                      )}
                      style={
                        {
                          "--grid-selection-color": colors.background
                            ? (getContrastingHexColor(colors.background) ??
                              "var(--primary)")
                            : "var(--primary)",
                          width: width(col.key),
                          ...(sheet === "matrix"
                            ? ({
                                position:
                                  c < frozenColumns ? "sticky" : "absolute",
                                left,
                                height: "100%",
                                zIndex: c < frozenColumns ? 1 : 0,
                              } as const)
                            : c < frozenColumns
                              ? {
                                  position: "sticky" as const,
                                  left,
                                  zIndex: 1,
                                }
                              : {}),
                          fontWeight:
                            s?.bold !== undefined
                              ? s.bold
                                ? 700
                                : 400
                              : sheet === "matrix" &&
                                  (c === 0 || (c >= 2 && r >= toggleStartRow))
                                ? 600
                                : 400,
                          fontSize:
                            sheet === "matrix" && c >= 2 && r >= toggleStartRow
                              ? 20
                              : undefined,
                          textAlign:
                            s?.align ??
                            (sheet === "matrix" && c >= 2 && r >= toggleStartRow
                              ? "center"
                              : undefined),
                          backgroundColor:
                            colors.background ??
                            (selected
                              ? "var(--accent)"
                              : sheet === "matrix" && c < 2
                                ? c === 0
                                  ? "var(--muted)"
                                  : "var(--background)"
                                : row.spacer
                                  ? "var(--muted)"
                                  : "var(--background)"),
                          color:
                            colors.color ??
                            (sheet !== "matrix" &&
                            r > 0 &&
                            row.values[col.key] &&
                            row.values[col.key] === rows[r - 1].values[col.key]
                              ? "var(--muted-foreground)"
                              : undefined),
                        } as React.CSSProperties & {
                          "--grid-selection-color": string;
                        }
                      }
                      onPointerDown={(e) => {
                        if (e.button !== 0 || e.ctrlKey) return;
                        if (composing.current) {
                          e.preventDefault();
                          return;
                        }
                        if (isEditing) return;
                        const control = (e.target as HTMLElement).closest(
                          "select,button",
                        );
                        if (control) {
                          commit();
                          // 狭い表で押下中の全文ボタンが指の下から移動しないようにする。
                          select(
                            { row: r, col: c },
                            false,
                            !control.hasAttribute("data-expand-cell"),
                          );
                          return;
                        }
                        e.preventDefault();
                        commit();
                        select({ row: r, col: c }, e.shiftKey);
                        dragging.current = true;
                        container.current?.focus({ preventScroll: true });
                      }}
                      onPointerEnter={(e) => {
                        if (dragging.current && e.buttons === 1)
                          select({ row: r, col: c }, true);
                      }}
                      onDoubleClick={() => {
                        if (col.readOnly) return;
                        if (toggleOnClick && c >= 2 && r >= toggleStartRow)
                          return;
                        if (
                          !readOnly &&
                          onToggle &&
                          c >= 2 &&
                          r >= toggleStartRow
                        )
                          onToggle(r, col.key);
                        else if (!readOnly)
                          setEditing({
                            point: { row: r, col: c },
                            select: !!col.options,
                            value: row.values[col.key] ?? "",
                          });
                      }}
                      onClick={(e) => {
                        if (
                          toggleOnClick &&
                          !isEditing &&
                          !readOnly &&
                          c >= 2 &&
                          r >= toggleStartRow &&
                          !e.shiftKey &&
                          !e.ctrlKey &&
                          e.detail === 1 &&
                          minRow === maxRow &&
                          minCol === maxCol
                        )
                          onToggle?.(r, col.key);
                      }}
                    >
                      {isEditing ? (
                        <>
                          {col.options && editing.select && (
                            <select
                              aria-label={`${col.label}の候補`}
                              className="absolute inset-0 size-full bg-background"
                              autoFocus
                              onKeyDown={(e) => e.stopPropagation()}
                              onBlur={commit}
                              value={editing.value}
                              onChange={(e) => {
                                onEdit(
                                  [
                                    {
                                      row: r,
                                      key: col.key,
                                      value: e.target.value,
                                    },
                                  ],
                                  rows.length,
                                );
                                editingRef.current = null;
                                setEditing(null);
                                container.current?.focus({
                                  preventScroll: true,
                                });
                              }}
                            >
                              <option value="">未選択</option>
                              {col.options.map((v) => (
                                <option key={v} value={v}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          )}
                        </>
                      ) : (
                        (renderCell?.(row, col) ??
                        (sheet === "items" && row.values[col.key] ? (
                          <GridCellText
                            value={row.values[col.key]}
                            label={`${r + 1}行目 ${col.label}`}
                            onExpand={() =>
                              setReading({ rowId: row.id, key: col.key })
                            }
                          />
                        ) : sheet === "matrix" &&
                          c === 0 &&
                          r === contextRow ? (
                          (row.groupLabel ?? row.values[col.key])
                        ) : (
                          row.values[col.key]
                        )))
                      )}
                      {comments > 0 && !isEditing && (
                        <button
                          type="button"
                          aria-label={`${col.label}のコメント ${comments}件`}
                          title={`コメント ${comments}件`}
                          className="absolute right-0 top-0 opacity-0 group-hover/cell:opacity-100 group-focus-within/cell:opacity-100 group-aria-selected/cell:opacity-100 flex size-5 items-center justify-center rounded-sm bg-background text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            if (event.button !== 0 || event.ctrlKey) return;
                            commit();
                            select({ row: r, col: c });
                          }}
                          onKeyDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation();
                            select({ row: r, col: c });
                            onCellComment?.(row, col);
                          }}
                        >
                          <MessageSquareIcon className="size-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <GridContextMenu
      className="contents"
      showLabel
      focusTarget={() => container.current ?? undefined}
      targetFrom={(element) => {
        const grid = container.current;
        if (
          !grid?.contains(element) ||
          editing ||
          composing.current ||
          reading ||
          pasted
        )
          return;
        if (element === input.current)
          return designMenuTarget(
            rows,
            columns,
            selection,
            active.row,
            selectionKind === "row" ? "row" : active.col,
          );
        if (
          element.closest(
            'a,button,input,select,textarea,[contenteditable],[role="separator"]',
          )
        )
          return;
        const cell = element.closest('[role="gridcell"],[role="rowheader"]');
        if (!cell) return;
        const row =
          Number(
            cell.closest("[aria-rowindex]")?.getAttribute("aria-rowindex"),
          ) - 2;
        const col =
          cell.getAttribute("role") === "rowheader"
            ? "row"
            : Number(cell.getAttribute("aria-colindex")) - 2;
        return designMenuTarget(rows, columns, selection, row, col);
      }}
      label={(target) => target.label}
      actions={(target) => {
        const { kind, row, col, rect } = target;
        if (
          target.rows !== rows ||
          target.columns.length !== columns.length ||
          target.columns.some((c, i) => c.key !== columns[i].key)
        )
          return (
            <GridContextMenuItem disabled>
              表示が変わりました。選び直してください
            </GridContextMenuItem>
          );
        const copyItem = (
          <GridCopyItem
            selected={kind === "range"}
            label={kind === "row" ? "行をコピー" : undefined}
            read={() => toTsv(clipboardCells(rect))}
          />
        );
        if (kind === "row")
          return (
            <>
              {copyItem}
              <GridContextMenuItem afterClose onSelect={() => selectRow(row)}>
                行を選択
              </GridContextMenuItem>
            </>
          );
        if (kind === "range") return copyItem;
        const column = columns[col];
        const action = designMenuAction(sheet, rows[row], column, readOnly);
        return (
          <>
            {copyItem}
            {sheet === "items" && rows[row].values[column.key] && (
              <GridContextMenuItem
                afterClose
                onSelect={() =>
                  setReading({ rowId: rows[row].id, key: column.key })
                }
              >
                全文を表示
              </GridContextMenuItem>
            )}
            {action === "edit" && (
              <GridContextMenuItem
                afterClose
                onSelect={() => {
                  const point = { row, col };
                  flushSync(() => select(point));
                  beginEdit(point);
                }}
              >
                セルを編集
              </GridContextMenuItem>
            )}
            {action === "toggle" && onToggle && row >= toggleStartRow && (
              <GridContextMenuItem onSelect={() => onToggle(row, column.key)}>
                {rows[row].values[column.key] ? "選択を解除" : "選択する"}
              </GridContextMenuItem>
            )}
          </>
        );
      }}
    >
      {content}
    </GridContextMenu>
  );
}

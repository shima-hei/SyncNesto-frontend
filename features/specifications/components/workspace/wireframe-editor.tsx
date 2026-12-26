"use client";

import { wireframePreview } from "@/features/specifications/lib/design-view";
import Link from "next/link";
import {
  useId,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  CopyIcon,
  GripIcon,
  HandIcon,
  MaximizeIcon,
  MousePointer2Icon,
  PlusIcon,
  Redo2Icon,
  Undo2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  ScreenEvent,
  ScreenState,
  SharedLayoutAssignment,
  SpecificationField,
  WireframeArtboard,
  WireframeComponent,
} from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";
import {
  applyWireframePart,
  enclosingPart,
  wireframePartDefinition,
  wireframeSubtree,
} from "../../lib/wireframe-parts";
import { useScreenViewPreference } from "../../lib/screen-view-preference";
import { specificationHref } from "../../lib/specification";
import {
  sharedBoardFor,
  usePinnedScreenLayouts,
} from "../../lib/shared-screen-layouts";
import { WireframePartDialog } from "./wireframe-part-dialog";
import {
  WireframeAreaFields,
  WireframeReviewArea,
  readWireframeArea,
  type WireframeArea,
} from "./wireframe-review-area";

const componentLabels = {
  text: "テキスト",
  heading: "見出し",
  button: "ボタン",
  input: "テキスト入力",
  number: "数値入力",
  textarea: "テキストエリア",
  select: "セレクト",
  checkbox: "チェックボックス",
  radio: "ラジオボタン",
  date: "日付入力",
  file: "ファイル入力",
  table: "テーブル",
  image: "画像",
  icon: "アイコン",
  tabs: "タブ",
  modal: "モーダル",
  drawer: "ドロワー",
  menu: "メニュー",
  pagination: "ページ送り",
  divider: "区切り線",
  container: "コンテナ",
  chart: "グラフ",
} as const;

const layouts = {
  free: "自由配置",
  vertical: "縦並び",
  horizontal: "横並び",
  grid: "グリッド",
} as const;
const selectStyle =
  "h-8 min-w-0 max-w-full rounded-md border bg-background px-2 text-sm";
type Layer = NonNullable<WireframeComponent["kind"]>;
type Layout = NonNullable<WireframeComponent["layout"]>;

function part(kind: Layer, index = 0): WireframeComponent {
  return {
    id: crypto.randomUUID(),
    kind,
    name: componentLabels[kind],
    x: 16 + (index % 6) * 20,
    y: 22 + (index % 6) * 36,
    width: kind === "container" || kind === "table" ? 320 : 164,
    height: kind === "container" || kind === "table" ? 150 : 42,
  };
}

function dimensions(
  layout: Layout,
  properties?: WireframeComponent,
): CSSProperties {
  const gap = properties?.gap ?? 8;
  const padding = properties?.padding ?? 8;
  if (layout === "free") return { position: "relative" };
  if (layout === "grid")
    return {
      display: "grid",
      gridTemplateColumns: `repeat(${properties?.columns ?? 2}, minmax(0, 1fr))`,
      gap,
      padding,
      alignContent: "start",
    };
  return {
    display: "flex",
    flexDirection: layout === "vertical" ? "column" : "row",
    gap,
    padding,
  };
}

function componentPreview(item: WireframeComponent, text: string) {
  switch (item.kind) {
    case "heading":
      return <strong className="text-lg">{text}</strong>;
    case "button":
      return (
        <span className="rounded bg-slate-800 px-3 py-1 text-white">
          {text}
        </span>
      );
    case "input":
    case "number":
    case "date":
    case "file":
    case "select":
    case "textarea":
      return (
        <div className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-slate-500">
          {text}
          {item.kind === "select" ? " ▾" : ""}
        </div>
      );
    case "checkbox":
    case "radio":
      return (
        <span>
          <span aria-hidden="true">
            {item.kind === "checkbox" ? "□ " : "◯ "}
          </span>
          {text}
        </span>
      );
    case "divider":
      return <hr className="w-full border-slate-300" />;
    case "table":
      return (
        <table className="w-full self-start text-left text-xs">
          <tbody>
            {(item.table_rows?.length
              ? item.table_rows
              : [
                  ["列1", "列2"],
                  ["", ""],
                ]
            ).map((row, index) => (
              <tr
                key={index}
                className={cn(
                  "border-b border-slate-300",
                  !index && "font-semibold",
                )}
              >
                {row.map((cell, column) => (
                  <td key={column} className="border-r border-slate-300 p-1">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    default:
      return (
        <span
          className={cn(
            ["image", "chart", "modal", "drawer", "tabs", "menu"].includes(
              item.kind ?? "",
            ) && "w-full border border-dashed border-slate-300 p-1 text-center",
          )}
        >
          {text}
        </span>
      );
  }
}

export function WireframeEditor({
  projectId,
  canRegisterParts,
  items,
  fields,
  events,
  states,
  sharedLayouts = [],
  onChange,
  onCreateReference,
  readOnly,
  onReview,
  focusPath,
  initialPreview = false,
  renderField,
  renderEvent,
  onChangeField,
  designPreview,
  layoutOnly = false,
}: {
  projectId?: number;
  canRegisterParts: boolean;
  items: WireframeArtboard[];
  fields: SpecificationField[];
  events: ScreenEvent[];
  states: ScreenState[];
  sharedLayouts?: SharedLayoutAssignment[];
  onChange: (items: WireframeArtboard[]) => void;
  onCreateReference: (
    ...entry:
      | ["field", SpecificationField, WireframeArtboard[]]
      | ["event", ScreenEvent, WireframeArtboard[]]
  ) => void;
  readOnly: boolean;
  onReview?: (path: string) => void;
  focusPath?: string | null;
  initialPreview?: boolean;
  renderField?: (
    field: SpecificationField,
    update: (value: SpecificationField) => void,
  ) => React.ReactNode;
  renderEvent?: (event: ScreenEvent) => React.ReactNode;
  onChangeField?: (field: SpecificationField) => void;
  designPreview?: {
    showNumbers?: boolean;
    selectedField?: string;
    selectedEvent?: string;
    onField?: (id: string) => void;
    onEvent?: (id: string) => void;
    fitRequest?: number;
  };
  layoutOnly?: boolean;
}) {
  const [focusedArea] = useState(() => readWireframeArea(focusPath));
  const focus = focusPath?.match(
    /^content\/artboards\/([^/]+)\/components\/([^/]+)/,
  );
  const [boardId, setBoardId] = useState(
    focusedArea?.boardId ?? focus?.[1] ?? items[0]?.id,
  );
  const [reviewArea, setReviewArea] = useState<WireframeArea>();
  const [selection, setSelection] = useState(
    () => new Set<string>(focus?.[2] ? [focus[2]] : []),
  );
  const [inspector, setInspector] = useState<
    "appearance" | "field" | "event"
  >();
  const [showNumbers, setShowNumbers] = useState(true);
  const [palette, setPalette] = useState<"parts" | "layers">("parts");
  const paletteId = useId();
  const [narrowPalette, setNarrowPalette] = useState(false);
  const [partSearch, setPartSearch] = useState("");
  const [boardSettings, setBoardSettings] = useState(false);
  const [panMode, setPanMode] = useState(false);
  const pan = useRef<{
    pointer: number;
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const previewViewport = useRef<HTMLDivElement>(null);
  const [template, setTemplate] = useState("blank");
  const [zoom, setZoom] = useState((items[0]?.width ?? 0) >= 1400 ? 0.5 : 1);
  const [large, setLarge] = useState(false);
  const fitPreview = () => {
    const width = previewViewport.current?.clientWidth ?? 0;
    if (width > 24)
      setZoom(Math.min(1, (width - 24) / (items[0]?.width ?? 1024)));
  };
  const previewWidth = items[0]?.width ?? 1024;
  const embeddedPreview = !!designPreview;
  useEffect(() => {
    const viewport = previewViewport.current;
    if (!embeddedPreview || !viewport) return;
    const observer = new ResizeObserver(() => {
      if (viewport.clientWidth > 24)
        setZoom(Math.min(1, (viewport.clientWidth - 24) / previewWidth));
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [embeddedPreview, previewWidth, designPreview?.fitRequest]);
  const {
    preview,
    setPreview,
    previewState,
    setPreviewState,
    previewAudience,
    setPreviewAudience,
    stateNames,
    audiences,
    previewRules,
  } = useWireframePreview(states, initialPreview);
  const [layersOpen, setLayersOpen] = useScreenViewPreference<boolean>(
    projectId ?? 0,
    "wireframe-layers",
    true,
  );
  const [inspectorOpen, setInspectorOpen] = useScreenViewPreference<boolean>(
    projectId ?? 0,
    "wireframe-inspector",
    true,
  );
  const [layersWidth, setLayersWidth] = useScreenViewPreference<number>(
    projectId ?? 0,
    "wireframe-layers-width",
    160,
  );
  const [inspectorWidth, setInspectorWidth] = useScreenViewPreference<number>(
    projectId ?? 0,
    "wireframe-inspector-width",
    310,
  );
  const [offset, setOffset] = useState<{
    x: number;
    y: number;
    ids: Set<string>;
    resize: boolean;
  } | null>(null);
  const [history, setHistory] = useState<{
    past: WireframeArtboard[][];
    future: WireframeArtboard[][];
  }>({ past: [], future: [] });
  const clipboard = useRef<WireframeComponent[]>([]);
  const [drag, setDrag] = useState<{
    x: number;
    y: number;
    ids: Set<string>;
    resize: boolean;
  } | null>(null);
  const board = items.find((item) => item.id === boardId) ?? items[0];
  const sharedBoards = usePinnedScreenLayouts(projectId, sharedLayouts);
  const savedArea =
    focusedArea && focusedArea.boardId === board?.id ? focusedArea : undefined;
  const components = board?.components ?? [];
  const rulesFor = (item: WireframeComponent) =>
    previewRules.filter(
      (rule) =>
        (!rule.field_id || rule.field_id === item.field_id) &&
        (!rule.event_id || rule.event_id === item.event_id),
    );
  const conflictingComponents =
    previewRules.length > 1
      ? components.filter((item) => {
          const rules = rulesFor(item);
          return (["display", "access"] as const).some(
            (key) =>
              new Set(
                rules
                  .map((rule) => rule[key])
                  .filter((value) => value && value !== "unchanged"),
              ).size > 1,
          );
        }).length
      : 0;
  const active = components.find((item) => item.id && selection.has(item.id));
  const field = fields.find((item) => item.id && item.id === active?.field_id);
  const event = events.find((item) => item.id && item.id === active?.event_id);
  const inspectorView =
    inspector ??
    (layoutOnly ? "appearance" : active?.kind === "button" ? "event" : "field");
  const partPlacement = active ? enclosingPart(components, active) : undefined;
  const save = (next: WireframeArtboard[]) => {
    setHistory({ past: [...history.past.slice(-29), items], future: [] });
    onChange(next);
  };
  const updateBoard = (next: WireframeArtboard) =>
    save(items.map((item) => (item.id === next.id ? next : item)));
  const updateComponents = (next: WireframeComponent[]) => {
    if (board) updateBoard({ ...board, components: next });
  };
  const update = (value: WireframeComponent) =>
    updateComponents(
      components.map((item) => (item.id === value.id ? value : item)),
    );
  const undo = (redo = false) => {
    const { past, future } = history;
    const next = redo ? future.at(0) : past.at(-1);
    if (!next) return;
    setHistory(
      redo
        ? { past: [...past, items], future: future.slice(1) }
        : { past: past.slice(0, -1), future: [items, ...future] },
    );
    onChange(next);
  };
  const addBoard = () => {
    const samples: Record<string, Layer[]> = {
      blank: [],
      list: ["heading", "input", "button", "table", "pagination"],
      form: ["heading", "input", "select", "textarea", "button"],
      detail: ["heading", "text", "table", "button"],
      dashboard: ["heading", "chart", "table"],
      login: ["heading", "input", "input", "button"],
    };
    const components = samples[template].map((kind, index) => {
      const item = part(kind, index);
      if (template === "list") {
        const placement = [
          { name: "一覧", x: 64, y: 54, width: 440, height: 72 },
          { name: "検索条件を入力", x: 64, y: 160, width: 420, height: 64 },
          { name: "検索", x: 510, y: 160, width: 130, height: 64 },
          {
            name: "検索結果",
            x: 64,
            y: 276,
            width: 1220,
            height: 390,
            table_rows: [
              ["名称", "区分", "状態"],
              ["サンプル項目", "区分A", "有効"],
              ["サンプル項目", "区分B", "確認中"],
            ],
          },
          { name: "1–2件　‹　1　›", x: 960, y: 680, width: 320, height: 64 },
        ][index];
        return { ...item, ...placement };
      }
      return {
        ...item,
        x: 64,
        y: 56 + index * 112,
        width:
          kind === "table" || kind === "chart"
            ? 900
            : kind === "button"
              ? 160
              : 440,
        height: kind === "table" || kind === "chart" ? 96 : 64,
      };
    });
    const next: WireframeArtboard = {
      id: crypto.randomUUID(),
      name: items.length ? `アートボード ${items.length + 1}` : "Desktop",
      width: 1440,
      height: 900,
      layout: "free",
      components,
    };
    save([...items, next]);
    setBoardId(next.id);
    setZoom(0.5);
    setReviewArea(undefined);
    setSelection(new Set());
  };
  if (!board)
    return readOnly ? (
      <p className="text-sm text-muted-foreground">
        ワイヤーフレームは未作成です。
      </p>
    ) : (
      <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/20 p-3">
        <label className="text-sm font-medium" htmlFor="screen-board-template">
          Desktopを作成
        </label>
        <select
          id="screen-board-template"
          aria-label="ワイヤーフレームテンプレート"
          className={selectStyle}
          value={template}
          onChange={(e) => setTemplate(e.target.value)}
        >
          <option value="blank">白紙</option>
          <option value="list">一覧</option>
          <option value="form">登録・編集</option>
          <option value="detail">詳細</option>
          <option value="dashboard">ダッシュボード</option>
          <option value="login">ログイン</option>
        </select>
        <Button size="sm" onClick={addBoard}>
          アートボード
        </Button>
      </div>
    );
  const add = (kind: Layer, at?: { x: number; y: number }) => {
    const next = { ...part(kind, components.length), ...at };
    updateComponents([...components, next]);
    if (next.id) setSelection(new Set([next.id]));
  };
  const selectedItems = () =>
    components.filter(
      (item) => item.id && selection.has(item.id) && !item.locked,
    );
  const selectionWithParts = () => {
    const selected = selectedItems();
    const roots = new Set(
      selected.flatMap((item) => (item.id && item.part_pin ? [item.id] : [])),
    );
    if (!roots.size) return selected;
    const partLayers = new Set(
      wireframeSubtree(components, roots).map((item) => item.id),
    );
    return components.filter(
      (item) => selected.includes(item) || partLayers.has(item.id),
    );
  };
  const duplicate = (values: WireframeComponent[]) => {
    if (components.length + values.length > 200) return;
    const ids = new Map(values.map((item) => [item.id, crypto.randomUUID()]));
    const created = values.map((item) => ({
      ...item,
      id: ids.get(item.id),
      parent_id:
        ids.get(item.parent_id ?? undefined) ??
        (components.some((entry) => entry.id === item.parent_id)
          ? item.parent_id
          : null),
      x: Math.min(
        10000,
        (item.x ?? 0) + (ids.has(item.parent_id ?? undefined) ? 0 : 16),
      ),
      y: Math.min(
        10000,
        (item.y ?? 0) + (ids.has(item.parent_id ?? undefined) ? 0 : 16),
      ),
      part_pin: item.part_pin
        ? {
            ...item.part_pin,
            layer_ids: Object.fromEntries(
              Object.entries(item.part_pin.layer_ids).flatMap(([key, id]) => {
                const next = ids.get(id);
                return next ? [[key, next]] : [];
              }),
            ),
          }
        : undefined,
    }));
    updateComponents([...components, ...created]);
    setSelection(
      new Set(created.flatMap((item) => (item.id ? [item.id] : []))),
    );
  };
  const remove = () => {
    const removed = new Set(selectionWithParts().map((item) => item.id));
    updateComponents(
      components
        .filter((item) => !removed.has(item.id))
        .map((item) =>
          removed.has(item.parent_id ?? undefined)
            ? { ...item, parent_id: null }
            : item,
        ),
    );
    setSelection(new Set());
  };
  const choose = (id: string, multiple: boolean) => {
    if (!multiple) {
      setSelection(new Set([id]));
      return;
    }
    setSelection((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const begin = (
    event: PointerEvent<HTMLButtonElement>,
    item: WireframeComponent,
    resize = false,
  ) => {
    if (event.button !== 0 || !item.id || item.locked) return;
    event.stopPropagation();
    const ids =
      !resize && selection.has(item.id) ? selection : new Set([item.id]);
    setSelection(ids);
    setDrag({ x: event.clientX, y: event.clientY, ids, resize });
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const start = drag;
    if (!start) return;
    setOffset({
      x: Math.round((event.clientX - start.x) / zoom),
      y: Math.round((event.clientY - start.y) / zoom),
      ids: start.ids,
      resize: start.resize,
    });
  };
  const moved = (
    source: WireframeComponent,
    delta: { x: number; y: number },
    resize: boolean,
  ) =>
    resize
      ? {
          ...source,
          width: Math.max(16, (source.width ?? 160) + delta.x),
          height: Math.max(16, (source.height ?? 40) + delta.y),
        }
      : {
          ...source,
          x: Math.max(0, (source.x ?? 0) + delta.x),
          y: Math.max(0, (source.y ?? 0) + delta.y),
        };
  const end = (event: PointerEvent<HTMLButtonElement>) => {
    const start = drag;
    if (!start) return;
    const delta = {
      x: Math.round((event.clientX - start.x) / zoom / 8) * 8,
      y: Math.round((event.clientY - start.y) / zoom / 8) * 8,
    };
    if (delta.x || delta.y)
      updateComponents(
        components.map((item) =>
          item.id && start.ids.has(item.id) && !item.locked
            ? moved(item, delta, start.resize)
            : item,
        ),
      );
    setDrag(null);
    setOffset(null);
  };
  const render = (
    parentId: string | null,
    layout: Layout,
    layers = components,
    inherited = false,
  ): ReactNode =>
    layers
      .filter((item) => (item.parent_id ?? null) === parentId && !item.hidden)
      .map((item) => {
        const rules = inherited ? [] : rulesFor(item);
        if (rules.some((rule) => rule.display === "hidden")) return null;
        const disabled = rules.some((rule) => rule.access === "disabled");
        const readOnlyInPreview =
          !disabled && rules.some((rule) => rule.access === "read_only");
        const value = rules.findLast(
          (rule) => rule.field_id && rule.value,
        )?.value;
        const note = rules.findLast(
          (rule) => rule.field_id && rule.message,
        )?.message;
        const held = !inherited && offset && item.id && offset.ids.has(item.id);
        const current = held ? moved(item, offset, offset.resize) : item;
        const selected =
          !inherited &&
          (designPreview
            ? !!(
                (item.field_id &&
                  item.field_id === designPreview.selectedField) ||
                (item.event_id && item.event_id === designPreview.selectedEvent)
              )
            : Boolean(item.id && selection.has(item.id)) && !preview);
        const fieldIndex =
          !inherited && item.field_id
            ? fields.findIndex((field) => field.id === item.field_id)
            : -1;
        const title =
          (inherited ? undefined : fields[fieldIndex]?.name) || item.name || "";
        const pick =
          !inherited && item.event_id && designPreview?.onEvent
            ? () => designPreview.onEvent?.(item.event_id!)
            : !inherited && item.field_id && designPreview?.onField
              ? () => designPreview.onField?.(item.field_id!)
              : undefined;
        const style: CSSProperties = {
          width: layout === "grid" ? "auto" : (current.width ?? 160),
          height: current.height ?? 40,
          ...(layout === "free"
            ? {
                position: "absolute",
                left: current.x ?? 0,
                top: current.y ?? 0,
              }
            : {}),
          ...(layout === "grid"
            ? { gridColumn: `span ${current.column_span ?? 1}` }
            : {}),
        };
        const handle = (resize: boolean) => (
          <button
            type="button"
            className={cn(
              "absolute z-10 cursor-grab touch-none select-none rounded bg-slate-100 text-slate-800 [-webkit-user-select:none]",
              resize
                ? "right-0 bottom-0 size-4 cursor-se-resize"
                : "top-0 left-0 size-5",
            )}
            aria-label={`${title}を${resize ? "リサイズ" : "移動"}（矢印キーでも操作）`}
            onPointerDown={(event) => begin(event, item, resize)}
            onPointerMove={move}
            onPointerUp={end}
            onLostPointerCapture={() => {
              setDrag(null);
              setOffset(null);
            }}
            onKeyDown={(event) => {
              const deltas: Record<string, { x: number; y: number }> = {
                ArrowLeft: { x: -8, y: 0 },
                ArrowUp: { x: 0, y: -8 },
                ArrowRight: { x: 8, y: 0 },
                ArrowDown: { x: 0, y: 8 },
              };
              if (!deltas[event.key]) return;
              event.preventDefault();
              update(moved(item, deltas[event.key], resize));
            }}
          >
            {!resize && <GripIcon className="size-4" />}
          </button>
        );
        return (
          <div
            key={item.id}
            role={pick ? "button" : preview || inherited ? undefined : "group"}
            tabIndex={pick ? 0 : undefined}
            aria-label={
              pick
                ? `${title}の仕様を表示`
                : preview || inherited
                  ? undefined
                  : title
            }
            aria-pressed={pick ? selected : undefined}
            aria-disabled={disabled || undefined}
            title={note || (readOnlyInPreview ? "読取専用" : undefined)}
            className={cn(
              "relative shrink-0 border border-transparent text-sm",
              pick &&
                "cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600",
              selected && "border-blue-500",
              disabled && "opacity-45",
              readOnlyInPreview && "outline outline-slate-400/50",
              item.kind === "container" && "border-dashed border-slate-400",
            )}
            style={style}
            onClick={
              pick
                ? (event) => {
                    event.stopPropagation();
                    pick();
                  }
                : inherited || preview
                  ? undefined
                  : (event) => {
                      if (!item.id) return;
                      event.stopPropagation();
                      setInspector(undefined);
                      choose(item.id, event.shiftKey);
                    }
            }
            onKeyDown={
              pick
                ? (event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      event.stopPropagation();
                      pick();
                    }
                  }
                : undefined
            }
          >
            {item.kind === "container" ? (
              <div
                className="h-full w-full"
                style={dimensions(item.layout ?? "free", item)}
              >
                {render(
                  item.id ?? null,
                  item.layout ?? "free",
                  layers,
                  inherited,
                )}
              </div>
            ) : (
              <div className="flex h-full items-center overflow-hidden p-1">
                {componentPreview(item, value || title)}
              </div>
            )}
            {(designPreview?.showNumbers ?? showNumbers) && fieldIndex >= 0 && (
              <span className="pointer-events-none absolute -top-2 -left-2 z-10 rounded-full bg-blue-700 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {String(fieldIndex + 1).padStart(2, "0")}
              </span>
            )}
            {selected && !readOnly && !item.locked && (
              <>
                {layout === "free" && handle(false)}
                {handle(true)}
              </>
            )}
          </div>
        );
      });
  const panel = (
    <section
      className="min-w-0 space-y-3"
      onKeyDown={(event) => {
        if (
          readOnly ||
          preview ||
          (event.target instanceof HTMLElement &&
            ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName))
        )
          return;
        if (
          (event.metaKey || event.ctrlKey) &&
          event.key.toLowerCase() === "z"
        ) {
          event.preventDefault();
          undo(event.shiftKey);
        }
        if (
          (event.metaKey || event.ctrlKey) &&
          event.key.toLowerCase() === "d"
        ) {
          event.preventDefault();
          duplicate(selectionWithParts());
        }
        if (
          (event.metaKey || event.ctrlKey) &&
          event.key.toLowerCase() === "c" &&
          selection.size
        ) {
          event.preventDefault();
          clipboard.current = selectionWithParts();
        }
        if (
          (event.metaKey || event.ctrlKey) &&
          event.key.toLowerCase() === "v" &&
          clipboard.current.length
        ) {
          event.preventDefault();
          duplicate(clipboard.current);
        }
        if (event.key === "Delete" && selection.size) {
          event.preventDefault();
          remove();
        }
      }}
    >
      {designPreview ? (
        designPreview.fitRequest === undefined && (
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={fitPreview}>
              フィット
            </Button>
          </div>
        )
      ) : (
        <div className="flex flex-wrap items-center gap-2 border-b pb-2">
          <select
            className={selectStyle}
            aria-label="アートボード"
            value={board?.id ?? ""}
            onChange={(event) => {
              setBoardId(event.target.value);
              setSelection(new Set());
              setReviewArea(undefined);
            }}
          >
            {!items.length && <option value="">アートボードなし</option>}
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          {!readOnly && (
            <>
              <select
                className={selectStyle}
                aria-label="ワイヤーフレームテンプレート"
                value={template}
                onChange={(event) => setTemplate(event.target.value)}
              >
                <option value="blank">空白</option>
                <option value="list">一覧画面</option>
                <option value="form">登録・編集</option>
                <option value="detail">詳細画面</option>
                <option value="dashboard">ダッシュボード</option>
                <option value="login">ログイン</option>
              </select>
              <Button variant="outline" size="sm" onClick={addBoard}>
                <PlusIcon />
                アートボード
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="元に戻す"
                disabled={!history.past.length}
                onClick={() => undo()}
              >
                <Undo2Icon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="やり直す"
                disabled={!history.future.length}
                onClick={() => undo(true)}
              >
                <Redo2Icon />
              </Button>
              {layoutOnly && (
                <div className="flex items-center rounded-md border px-0.5">
                  <Button
                    size="icon-sm"
                    variant={panMode ? "ghost" : "secondary"}
                    aria-label="選択モード"
                    aria-pressed={!panMode}
                    onClick={() => setPanMode(false)}
                  >
                    <MousePointer2Icon />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant={panMode ? "secondary" : "ghost"}
                    aria-label="パンモード"
                    aria-pressed={panMode}
                    onClick={() => setPanMode(true)}
                  >
                    <HandIcon />
                  </Button>
                </div>
              )}
              <details className="relative">
                <summary className="cursor-pointer rounded px-2 py-1.5 text-xs hover:bg-muted focus-visible:outline-ring">
                  作図の補助操作
                </summary>
                <div className="absolute left-0 z-20 mt-1 grid w-48 gap-1 rounded-md border bg-popover p-2 shadow-md [&_button]:justify-start">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="選択要素を複製"
                    disabled={!active}
                    onClick={() => duplicate(selectionWithParts())}
                  >
                    <CopyIcon />
                    選択要素を複製
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!active}
                    onClick={() => {
                      clipboard.current = selectionWithParts();
                    }}
                  >
                    コピー
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => duplicate(clipboard.current)}
                  >
                    貼り付け
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={selection.size < 2}
                    onClick={() => {
                      const container = part("container");
                      updateComponents([
                        ...components.map((item) =>
                          item.id && selection.has(item.id) && !item.locked
                            ? { ...item, parent_id: container.id }
                            : item,
                        ),
                        container,
                      ]);
                    }}
                  >
                    グループ化
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={selection.size < 2}
                    onClick={() => {
                      if (active)
                        updateComponents(
                          components.map((item) =>
                            item.id && selection.has(item.id) && !item.locked
                              ? { ...item, x: active.x }
                              : item,
                          ),
                        );
                    }}
                  >
                    左揃え
                  </Button>
                  {projectId !== undefined && board && !preview && (
                    <WireframePartDialog
                      key={board.id}
                      projectId={projectId}
                      canRegister={canRegisterParts}
                      placement={
                        partPlacement?.locked ? undefined : partPlacement
                      }
                      selection={() =>
                        wireframePartDefinition(
                          board,
                          wireframeSubtree(
                            components,
                            new Set(
                              selectedItems().flatMap((item) =>
                                item.id ? [item.id] : [],
                              ),
                            ),
                          ),
                        )
                      }
                      revision={() =>
                        partPlacement?.id
                          ? wireframePartDefinition(
                              board,
                              wireframeSubtree(
                                components,
                                new Set([partPlacement.id]),
                              ).filter(
                                (layer) => layer.id !== partPlacement.id,
                              ),
                              partPlacement,
                            )
                          : null
                      }
                      onApply={(part, target) => {
                        const next = applyWireframePart(
                          components,
                          part,
                          target,
                        );
                        if (next.components.length > 200) return false;
                        updateComponents(next.components);
                        setSelection(new Set([next.rootId]));
                        return true;
                      }}
                    />
                  )}
                </div>
              </details>
            </>
          )}
          {board && onReview && (
            <Button
              type="button"
              size="sm"
              variant={reviewArea ? "secondary" : "ghost"}
              aria-pressed={Boolean(reviewArea)}
              onClick={() =>
                setReviewArea((area) =>
                  area ? undefined : { x: 0, y: 0, width: 120, height: 80 },
                )
              }
            >
              指摘する範囲を選択
            </Button>
          )}
          <Button
            variant={preview ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={preview}
            onClick={() => setPreview((value) => !value)}
          >
            プレビュー
          </Button>
          {preview && stateNames.length > 0 && (
            <label className="flex items-center gap-1 text-xs">
              状態
              <select
                className={selectStyle}
                value={previewState}
                onChange={(e) => {
                  setPreviewState(e.target.value);
                  const stateIds = new Set(
                    states
                      .filter((rule) => rule.name === e.target.value)
                      .map((rule) => rule.id),
                  );
                  const stateBoard = items.find(
                    (item) => item.state_id && stateIds.has(item.state_id),
                  );
                  if (stateBoard) setBoardId(stateBoard.id);
                }}
              >
                <option value="">通常</option>
                {stateNames.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          )}
          {preview && audiences.size > 0 && (
            <label className="flex items-center gap-1 text-xs">
              利用者
              <select
                className={selectStyle}
                value={previewAudience}
                onChange={(e) => setPreviewAudience(e.target.value)}
              >
                <option value="">共通</option>
                {[...audiences].map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {conflictingComponents > 0 && (
            <span role="status" className="text-xs text-muted-foreground">
              ルールが競合する部品 {conflictingComponents}件 ·
              非表示・無効・読取専用を優先
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={showNumbers}
            onClick={() => setShowNumbers((value) => !value)}
          >
            項目番号
          </Button>
          {!layoutOnly && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={large ? "専用編集を閉じる" : "専用編集モード"}
              onClick={() => setLarge((value) => !value)}
            >
              <MaximizeIcon />
            </Button>
          )}
          {layoutOnly && board && !readOnly && (
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={boardSettings}
              onClick={() => {
                setSelection(new Set());
                setBoardSettings(!boardSettings);
              }}
            >
              アートボード設定
            </Button>
          )}
          <label className="flex items-center gap-1 text-xs">
            ズーム
            <input
              type="range"
              min={0.3}
              max={1.5}
              step={0.1}
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
            />
            {Math.round(zoom * 100)}%
          </label>
          {layoutOnly && board && layersOpen && !initialPreview && (
            <Button
              type="button"
              size="sm"
              variant={narrowPalette ? "secondary" : "outline"}
              className="xl:hidden"
              aria-controls={paletteId}
              aria-expanded={narrowPalette}
              onClick={() => setNarrowPalette(!narrowPalette)}
            >
              部品・レイヤー
            </Button>
          )}
          {!initialPreview && (
            <details className="relative">
              <summary className="cursor-pointer rounded px-2 py-1.5 text-xs hover:bg-muted">
                ペイン設定
              </summary>
              <div className="absolute top-full right-0 z-20 flex w-60 flex-col gap-2 rounded-md border bg-popover p-3 text-xs shadow-md">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={layersOpen}
                    onChange={(e) => setLayersOpen(e.target.checked)}
                  />
                  レイヤーを表示
                </label>
                {layersOpen && (
                  <label className="grid gap-1">
                    レイヤーの幅
                    <input
                      type="range"
                      min={136}
                      max={280}
                      step={8}
                      value={layersWidth}
                      onChange={(e) => setLayersWidth(Number(e.target.value))}
                    />
                  </label>
                )}
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={inspectorOpen}
                    onChange={(e) => setInspectorOpen(e.target.checked)}
                  />
                  プロパティを表示
                </label>
                {inspectorOpen && (
                  <label className="grid gap-1">
                    プロパティの幅
                    <input
                      type="range"
                      min={224}
                      max={424}
                      step={10}
                      value={inspectorWidth}
                      onChange={(e) =>
                        setInspectorWidth(Number(e.target.value))
                      }
                    />
                  </label>
                )}
              </div>
            </details>
          )}
        </div>
      )}
      {!!sharedLayouts.length && projectId && (
        <ul
          aria-label="適用中の共通レイアウト"
          className="flex flex-wrap gap-x-3 gap-y-1 text-xs"
        >
          {sharedLayouts.map((layout) => (
            <li key={layout.id}>
              <Link
                className="text-primary underline"
                href={`${specificationHref(projectId, layout.target_id)}?tab=history&version=${layout.version}`}
                target="_blank"
                rel="noreferrer"
              >
                {layout.name || `共通レイアウト ${layout.target_id}`} · 版
                {layout.version}
                <span className="sr-only">（新しいタブ）</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {sharedBoards.some((query) => query.isError) && (
        <p className="text-xs text-destructive" role="alert">
          一部の共通レイアウトの参照版を読み込めません。
        </p>
      )}
      {board?.id && reviewArea && onReview && (
        <WireframeAreaFields
          area={reviewArea}
          width={board.width ?? 1024}
          height={board.height ?? 650}
          onChange={setReviewArea}
          onReview={() =>
            onReview(
              `content/artboards/${board.id}/area/${reviewArea.x}/${reviewArea.y}/${reviewArea.width}/${reviewArea.height}`,
            )
          }
        />
      )}
      {board && (
        <div
          className="grid min-w-0 items-start gap-2 xl:grid-cols-[var(--wf-columns)]"
          style={
            {
              "--wf-columns": `${layersOpen && !initialPreview ? `${Math.min(280, Math.max(136, layersWidth))}px ` : ""}minmax(0,1fr)${!preview && inspectorOpen ? ` minmax(0,min(${Math.min(424, Math.max(224, inspectorWidth))}px,30%))` : ""}`,
            } as CSSProperties
          }
        >
          {layersOpen && !initialPreview && (
            <aside
              id={paletteId}
              className={cn(
                "max-h-[40dvh] space-y-2 overflow-auto rounded-md border p-2 xl:max-h-[70dvh]",
                layoutOnly && !narrowPalette && "hidden xl:block",
              )}
            >
              {layoutOnly && !readOnly && !preview && (
                <div className="flex flex-wrap gap-1 border-b pb-1">
                  <Button
                    size="sm"
                    variant={palette === "parts" ? "secondary" : "ghost"}
                    onClick={() => setPalette("parts")}
                  >
                    部品
                  </Button>
                  <Button
                    size="sm"
                    variant={palette === "layers" ? "secondary" : "ghost"}
                    onClick={() => setPalette("layers")}
                  >
                    レイヤー
                  </Button>
                </div>
              )}
              {!readOnly &&
                !preview &&
                (!layoutOnly || palette === "parts") && (
                  <div
                    className="grid grid-cols-1 gap-0.5"
                    aria-label="コンポーネントパレット"
                  >
                    <Input
                      className="h-8"
                      placeholder="部品を検索"
                      aria-label="部品を検索"
                      value={partSearch}
                      onChange={(event) => setPartSearch(event.target.value)}
                    />
                    {(Object.entries(componentLabels) as [Layer, string][]).map(
                      ([kind, name]) =>
                        name.includes(partSearch.trim()) && (
                          <Button
                            key={kind}
                            size="sm"
                            variant="ghost"
                            className="h-auto min-h-8 min-w-0 justify-start px-1 text-left text-xs whitespace-normal"
                            draggable
                            onDragStart={(event) =>
                              event.dataTransfer.setData(
                                "application/x-syncnesto-wireframe-component",
                                kind,
                              )
                            }
                            onClick={() => add(kind)}
                          >
                            <PlusIcon className="size-3 text-muted-foreground" />
                            {name}
                          </Button>
                        ),
                    )}
                  </div>
                )}
              {(!layoutOnly || palette === "layers" || preview) && (
                <>
                  <h4 className="border-b py-1 text-sm font-semibold">
                    レイヤー
                  </h4>
                  <ul className="space-y-1">
                    {components.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className={cn(
                            "w-full truncate rounded p-1 text-left text-xs hover:bg-muted",
                            item.id &&
                              selection.has(item.id) &&
                              "bg-primary/10",
                          )}
                          style={{
                            paddingInlineStart: item.parent_id ? 14 : 4,
                          }}
                          onClick={(event) => {
                            setInspector(undefined);
                            if (item.id) choose(item.id, event.shiftKey);
                          }}
                        >
                          {item.name}
                          {item.part_pin
                            ? ` · 版 ${item.part_pin.version}`
                            : ""}
                          {item.locked ? " · ロック" : ""}
                          {item.hidden ? " · 非表示" : ""}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {!readOnly && !preview && !!fields.length && (
                <details className="border-t pt-2 text-xs">
                  <summary className="cursor-pointer font-medium">
                    既存項目を配置
                  </summary>
                  <ul className="mt-1">
                    {fields.map(
                      (field) =>
                        field.id && (
                          <li key={field.id}>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="w-full justify-start"
                              onClick={() => {
                                const next = {
                                  ...part(
                                    field.category === "action"
                                      ? "button"
                                      : field.category === "select"
                                        ? "select"
                                        : field.category === "input"
                                          ? "input"
                                          : "text",
                                    components.length,
                                  ),
                                  name: field.name,
                                  field_id: field.id,
                                  event_id: events.find(
                                    (event) => event.field_id === field.id,
                                  )?.id,
                                };
                                updateComponents([...components, next]);
                                if (next.id) setSelection(new Set([next.id]));
                              }}
                            >
                              {field.name}
                            </Button>
                          </li>
                        ),
                    )}
                  </ul>
                </details>
              )}
            </aside>
          )}
          <div
            ref={designPreview ? previewViewport : undefined}
            tabIndex={0}
            aria-label="ワイヤーフレームキャンバス"
            className={cn(
              "max-h-[70dvh] min-w-0 overflow-auto rounded-md border bg-muted p-3",
              !designPreview && "min-h-80",
              panMode && "cursor-grab touch-none active:cursor-grabbing",
            )}
            onPointerDownCapture={(event) => {
              if (!panMode || event.button !== 0) return;
              event.stopPropagation();
              const viewport = event.currentTarget;
              pan.current = {
                pointer: event.pointerId,
                x: event.clientX,
                y: event.clientY,
                left: viewport.scrollLeft,
                top: viewport.scrollTop,
              };
              viewport.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              const origin = pan.current;
              if (origin?.pointer !== event.pointerId) return;
              event.currentTarget.scrollTo(
                origin.left + origin.x - event.clientX,
                origin.top + origin.y - event.clientY,
              );
            }}
            onLostPointerCapture={() => {
              pan.current = null;
            }}
            onClickCapture={(event) => {
              if (panMode) event.stopPropagation();
            }}
            onDragOver={(event) => {
              if (!readOnly && !preview) event.preventDefault();
            }}
            onDrop={(event) => {
              if (readOnly || preview) return;
              event.preventDefault();
              const kind = event.dataTransfer.getData(
                "application/x-syncnesto-wireframe-component",
              ) as Layer;
              if (!Object.hasOwn(componentLabels, kind)) return;
              const area = event.currentTarget.getBoundingClientRect();
              add(kind, {
                x: Math.max(
                  0,
                  Math.round(
                    (event.clientX -
                      area.left +
                      event.currentTarget.scrollLeft -
                      12) /
                      zoom,
                  ),
                ),
                y: Math.max(
                  0,
                  Math.round(
                    (event.clientY -
                      area.top +
                      event.currentTarget.scrollTop -
                      12) /
                      zoom,
                  ),
                ),
              });
            }}
          >
            <div
              className="relative"
              style={{
                width: (board.width ?? 1024) * zoom,
                height: (board.height ?? 650) * zoom,
              }}
            >
              <div
                className="absolute origin-top-left overflow-hidden bg-white text-slate-900 shadow-sm"
                style={{
                  ...dimensions(board.layout ?? "free"),
                  width: board.width ?? 1024,
                  height: board.height ?? 650,
                  transform: `scale(${zoom})`,
                }}
              >
                {sharedLayouts.map((shared, index) => {
                  const choices = sharedBoards[index]?.data;
                  const base = choices && sharedBoardFor(choices, board);
                  if (!base) return null;
                  const hidden = new Set(shared.hidden_component_ids);
                  const layers = (base.components ?? []).filter(
                    (layer) => !layer.id || !hidden.has(layer.id),
                  );
                  return (
                    <div
                      key={shared.id}
                      role="group"
                      aria-label={`共通レイアウト ${shared.name || shared.target_id} 版${shared.version}`}
                      className="pointer-events-none absolute inset-0 isolate"
                      style={{
                        ...dimensions(base.layout ?? "free"),
                        position: "absolute",
                      }}
                    >
                      {render(null, base.layout ?? "free", layers, true)}
                    </div>
                  );
                })}
                {render(null, board.layout ?? "free")}
                {(reviewArea || savedArea) && (
                  <WireframeReviewArea
                    area={reviewArea ?? savedArea}
                    selecting={Boolean(reviewArea)}
                    onChange={setReviewArea}
                    width={board.width ?? 1024}
                    height={board.height ?? 650}
                  />
                )}
              </div>
            </div>
          </div>
          {!preview &&
            inspectorOpen &&
            (!layoutOnly || !!active || boardSettings) && (
              <aside className="max-h-[70dvh] space-y-2 overflow-auto rounded-md border p-2 text-xs">
                <h4 className="text-sm font-semibold">
                  {active ? "要素プロパティ" : "アートボード設定"}
                </h4>
                {active ? (
                  <>
                    <div
                      className="flex flex-wrap gap-1 border-b pb-2"
                      aria-label="選択要素の設計"
                    >
                      {(
                        [
                          ["appearance", "外観"],
                          ["field", "仕様"],
                          ["event", "操作"],
                        ] as const
                      ).map(([value, label]) => (
                        <Button
                          key={value}
                          size="sm"
                          variant={
                            inspectorView === value ? "secondary" : "ghost"
                          }
                          aria-pressed={inspectorView === value}
                          onClick={() => setInspector(value)}
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                    {inspectorView === "appearance" && (
                      <>
                        {partPlacement?.part_pin && (
                          <p className="rounded-md bg-muted px-2 py-1 font-medium">
                            共通部品 {partPlacement.name} · 配置版{" "}
                            {partPlacement.part_pin.version}
                          </p>
                        )}
                        <Input
                          aria-label="要素の名前"
                          value={active.name ?? ""}
                          readOnly={readOnly || active.locked}
                          onChange={(event) =>
                            update({ ...active, name: event.target.value })
                          }
                        />
                        <div className="grid grid-cols-2 gap-1">
                          {(
                            [
                              "x",
                              "y",
                              "width",
                              "height",
                              "gap",
                              "padding",
                              "columns",
                              "column_span",
                            ] as const
                          ).map((key) => (
                            <label key={key} className="space-y-1">
                              {
                                {
                                  x: "X",
                                  y: "Y",
                                  width: "幅",
                                  height: "高さ",
                                  gap: "間隔",
                                  padding: "余白",
                                  columns: "列数",
                                  column_span: "列の占有数",
                                }[key]
                              }
                              <Input
                                type="number"
                                readOnly={readOnly || active.locked}
                                value={active[key] ?? ""}
                                min={0}
                                onChange={(event) =>
                                  update({
                                    ...active,
                                    [key]: Number(event.target.value),
                                  })
                                }
                              />
                            </label>
                          ))}
                        </div>
                        {active.kind === "container" && (
                          <label className="flex flex-col gap-1">
                            レイアウト
                            <select
                              className={selectStyle}
                              disabled={readOnly}
                              value={active.layout ?? "free"}
                              onChange={(event) =>
                                update({
                                  ...active,
                                  layout: event.target.value as Layout,
                                })
                              }
                            >
                              {Object.entries(layouts).map(([key, value]) => (
                                <option value={key} key={key}>
                                  {value}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <label className="flex flex-col gap-1">
                          コンテナ
                          <select
                            className={selectStyle}
                            disabled={readOnly}
                            value={active.parent_id ?? ""}
                            onChange={(event) =>
                              update({
                                ...active,
                                parent_id: event.target.value || null,
                              })
                            }
                          >
                            <option value="">アートボード直下</option>
                            {components
                              .filter(
                                (item) =>
                                  item.kind === "container" &&
                                  item.id !== active.id,
                              )
                              .map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.name}
                                </option>
                              ))}
                          </select>
                        </label>
                      </>
                    )}
                    {inspectorView === "field" && (
                      <>
                        <label className="flex flex-col gap-1">
                          関連項目
                          <select
                            className={selectStyle}
                            disabled={readOnly}
                            value={active.field_id ?? ""}
                            onChange={(event) =>
                              update({
                                ...active,
                                field_id: event.target.value || null,
                              })
                            }
                          >
                            <option value="">なし</option>
                            {fields.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        {!readOnly && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              const item: SpecificationField = {
                                id: crypto.randomUUID(),
                                name: active.name,
                                location:
                                  active.kind === "button"
                                    ? "action"
                                    : "display",
                                category:
                                  active.kind === "button"
                                    ? "action"
                                    : active.kind === "table"
                                      ? "list"
                                      : [
                                            "select",
                                            "checkbox",
                                            "radio",
                                          ].includes(active.kind ?? "")
                                        ? "select"
                                        : [
                                              "input",
                                              "number",
                                              "textarea",
                                              "date",
                                              "file",
                                            ].includes(active.kind ?? "")
                                          ? "input"
                                          : "display",
                              };
                              onCreateReference(
                                "field",
                                item,
                                items.map((value) =>
                                  value.id === board.id
                                    ? {
                                        ...board,
                                        components: components.map(
                                          (component) =>
                                            component.id === active.id
                                              ? { ...active, field_id: item.id }
                                              : component,
                                        ),
                                      }
                                    : value,
                                ),
                              );
                            }}
                          >
                            項目を作って関連付け
                          </Button>
                        )}
                        {field &&
                          onChangeField &&
                          renderField?.(field, onChangeField)}
                      </>
                    )}
                    {inspectorView === "event" && (
                      <>
                        <label className="flex flex-col gap-1">
                          関連イベント
                          <select
                            className={selectStyle}
                            disabled={readOnly}
                            value={active.event_id ?? ""}
                            onChange={(event) =>
                              update({
                                ...active,
                                event_id: event.target.value || null,
                              })
                            }
                          >
                            <option value="">なし</option>
                            {events.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        {!readOnly && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              const item: ScreenEvent = {
                                id: crypto.randomUUID(),
                                name: active.name,
                                trigger: "クリック",
                                field_id: active.field_id,
                              };
                              onCreateReference(
                                "event",
                                item,
                                items.map((value) =>
                                  value.id === board.id
                                    ? {
                                        ...board,
                                        components: components.map(
                                          (component) =>
                                            component.id === active.id
                                              ? { ...active, event_id: item.id }
                                              : component,
                                        ),
                                      }
                                    : value,
                                ),
                              );
                            }}
                          >
                            イベントを作って関連付け
                          </Button>
                        )}
                        {event ? (
                          renderEvent?.(event)
                        ) : (
                          <p className="text-muted-foreground">
                            {active.kind === "button"
                              ? "操作未定義"
                              : "関連する操作はありません。"}
                          </p>
                        )}
                      </>
                    )}
                    {inspectorView === "appearance" &&
                      active.kind === "table" && (
                        <label className="flex flex-col gap-1">
                          テーブルのサンプル（TSV）
                          <textarea
                            className="rounded border p-1"
                            readOnly={readOnly}
                            value={
                              active.table_rows
                                ?.map((row) => row.join("\t"))
                                .join("\n") ?? ""
                            }
                            onChange={(event) =>
                              update({
                                ...active,
                                table_rows: event.target.value
                                  .split("\n")
                                  .map((row) => row.split("\t")),
                              })
                            }
                          />
                        </label>
                      )}
                    {inspectorView === "appearance" && !readOnly && (
                      <>
                        <label className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={active.hidden ?? false}
                            onChange={(event) =>
                              update({
                                ...active,
                                hidden: event.target.checked,
                              })
                            }
                          />
                          非表示
                        </label>
                        <label className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={active.locked ?? false}
                            onChange={(event) =>
                              update({
                                ...active,
                                locked: event.target.checked,
                              })
                            }
                          />
                          ロック
                        </label>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={active.locked}
                          onClick={() =>
                            updateComponents([
                              ...components.filter(
                                (item) => item.id !== active.id,
                              ),
                              active,
                            ])
                          }
                        >
                          前面へ
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={active.locked}
                          onClick={remove}
                        >
                          削除
                        </Button>
                      </>
                    )}
                    {onReview && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          onReview(
                            `content/artboards/${board.id}/components/${active.id}/name`,
                          )
                        }
                      >
                        要素に指摘
                      </Button>
                    )}
                  </>
                ) : (
                  <>
                    <Input
                      aria-label="アートボード名"
                      readOnly={readOnly}
                      value={board.name ?? ""}
                      onChange={(event) =>
                        updateBoard({ ...board, name: event.target.value })
                      }
                    />
                    <div className="grid grid-cols-2 gap-2">
                      {(["width", "height"] as const).map((key) => (
                        <label key={key}>
                          {key === "width" ? "幅" : "高さ"}
                          <Input
                            type="number"
                            min={240}
                            max={3840}
                            readOnly={readOnly}
                            value={board[key] ?? 650}
                            onChange={(event) =>
                              updateBoard({
                                ...board,
                                [key]: Number(event.target.value),
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <select
                      className={selectStyle}
                      aria-label="アートボードのレイアウト"
                      disabled={readOnly}
                      value={board.layout ?? "free"}
                      onChange={(event) =>
                        updateBoard({
                          ...board,
                          layout: event.target.value as Layout,
                        })
                      }
                    >
                      {Object.entries(layouts).map(([key, value]) => (
                        <option value={key} key={key}>
                          {value}
                        </option>
                      ))}
                    </select>
                    <select
                      className={selectStyle}
                      aria-label="アートボードの状態"
                      disabled={readOnly}
                      value={board.state_id ?? ""}
                      onChange={(event) =>
                        updateBoard({
                          ...board,
                          state_id: event.target.value || null,
                        })
                      }
                    >
                      <option value="">共通状態</option>
                      {states.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                    {!readOnly && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          save(items.filter((item) => item.id !== board.id));
                          setBoardId(undefined);
                          setReviewArea(undefined);
                        }}
                      >
                        アートボードを削除
                      </Button>
                    )}
                  </>
                )}
              </aside>
            )}
        </div>
      )}
    </section>
  );
  return large ? (
    <div
      role="dialog"
      aria-label="ワイヤーフレーム専用編集"
      className="fixed inset-0 z-50 overflow-auto bg-background p-4"
    >
      {panel}
    </div>
  ) : (
    panel
  );
}

function useWireframePreview(states: ScreenState[], initialPreview: boolean) {
  const [preview, setPreview] = useState(initialPreview);
  const [previewState, setPreviewState] = useState("");
  const [previewAudience, setPreviewAudience] = useState("");
  const { stateNames, audiences, previewRules } = wireframePreview(
    states,
    preview,
    previewState,
    previewAudience,
  );

  return {
    preview,
    setPreview,
    previewState,
    setPreviewState,
    previewAudience,
    setPreviewAudience,
    stateNames,
    audiences,
    previewRules,
  };
}

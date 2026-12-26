"use client";

import { canvasExtent } from "@/features/specifications/lib/design-view";
import Link from "next/link";
import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  AppWindowIcon,
  ArrowRightIcon,
  GripIcon,
  HandIcon,
  MousePointer2Icon,
  LayoutGridIcon,
  Undo2Icon,
  MaximizeIcon,
  MinusIcon,
  PlusIcon,
  ScanIcon,
} from "lucide-react";
import { useDiagramViewport } from "./use-diagram-viewport";
import {
  fitPadding,
  maximumZoom,
  minimumZoom,
} from "../../lib/screen-viewport";
import { Button } from "@/components/ui/button";
import {
  GridContextMenu,
  GridContextMenuItem,
} from "@/components/shared/grids/grid-context-menu";
import { MarkdownImage } from "@/components/shared/forms/markdown-image";
import {
  MutationFeedback,
  type MutationState,
} from "@/components/shared/forms/mutation-feedback";
import { bodyImagePrefix } from "@/lib/markdown-body-images";
import { cn } from "@/lib/utils";
import type {
  DesignEdge,
  DesignNode,
  PlacementInput,
} from "@/lib/api/generated/model";
import { specificationCode, specificationHref } from "../../lib/specification";
import { screenKinds } from "../../lib/workspace";
import {
  DesignDiagramToolbar,
  DiagramFocusAction,
} from "./design-diagram-toolbar";
import { DiagramAction } from "./diagram-action";
import { useScreenViewPreference } from "../../lib/screen-view-preference";
import {
  addBends,
  crossingPath,
  layoutScreenDiagram,
  moveSegment,
  orthogonalPreview,
  pathSegments,
  polylinePath,
  removeBends,
  routeConnection,
  type ManualRoute,
  type Port,
  type RouteSegment,
} from "../../lib/orthogonal-route";
import {
  legalScreenMove,
  placeScreenLabels,
  resolveScreenPositions,
  screenNodeWidth,
  type Size,
} from "../../lib/screen-diagram-geometry";

type Position = { x: number; y: number };
type DiagramNode = Pick<
  DesignNode,
  | "id"
  | "kind"
  | "title"
  | "identifier"
  | "version"
  | "placement"
  | "field_labels"
  | "column_count"
  | "foreign_key_count"
  | "thumbnail"
  | "thumbnail_html"
  | "thumbnail_image_id"
  | "subtype"
>;
const nodeWidth = screenNodeWidth;
const nodeHeight = 96;
const step = 12;
const edgeKey = (edge: DesignEdge) => `${edge.source_id}:${edge.id}`;

function defaultPosition(index: number): Position {
  return { x: 36 + (index % 3) * 294, y: 40 + Math.floor(index / 3) * 194 };
}

function databaseGrid(
  nodes: DiagramNode[],
  sizes: Map<number, Size>,
  aspect: number,
) {
  const width =
    Math.max(
      nodeWidth,
      ...nodes.map((node) => sizes.get(node.id)?.width ?? 0),
    ) + 92;
  const height =
    Math.max(
      nodeHeight,
      ...nodes.map((node) => sizes.get(node.id)?.height ?? 0),
    ) + 75;
  const columns = Math.max(
    1,
    Math.min(
      nodes.length,
      Math.round(
        Math.sqrt((nodes.length * Math.max(0.4, aspect) * height) / width),
      ),
    ),
  );
  return new Map(
    nodes.map((node, index) => [
      node.id,
      {
        x: 40 + (index % columns) * width,
        y: 40 + Math.floor(index / columns) * height,
      },
    ]),
  );
}

function shifted(positions: Map<number, Position>, x: number, y: number) {
  return new Map(
    [...positions].map(([id, start]) => [
      id,
      { x: Math.max(0, start.x + x), y: Math.max(0, start.y + y) },
    ]),
  );
}

export function DesignCanvas({
  projectId,
  nodes,
  edges,
  selected,
  onSelect,
  onEdge,
  onConnect,
  onPlace,
  onAdd,
  canEdit,
  busy,
  saveNotice,
  referenceIds,
  logical,
  historical = false,
  selectedEdge,
  onRoute,
  screenDiagram = false,
  vertical = false,
  onOpen,
  onActivate,
  previewNodes = false,
  databaseNeighborhood = false,
  databaseWorkspace = false,
  databaseControls,
  focusMode,
  onCaptureWorkspaceViewport,
  getDatabaseDetailHref,
  onClearSelection,
  inspectorOpen = false,
  viewScope = "fixed",
  editor,
}: {
  projectId: number;
  nodes: DiagramNode[];
  edges: DesignEdge[];
  selected: Set<number>;
  onSelect: (id: number, multiple: boolean) => void;
  onEdge: (edge: DesignEdge) => void;
  onConnect?: (sourceId: number, targetId?: number) => void;
  onPlace: (positions: PlacementInput[]) => void | Promise<unknown>;
  onAdd?: (position?: Position) => void;
  canEdit: boolean;
  busy: boolean;
  saveNotice?: {
    state: MutationState;
    verifying: boolean;
    onVerify?: () => Promise<{
      applyWasConfirmed: boolean;
      kind: "placement" | "route";
    } | null>;
  };
  referenceIds: Set<number>;
  logical: boolean;
  historical?: boolean;
  selectedEdge?: DesignEdge;
  onRoute?: (edge: DesignEdge, route: ManualRoute | null) => Promise<unknown>;
  screenDiagram?: boolean;
  vertical?: boolean;
  onOpen?: (id: number) => void;
  onActivate?: (id: number) => boolean;
  previewNodes?: boolean;
  viewScope?: string;
  databaseNeighborhood?: boolean;
  databaseWorkspace?: boolean;
  databaseControls?: {
    context: ReactNode;
    filters: ReactNode;
    inspector?: ReactNode;
  };
  focusMode?: { active: boolean; onToggle: () => void };
  onCaptureWorkspaceViewport?: (capture: (() => () => void) | null) => void;
  getDatabaseDetailHref?: (id: number) => string;
  onClearSelection?: () => void;
  inspectorOpen?: boolean;
  editor?: {
    mode: "select" | "pan" | "connect";
    trackpad: boolean;
    labels: boolean;
    minimap: boolean;
    focus: { id: number; token: number } | null;
    edgeFocus?: boolean;
    draftConnection?: { sourceId: number; targetId?: number };
    routeHost: HTMLElement | null;
    arrangementHost: HTMLElement | null;
    onClear: () => void;
    onRouteDirty: (dirty: boolean) => void;
    onRouteOpen?: (open: boolean) => void;
    onCaptureViewport?: (capture: (() => () => void) | null) => void;
    onVisibleEdges: (keys: Set<string>) => void;
    onCancelConnect: (callback: (() => boolean) | null) => void;
    onCancelRoute: (callback: (() => void) | null) => void;
  };
}) {
  const markerId = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const isEditor = Boolean(editor);
  const canSaveDiagram = !saveNotice?.onVerify;
  const sharedViewport = isEditor || databaseWorkspace;
  const [databaseMode, setDatabaseMode] = useState<"select" | "pan">("select");
  const viewportMode = editor?.mode ?? databaseMode;
  const heldSpace = useRef(false);
  const spacePanned = useRef(false);
  const clickSource = useRef<number>(null);
  const suppressClick = useRef(false);
  const editorPan = useRef<{
    id: number;
    x: number;
    y: number;
    start: Position;
    moved: boolean;
  }>(null);
  const drag = useRef<{
    x: number;
    y: number;
    positions: Map<number, Position>;
    pointer: number;
  } | null>(null);
  const pan = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const connectionDrag = useRef<{
    pointer: number;
    sourceId: number;
    x: number;
    y: number;
  } | null>(null);
  const [connection, setConnection] = useState<
    (Position & { sourceId: number; targetId?: number }) | null
  >(null);
  const { legacyZoom, setZoom, setSavedScroll, releaseScroll } =
    useCanvasViewport(
      projectId,
      sharedViewport,
      historical,
      viewScope,
      screenDiagram,
      viewport,
    );
  const [routeDraft, setRouteDraft] = useState<{
    key: string;
    route: ManualRoute;
  }>();
  const [routeError, setRouteError] = useState<string>();
  const [layoutError, setLayoutError] = useState<string>();
  const [routeUndo, setRouteUndo] = useState<{
    key: string;
    before: ManualRoute | null;
    after: ManualRoute | null;
    state: "before" | "after";
  }>();
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [routePreview, setRoutePreview] = useState<{
    key: string;
    route: ManualRoute;
  }>();
  const [previousLayout, setPreviousLayout] = useState<Map<number, Position>>();
  const [arrangement, setArrangement] = useState<{
    before: Map<number, Position>;
    preview: Map<number, Position>;
  }>();
  const arrangementSaving = useRef(false);
  const failedLayoutUndo = useRef(false);
  const [fitCenter, setFitCenter] = useState<Position>();
  const [fitOffset, setFitOffset] = useState<Position>({ x: 0, y: 0 });
  const fitRequest = useRef<number>(0);
  const storedOffset = useRef<Position>({ x: 0, y: 0 });
  useEffect(() => () => cancelAnimationFrame(fitRequest.current), []);
  const routeDrag = useRef<{
    index: number;
    route: ManualRoute;
    origin: number;
    vertical: boolean;
    coordinate: number;
  }>(null);
  const [offset, setOffset] = useState<
    (Position & { ids: Map<number, Position> }) | null
  >(null);
  const [measured, setMeasured] = useState<Map<number, Size>>(() => new Map());
  const [textSizes, setTextSizes] = useState<Map<string, Size>>(
    () => new Map(),
  );
  useLayoutEffect(() => {
    const element = stage.current;
    if (!screenDiagram || !element) return;
    const context = document.createElement("canvas").getContext("2d");
    if (!context) return;
    const measure = () => {
      context.font = `11px ${getComputedStyle(element).fontFamily}`;
      const sizes = new Map(
        [...new Set(edges.map((edge) => edge.name))].map((label) => {
          const bounds = context.measureText(label);
          return [
            label,
            {
              width: Math.ceil(bounds.width) + 8,
              height: Math.max(
                18,
                Math.ceil(
                  bounds.actualBoundingBoxAscent +
                    bounds.actualBoundingBoxDescent,
                ) + 8,
              ),
            },
          ] as const;
        }),
      );
      setTextSizes((previous) =>
        previous.size === sizes.size &&
        [...sizes].every(([label, size]) => {
          const before = previous.get(label);
          return before?.width === size.width && before.height === size.height;
        })
          ? previous
          : sizes,
      );
    };
    measure();
    document.fonts.addEventListener("loadingdone", measure);
    return () => document.fonts.removeEventListener("loadingdone", measure);
  }, [edges, screenDiagram]);
  useLayoutEffect(() => {
    if (!screenDiagram || !stage.current) return;
    const targets = [
      ...stage.current.querySelectorAll<HTMLElement>("[data-screen-node-id]"),
    ];
    const report = () => {
      const next = new Map(
        targets.map((element) => [
          Number(element.dataset.screenNodeId),
          { width: element.offsetWidth, height: element.offsetHeight },
        ]),
      );
      setMeasured((previous) =>
        previous.size === next.size &&
        [...next].every(([id, size]) => {
          const old = previous.get(id);
          return size.width === old?.width && size.height === old.height;
        })
          ? previous
          : next,
      );
    };
    report();
    const observer = new ResizeObserver(report);
    targets.forEach((element) =>
      observer.observe(element, { box: "border-box" }),
    );
    return () => observer.disconnect();
  }, [nodes, screenDiagram, previewNodes]);
  const sizes = useMemo(
    () =>
      new Map(
        nodes.map((node) => [
          node.id,
          {
            width: measured.get(node.id)?.width || nodeWidth,
            height: Math.max(
              previewNodes && node.id > 0 ? 108 : nodeHeight,
              measured.get(node.id)?.height ?? 0,
            ),
          },
        ]),
      ),
    [measured, nodes, previewNodes],
  );
  const defaults = useMemo(
    () =>
      screenDiagram
        ? layoutScreenDiagram(
            nodes.map((node) => node.id),
            edges,
            vertical,
            sizes,
          )
        : undefined,
    [nodes, edges, vertical, screenDiagram, sizes],
  );
  const resolved = useMemo(
    () =>
      defaults
        ? resolveScreenPositions(
            sizes,
            defaults,
            new Map(
              nodes.flatMap((node) =>
                node.placement ? [[node.id, node.placement]] : [],
              ),
            ),
            vertical,
          )
        : undefined,
    [defaults, nodes, sizes, vertical],
  );
  const databaseDefaults = useMemo(
    () => (screenDiagram ? undefined : databaseGrid(nodes, sizes, 1.65)),
    [nodes, screenDiagram, sizes],
  );
  const positions = useMemo(
    () =>
      resolved?.placed ??
      new Map(
        nodes.map((node, index) => [
          node.id,
          {
            ...sizes.get(node.id)!,
            ...(node.placement ??
              databaseDefaults?.get(node.id) ??
              defaultPosition(index)),
          },
        ]),
      ),
    [resolved, nodes, sizes, databaseDefaults],
  );
  const detailHref = (node: DiagramNode) => {
    const href = specificationHref(projectId, node.id);
    return historical
      ? `${href}?tab=history&version=${node.version}`
      : (getDatabaseDetailHref?.(node.id) ?? href);
  };
  function openNode(node: DiagramNode) {
    if (editor && editor.mode !== "select") return;
    if (onOpen) onOpen(node.id);
    else window.location.assign(detailHref(node));
  }
  const selectedNode =
    selected.size === 1 && nodes.find((node) => selected.has(node.id));
  const point = useCallback(
    (id: number): Position => {
      const start =
        arrangement?.preview.get(id) ?? positions.get(id) ?? defaultPosition(0);
      return offset?.ids.has(id)
        ? {
            x: Math.max(0, start.x + offset.x),
            y: Math.max(0, start.y + offset.y),
          }
        : start;
    },
    [offset, positions, arrangement],
  );
  const { width, height } = canvasExtent(nodes, point, sizes);
  const placementInputs = (entries: Iterable<[number, Position]>) => {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    return Array.from(entries, ([specification_id, { x, y }]) => ({
      x,
      y,
      specification_id,
      version: byId.get(specification_id)?.placement?.version ?? 0,
    }));
  };
  const save = (entries: Iterable<[number, Position]>) => {
    if (!canSaveDiagram) return;
    const values = placementInputs(entries);
    if (values.length)
      void Promise.resolve(onPlace(values)).catch(() =>
        setLayoutError("配置を保存できませんでした。"),
      );
  };
  async function saveArrangement(undo = false) {
    const target = undo ? previousLayout : arrangement?.preview;
    if (!canSaveDiagram || !target?.size || arrangementSaving.current) return;
    arrangementSaving.current = true;
    failedLayoutUndo.current = false;
    setLayoutError(undefined);
    try {
      await onPlace(placementInputs(target));
      if (undo) setPreviousLayout(undefined);
      else {
        setPreviousLayout(arrangement?.before);
        setArrangement(undefined);
      }
    } catch {
      failedLayoutUndo.current = undo;
      setLayoutError(
        "配置を保存できませんでした。表示を確認して再試行してください。",
      );
    } finally {
      arrangementSaving.current = false;
    }
  }
  function start(event: PointerEvent<HTMLButtonElement>, node: DiagramNode) {
    if (
      event.button !== 0 ||
      busy ||
      !canSaveDiagram ||
      arrangement ||
      !canEdit ||
      referenceIds.has(node.id)
    )
      return;
    event.stopPropagation();
    setLayoutError(undefined);
    const ids = selected.has(node.id) ? selected : new Set([node.id]);
    if (!selected.has(node.id)) onSelect(node.id, false);
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      pointer: event.pointerId,
      positions: new Map(
        Array.from(ids)
          .filter((id) => !referenceIds.has(id) && positions.has(id))
          .map((id) => [id, positions.get(id)!]),
      ),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (current?.pointer !== event.pointerId) return;
    const x = Math.round((event.clientX - current.x) / zoom);
    const y = Math.round((event.clientY - current.y) / zoom);
    if (
      !screenDiagram ||
      legalScreenMove(positions, shifted(current.positions, x, y))
    ) {
      setOffset({ x, y, ids: current.positions });
    }
  }
  function finish(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (current?.pointer !== event.pointerId) return;
    const x = Math.round((event.clientX - current.x) / zoom / step) * step;
    const y = Math.round((event.clientY - current.y) / zoom / step) * step;
    const next = shifted(current.positions, x, y);
    if (x || y) {
      if (isEditor) suppressClick.current = true;
      if (!screenDiagram || legalScreenMove(positions, next)) save(next);
      else
        setLayoutError(
          "画面が重なるため移動しませんでした。空いている位置へ移動してください。",
        );
    }
    drag.current = null;
    setOffset(null);
  }
  function keyMove(event: KeyboardEvent<HTMLButtonElement>, node: DiagramNode) {
    const movement: Record<string, Position> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const delta = movement[event.key];
    if (!delta || busy || arrangement) return;
    event.preventDefault();
    const previous = point(node.id);
    const next = shifted(new Map([[node.id, previous]]), delta.x, delta.y);
    if (!screenDiagram || legalScreenMove(positions, next)) {
      setLayoutError(undefined);
      save(next);
    } else setLayoutError("隣の画面と重なるため移動できません。");
  }
  function connectionTarget(clientX: number, clientY: number) {
    const node = document
      .elementFromPoint(clientX, clientY)
      ?.closest<HTMLElement>("[data-design-node-id]");
    return node && stage.current?.contains(node)
      ? Number(node.dataset.designNodeId)
      : undefined;
  }
  function clearConnection() {
    connectionDrag.current = null;
    clickSource.current = null;
    setConnection(null);
  }
  function updateConnection(event: PointerEvent<HTMLButtonElement>) {
    const drag = connectionDrag.current;
    const rect = stage.current?.getBoundingClientRect();
    if (!drag || drag.pointer !== event.pointerId || !rect) return;
    setConnection({
      sourceId: drag.sourceId,
      targetId: connectionTarget(event.clientX, event.clientY),
      x: (event.clientX - rect.left) / zoom,
      y: (event.clientY - rect.top) / zoom,
    });
  }
  function finishConnection(event: PointerEvent<HTMLButtonElement>) {
    const drag = connectionDrag.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    clearConnection();
    if (Math.hypot(drag.x - event.clientX, drag.y - event.clientY) < 8) {
      onConnect?.(drag.sourceId);
      return;
    }
    const target = connectionTarget(event.clientX, event.clientY);
    const underPointer = document.elementFromPoint(
      event.clientX,
      event.clientY,
    );
    if (
      target !== undefined ||
      (isEditor
        ? viewport.current?.contains(underPointer)
        : stage.current?.contains(underPointer))
    )
      onConnect?.(drag.sourceId, target);
  }
  const rectangles = useMemo(
    () =>
      new Map(
        nodes.map((node) => [
          node.id,
          { ...point(node.id), ...sizes.get(node.id)! },
        ]),
      ),
    [nodes, point, sizes],
  );
  const obstacles = useMemo(() => [...rectangles.values()], [rectangles]);
  const connections = useMemo(
    () =>
      edges.filter(
        (edge) =>
          rectangles.has(edge.source_id) && rectangles.has(edge.target_id),
      ),
    [edges, rectangles],
  );
  const parallelEdges = useMemo(() => {
    const groups = new Map<string, DesignEdge[]>();
    for (const edge of connections) {
      const key = [edge.source_id, edge.target_id]
        .sort((a, b) => a - b)
        .join(":");
      const group = groups.get(key) ?? [];
      group.push(edge);
      groups.set(key, group);
    }
    return groups;
  }, [connections]);
  const databasePaths = useMemo(() => {
    if (screenDiagram) return [];
    return [...parallelEdges.values()].flatMap((parallel) =>
      parallel.map((edge, index) => {
        const from = rectangles.get(edge.source_id)!;
        const to = rectangles.get(edge.target_id)!;
        const lane = Math.round((index - (parallel.length - 1) / 2) * 12);
        const routed =
          databaseNeighborhood && connections.length <= 45
            ? routeConnection(from, to, obstacles, { lane })?.points
            : undefined;
        const forward = to.x >= from.x;
        const x1 = from.x + (forward ? nodeWidth : 0);
        const x2 = to.x + (forward ? 0 : nodeWidth);
        const y1 = from.y + 34 + lane;
        const y2 = to.y + 34 + lane;
        const middle = (x1 + x2) / 2 + lane;
        const path = routed
          ? polylinePath(routed)
          : edge.source_id === edge.target_id
            ? `M ${from.x + nodeWidth} ${y1} h ${28 + lane} V ${from.y - 20 - lane} H ${from.x + nodeWidth / 2} V ${from.y}`
            : `M ${x1} ${y1} H ${middle} V ${y2} H ${x2}`;
        return { edge, path };
      }),
    );
  }, [
    screenDiagram,
    parallelEdges,
    rectangles,
    databaseNeighborhood,
    connections.length,
    obstacles,
  ]);
  const databaseEdgeElements = useMemo(
    () =>
      databasePaths.map(({ edge, path }) => {
        const active = selectedEdge && edgeKey(selectedEdge) === edgeKey(edge);
        const related =
          selected.has(edge.source_id) || selected.has(edge.target_id);
        return (
          <g
            key={edgeKey(edge)}
            data-db-edge-id={edge.id}
            data-source-id={edge.source_id}
            className={cn(
              active && "text-primary",
              !active && selected.size > 0 && !related && "opacity-20",
            )}
          >
            <title>{edge.name}</title>
            <path
              data-target-id={edge.target_id}
              d={path}
              fill="none"
              stroke="currentColor"
              strokeWidth={active ? 3 : related ? 2 : 1.3}
              strokeDasharray={edge.kind === "logical" ? "5 4" : undefined}
              markerEnd={`url(#${markerId})`}
              aria-hidden
            />
            <path
              d={path}
              fill="none"
              stroke="transparent"
              strokeWidth={10}
              role="button"
              aria-label={`接続 ${edge.name || edge.id}`}
              tabIndex={related || active ? 0 : -1}
              className="pointer-events-auto cursor-pointer focus-visible:stroke-primary/50 focus-visible:outline-none"
              onClick={(event) => {
                event.stopPropagation();
                onEdge(edge);
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                event.stopPropagation();
                onEdge(edge);
              }}
            />
          </g>
        );
      }),
    [databasePaths, markerId, onEdge, selected, selectedEdge],
  );
  const routes = useMemo(() => {
    if (!screenDiagram) return [];
    const occupied: RouteSegment[] = [];
    return [...parallelEdges.values()].flatMap((parallel) =>
      parallel.map((edge, index) => {
        const from = rectangles.get(edge.source_id)!;
        const to = rectangles.get(edge.target_id)!;
        const lane = Math.round(
          (index - (parallel.length - 1) / 2) *
            Math.min(12, 56 / parallel.length),
        );
        const key = edgeKey(edge);
        const manual =
          routePreview?.key === key
            ? routePreview.route
            : routeDraft?.key === key
              ? routeDraft.route
              : (edge.route_placement?.route ?? undefined);
        const routed = routeConnection(from, to, obstacles, {
          vertical,
          lane,
          manual,
          occupied,
        });
        const auto =
          routed ??
          (manual
            ? routeConnection(from, to, obstacles, { vertical, lane, occupied })
            : undefined);
        if (auto) occupied.push(...pathSegments(auto.points));
        return { edge, from, to, lane, routed, auto, manual };
      }),
    );
  }, [
    screenDiagram,
    parallelEdges,
    rectangles,
    vertical,
    routePreview,
    routeDraft,
    obstacles,
  ]);
  const invalidRoutes = routes.filter(({ auto }) => !auto);
  const invalidManualRoutes = routes.filter(
    ({ manual, routed, auto }) => manual && !routed && auto,
  );
  const priorityLabel =
    editor && selectedEdge ? edgeKey(selectedEdge) : undefined;
  const labels = useMemo(
    () =>
      placeScreenLabels(
        (priorityLabel
          ? [...routes].sort(
              (a, b) =>
                Number(edgeKey(b.edge) === priorityLabel) -
                Number(edgeKey(a.edge) === priorityLabel),
            )
          : routes
        ).flatMap(({ edge, auto }) =>
          auto
            ? [
                {
                  key: edgeKey(edge),
                  text: edge.name,
                  points: auto.points,
                },
              ]
            : [],
        ),
        obstacles,
        textSizes,
      ),
    [routes, obstacles, textSizes, priorityLabel],
  );
  const bounds = useMemo(() => {
    if (!rectangles.size) return undefined;
    const points = [
      ...[
        ...rectangles.values(),
        ...(editor?.labels ? labels.values() : []),
      ].flatMap(({ x, y, width, height }) => [
        { x, y },
        { x: x + width, y: y + height },
      ]),
      ...routes.flatMap(({ auto }) => auto?.points ?? []),
    ];
    const x = Math.min(...points.map((point) => point.x));
    const y = Math.min(...points.map((point) => point.y));
    return {
      x,
      y,
      width: Math.max(...points.map((point) => point.x)) - x,
      height: Math.max(...points.map((point) => point.y)) - y,
    };
  }, [rectangles, routes, labels, editor?.labels]);
  const navigation = useDiagramViewport(
    viewport,
    sharedViewport ? projectId : 0,
    viewScope,
    bounds,
    !screenDiagram || measured.size >= nodes.length,
    editor?.trackpad ?? databaseWorkspace,
    inspectorOpen,
  );
  const fitNodes = (mode: "all" | "selected" | "around") => {
    const area = viewport.current;
    if (!area) return;
    const ids = new Set(selected);
    if (mode === "around")
      for (const edge of edges) {
        if (selected.has(edge.source_id) || selected.has(edge.target_id)) {
          ids.add(edge.source_id);
          ids.add(edge.target_id);
        }
      }
    const list = [...rectangles]
      .filter(([id]) => mode === "all" || ids.has(id))
      .map(([, rect]) => rect);
    if (!list.length) return;
    const x = Math.min(...list.map((rect) => rect.x));
    const y = Math.min(...list.map((rect) => rect.y));
    const w = Math.max(...list.map((rect) => rect.x + rect.width)) - x;
    const h = Math.max(...list.map((rect) => rect.y + rect.height)) - y;
    if (sharedViewport) {
      navigation.fit({ x, y, width: w, height: h });
      return;
    }
    const next = Math.max(
      0.08,
      Math.min(1, (area.clientWidth - 40) / w, (area.clientHeight - 40) / h),
    );
    setZoom(next);
    const center = { x: x + w / 2, y: y + h / 2 };
    const origin = {
      x: Math.max(0, area.clientWidth / 2 - center.x * next),
      y: Math.max(0, area.clientHeight / 2 - center.y * next),
    };
    storedOffset.current = origin;
    setFitOffset(origin);
    setFitCenter(center);
    cancelAnimationFrame(fitRequest.current);
    fitRequest.current = requestAnimationFrame(() => {
      area.scrollTo(
        center.x * next + origin.x - area.clientWidth / 2,
        center.y * next + origin.y - area.clientHeight / 2,
      );
    });
  };
  const fit = () => {
    if (isEditor) {
      navigation.fit();
      return;
    }
    if (!screenDiagram) {
      fitNodes("all");
      return;
    }
    const area = viewport.current;
    if (!area) return;
    setZoom(
      Math.max(
        0.2,
        Math.min(
          1,
          (area.clientWidth - 16) / width,
          (area.clientHeight - 16) / height,
        ),
      ),
    );
    area.scrollTo(0, 0);
  };
  const zoom = sharedViewport ? navigation.view.zoom : legacyZoom;
  useLayoutEffect(() => {
    const area = viewport.current;
    if (!screenDiagram && fitCenter && area) {
      const origin = storedOffset.current;
      area.scrollTo(
        fitCenter.x * zoom + origin.x - area.clientWidth / 2,
        fitCenter.y * zoom + origin.y - area.clientHeight / 2,
      );
    }
  }, [fitCenter, screenDiagram, zoom]);
  const { ready, reveal } = navigation;
  const focus = editor?.focus;
  const edgeFocus = editor?.edgeFocus;
  const consumedFocus = useRef<typeof focus>(null);
  const consumedEdge = useRef<string>(null);
  useLayoutEffect(() => {
    if (!ready) return;
    if (!focus) consumedFocus.current = null;
    else if (consumedFocus.current !== focus) {
      const rect = rectangles.get(focus.id);
      if (rect) {
        consumedFocus.current = focus;
        reveal(rect, viewport.current);
      }
    }
    if (!edgeFocus || !selectedEdge) {
      consumedEdge.current = null;
      return;
    }
    const key = edgeKey(selectedEdge);
    if (consumedEdge.current === key) return;
    const points = routes.find(({ edge }) => edgeKey(edge) === key)?.auto
      ?.points;
    if (!points) return;
    const x = Math.min(...points.map((point) => point.x));
    const y = Math.min(...points.map((point) => point.y));
    consumedEdge.current = key;
    reveal(
      {
        x,
        y,
        width: Math.max(...points.map((point) => point.x)) - x,
        height: Math.max(...points.map((point) => point.y)) - y,
      },
      viewport.current,
    );
  }, [focus, edgeFocus, ready, rectangles, reveal, routes, selectedEdge]);
  const reportVisibleEdges = editor?.onVisibleEdges;
  const visibleEdgeKeys = useMemo(
    () =>
      new Set(
        routes.filter(({ auto }) => auto).map(({ edge }) => edgeKey(edge)),
      ),
    [routes],
  );
  useEffect(() => {
    reportVisibleEdges?.(visibleEdgeKeys);
  }, [reportVisibleEdges, visibleEdgeKeys]);
  const reportCancel = editor?.onCancelConnect;
  useEffect(() => {
    if (!reportCancel) return;
    reportCancel(() => {
      if (!connectionDrag.current && clickSource.current === null) return false;
      clearConnection();
      return true;
    });
    return () => reportCancel(null);
  }, [reportCancel]);
  const incident = useMemo(
    () =>
      new Set(
        connections.flatMap((edge) =>
          (
            selectedEdge
              ? edgeKey(edge) === edgeKey(selectedEdge)
              : selected.has(edge.source_id) || selected.has(edge.target_id)
          )
            ? [edge.source_id, edge.target_id]
            : [],
        ),
      ),
    [connections, selected, selectedEdge],
  );
  const drawnPaths = useMemo(() => {
    const valid = routes.filter(({ auto }) => auto);
    return new Map(
      valid.map(({ edge, auto }) => [
        edgeKey(edge),
        routes.length <= 300 && !offset
          ? crossingPath(
              auto!.points,
              valid
                .filter((item) => item.edge !== edge)
                .map((item) => item.auto!.points),
            )
          : polylinePath(auto!.points),
      ]),
    );
  }, [routes, offset]);
  const activeRoute = routes.find(
    ({ edge }) => selectedEdge && edgeKey(edge) === edgeKey(selectedEdge),
  );
  const activeDraft =
    selectedEdge && routeDraft?.key === edgeKey(selectedEdge)
      ? routeDraft.route
      : undefined;
  const reportRouteDirty = editor?.onRouteDirty;
  useEffect(() => {
    reportRouteDirty?.(Boolean(activeDraft));
  }, [activeDraft, reportRouteDirty]);
  const [routeEditing, setRouteEditing] = useState<string>();
  const reportCancelRoute = editor?.onCancelRoute;
  useEffect(() => {
    if (!reportCancelRoute) return;
    reportCancelRoute(() => {
      setRouteEditing(undefined);
      setRouteDraft(undefined);
      setRoutePreview(undefined);
      setRouteError(undefined);
    });
    return () => reportCancelRoute(null);
  }, [reportCancelRoute]);
  const pendingTarget = editor?.draftConnection?.targetId;
  const draftConnection =
    editor?.draftConnection && pendingTarget !== undefined
      ? {
          ...point(pendingTarget),
          sourceId: editor.draftConnection.sourceId,
          targetId: pendingTarget,
        }
      : null;
  const shownConnection = connection ?? draftConnection;
  const previewSource =
    shownConnection && rectangles.get(shownConnection.sourceId);
  const previewTarget =
    shownConnection?.targetId === undefined
      ? undefined
      : rectangles.get(shownConnection.targetId);
  const previewPath =
    shownConnection &&
    previewSource &&
    screenDiagram &&
    (previewTarget
      ? routeConnection(previewSource, previewTarget, obstacles, { vertical })
          ?.points
      : orthogonalPreview(
          previewSource,
          {
            x: Math.round(shownConnection.x),
            y: Math.round(shownConnection.y),
          },
          obstacles,
        ));

  function editSegment(index: number, base: ManualRoute, coordinate: number) {
    setSegmentIndex(index);
    editRoute({
      ...base,
      points: moveSegment(base.points, index, Math.round(coordinate)),
    });
  }

  function editRoute(route: ManualRoute) {
    if (!activeRoute) return false;
    if (
      route.points.length > 80 ||
      !routeConnection(activeRoute.from, activeRoute.to, obstacles, {
        lane: activeRoute.lane,
        manual: route,
      })
    ) {
      setRouteError("経路を確定できません。ノードとの重なりを避けてください。");
      return false;
    }
    setRouteError(undefined);
    setRouteDraft({ key: edgeKey(activeRoute.edge), route });
    return true;
  }

  async function saveRoute(
    route: ManualRoute | null,
    action?: "undo" | "redo",
  ) {
    if (!canSaveDiagram || !activeRoute || !onRoute) return;
    try {
      await onRoute(activeRoute.edge, route);
      setRouteUndo((history) =>
        action && history
          ? { ...history, state: action === "undo" ? "before" : "after" }
          : {
              key: edgeKey(activeRoute.edge),
              before: activeRoute.edge.route_placement?.route ?? null,
              after: route,
              state: "after",
            },
      );
      setRouteDraft(undefined);
      setRouteError(undefined);
    } catch {
      setRouteError(
        "経路を保存できませんでした。最新の経路を確認して再編集できます。",
      );
    }
  }

  const crop =
    bounds &&
    (bounds.width * zoom + fitPadding * 2 > navigation.area.current.width + 1 ||
      bounds.height * zoom + fitPadding * 2 >
        navigation.area.current.height + 1);
  const smallOverview =
    zoom < 0.22 && nodes.length > 25 && !selected.size && !selectedEdge;
  const zoomButton = (delta: number) =>
    sharedViewport
      ? navigation.zoomTo(navigation.current.current.zoom + delta)
      : setZoom((value) => Math.min(1.8, Math.max(0.2, value + delta)));
  function clickNode(id: number, multiple = false) {
    if (editor?.mode === "connect" && onConnect && id > 0) {
      if (clickSource.current !== null) {
        const source = clickSource.current;
        clearConnection();
        onConnect(source, id);
      } else if (!referenceIds.has(id)) {
        const source = point(id);
        clickSource.current = id;
        setConnection({ ...source, sourceId: id });
      }
      return;
    }
    if (!onActivate?.(id)) onSelect(id, multiple);
  }
  const editingRoute =
    !editor || (activeRoute && routeEditing === edgeKey(activeRoute.edge));
  const reportRouteOpen = editor?.onRouteOpen;
  useEffect(() => {
    reportRouteOpen?.(Boolean(editingRoute));
    return () => reportRouteOpen?.(false);
  }, [editingRoute, reportRouteOpen]);
  const reportViewport =
    editor?.onCaptureViewport ?? onCaptureWorkspaceViewport;
  const captureViewport = navigation.capture;
  useEffect(() => {
    reportViewport?.(captureViewport);
    return () => reportViewport?.(null);
  }, [captureViewport, reportViewport]);
  const saveFeedback = saveNotice && saveNotice.state !== "idle" && (
    <div className="flex flex-wrap items-center gap-x-2">
      <MutationFeedback state={saveNotice.state} />
      {saveNotice.onVerify && (
        <Button
          variant="outline"
          size="sm"
          disabled={saveNotice.verifying}
          onClick={async () => {
            const verified = await saveNotice.onVerify?.();
            if (!verified) return;
            setLayoutError(undefined);
            setRouteError(undefined);
            if (verified.kind === "placement") {
              if (verified.applyWasConfirmed && arrangement) {
                setPreviousLayout(arrangement.before);
                setArrangement(undefined);
              }
              if (verified.applyWasConfirmed && failedLayoutUndo.current) {
                setPreviousLayout(undefined);
              }
              failedLayoutUndo.current = false;
            } else if (verified.applyWasConfirmed) {
              setRouteDraft(undefined);
              setRouteUndo(undefined);
            }
          }}
        >
          図の最新状態を確認
        </Button>
      )}
    </div>
  );
  const canvasFeedback = (
    <>
      {layoutError && (
        <p role="status" className="w-full text-xs">
          {layoutError}
        </p>
      )}
      {!!resolved?.repaired.size && (
        <div className="flex w-full flex-wrap items-center gap-2 text-xs text-muted-foreground">
          重なっていた保存座標を表示上で補正しました。
          {canEdit && (
            <Button
              variant="outline"
              size="sm"
              disabled={busy || resolved.repaired.size > 100}
              onClick={() =>
                save(
                  [...resolved.repaired]
                    .filter((id) => !referenceIds.has(id))
                    .map((id) => [id, point(id)]),
                )
              }
            >
              補正した位置を保存
            </Button>
          )}
        </div>
      )}
      {invalidRoutes.length > 0 && (
        <p role="status" className="w-full text-xs text-muted-foreground">
          経路要確認 {invalidRoutes.length}
          件。ノードを移動して経路を確保してください。
        </p>
      )}
      {invalidManualRoutes.length > 0 && (
        <p role="status" className="w-full text-xs text-muted-foreground">
          保存済みの手動経路 {invalidManualRoutes.length}
          件を確認してください。図には有効な自動経路を表示しています。
        </p>
      )}
    </>
  );
  const routeTools = activeRoute && onRoute && (
    <div className="flex w-full flex-wrap items-center gap-2 text-xs">
      <span className="font-medium">
        {activeRoute.edge.name || "遷移"}の接続経路
      </span>
      {activeRoute.manual && !activeRoute.routed && (
        <span>手動経路は要確認です。自動経路を表示中です。</span>
      )}
      {routeError && <span role="alert">{routeError}</span>}
      {activeRoute.auto && (
        <>
          <label className="flex items-center gap-1">
            線分
            <select
              className="h-7 rounded border bg-background px-1"
              disabled={busy}
              value={Math.min(
                segmentIndex,
                activeRoute.auto.route.points.length - 2,
              )}
              onChange={(event) => setSegmentIndex(Number(event.target.value))}
            >
              {activeRoute.auto.route.points.slice(1).map((_, index) => (
                <option key={index} value={index}>
                  {index + 1}
                </option>
              ))}
            </select>
          </label>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              const route = activeRoute.auto!.route;
              const index = Math.min(segmentIndex, route.points.length - 2);
              for (const distance of [24, -24, 12, -12]) {
                const points = addBends(route.points, index, distance);
                if (points === route.points) {
                  setRouteError(
                    "折れ点を追加できる長さの線分を選択してください。",
                  );
                  return;
                }
                if (editRoute({ ...route, points })) return;
              }
            }}
          >
            折れ点を追加
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              const route = activeRoute.auto!.route;
              const index = Math.min(segmentIndex, route.points.length - 2);
              const points = removeBends(route.points, index);
              if (points === route.points)
                setRouteError("選択した線分の折れ点は取り除けません。");
              else editRoute({ ...route, points });
            }}
          >
            折れ点を削除
          </Button>
        </>
      )}
      {routeUndo?.key === edgeKey(activeRoute.edge) && !activeDraft && (
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() =>
            routeUndo.state === "after"
              ? void saveRoute(routeUndo.before, "undo")
              : void saveRoute(routeUndo.after, "redo")
          }
        >
          {routeUndo.state === "after"
            ? "経路保存を元に戻す"
            : "経路保存をやり直す"}
        </Button>
      )}
      {activeRoute.auto &&
        (["source_port", "target_port"] as const).map((key) => (
          <label className="flex items-center gap-1" key={key}>
            {key === "source_port" ? "出発辺" : "到着辺"}
            <select
              className="h-7 rounded border bg-background px-1"
              disabled={busy}
              value={activeRoute.auto?.route[key] ?? "right"}
              onChange={(event) => {
                const port = event.target.value as Port;
                const current = activeRoute.auto!.route;
                const forced: [Port, Port] =
                  key === "source_port"
                    ? [port, current.target_port]
                    : [current.source_port, port];
                const next = routeConnection(
                  activeRoute.from,
                  activeRoute.to,
                  obstacles,
                  { lane: activeRoute.lane, ports: forced },
                );
                if (!next) {
                  setRouteError("指定した辺に接続できる経路がありません。");
                  return;
                }
                setRouteError(undefined);
                setRouteDraft({
                  key: edgeKey(activeRoute.edge),
                  route: next.route,
                });
              }}
            >
              <option value="top">上</option>
              <option value="right">右</option>
              <option value="bottom">下</option>
              <option value="left">左</option>
            </select>
          </label>
        ))}
      {activeDraft && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setRouteDraft(undefined);
            setRouteError(undefined);
          }}
        >
          取り消す
        </Button>
      )}
      {(activeDraft || activeRoute.edge.route_placement?.route) && (
        <Button
          size="sm"
          variant="outline"
          disabled={busy || !canSaveDiagram}
          onClick={() => void saveRoute(null)}
        >
          自動経路に戻す
        </Button>
      )}
      <Button
        size="sm"
        disabled={
          busy || !canSaveDiagram || !activeDraft || !activeRoute.routed
        }
        onClick={() => activeDraft && void saveRoute(activeDraft)}
      >
        経路を保存
      </Button>
    </div>
  );
  const arrange = (
    <>
      {canEdit && (
        <Button
          variant="ghost"
          size="sm"
          aria-label="自動整列"
          disabled={
            busy ||
            Boolean(arrangement) ||
            !nodes.length ||
            nodes.length - referenceIds.size > 100
          }
          title={
            screenDiagram
              ? "この図で編集できる画面の配置を整列します。100画面を超える場合は機能別で整列してください。"
              : undefined
          }
          onClick={() => {
            const editable = nodes.filter((node) => !referenceIds.has(node.id));
            const area = viewport.current;
            const proposed = screenDiagram
              ? (defaults ?? new Map<number, Position>())
              : databaseGrid(
                  editable,
                  sizes,
                  area ? area.clientWidth / area.clientHeight : 1.65,
                );
            const fixed = new Map(
              [...referenceIds]
                .filter((id) => positions.has(id))
                .map((id) => [id, point(id)]),
            );
            const safe = resolveScreenPositions(
              sizes,
              proposed,
              fixed,
              screenDiagram && vertical,
            ).placed;
            setArrangement({
              before: new Map(
                editable.map((node) => [node.id, point(node.id)]),
              ),
              preview: new Map(
                editable.map((node, index) => [
                  node.id,
                  safe.get(node.id) ??
                    proposed.get(node.id) ??
                    defaultPosition(index),
                ]),
              ),
            });
          }}
        >
          {editor ? (
            <>
              <LayoutGridIcon />
              <span className="hidden sm:inline">自動整列</span>
            </>
          ) : screenDiagram ? (
            "自動整列"
          ) : (
            "整列をプレビュー"
          )}
        </Button>
      )}
      {arrangement && (
        <>
          <Button
            size="sm"
            disabled={busy || !canSaveDiagram}
            onClick={() => void saveArrangement()}
          >
            整列を適用
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => setArrangement(undefined)}
          >
            整列を取消
          </Button>
        </>
      )}
      {canEdit && previousLayout && (
        <Button
          variant="ghost"
          size="sm"
          aria-label="整列を元に戻す"
          title="整列を元に戻す"
          disabled={busy || !canSaveDiagram}
          onClick={() => void saveArrangement(true)}
        >
          {editor ? (
            <>
              <Undo2Icon />
              <span className="hidden sm:inline">整列を元に戻す</span>
            </>
          ) : (
            "整列を元に戻す"
          )}
        </Button>
      )}
    </>
  );
  type MenuTarget =
    | { kind: "node"; id: number }
    | { kind: "edge"; edge: DesignEdge }
    | { kind: "background" };
  function diagramTarget(element: Element): MenuTarget | undefined {
    if (
      !element.closest('[aria-label="設計図キャンバス"]') ||
      element.closest("textarea,input,select,[contenteditable]")
    )
      return;
    const item = element.closest<HTMLElement>("[data-design-node-id]");
    if (item) return { kind: "node", id: Number(item.dataset.designNodeId) };
    const line = element.closest<SVGElement>(
      "[data-db-edge-id],[data-screen-edge-id]",
    );
    if (line) {
      const id = line.dataset.dbEdgeId ?? line.dataset.screenEdgeId;
      const source = line.dataset.sourceId;
      const edge = edges.find(
        (entry) =>
          entry.id === id && (!source || entry.source_id === Number(source)),
      );
      if (edge) return { kind: "edge", edge };
    }
    return { kind: "background" };
  }

  const canvas = (
    <div
      className={cn(
        "relative min-w-0 overflow-hidden bg-muted/25",
        (editor || focusMode?.active) && "flex min-h-0 flex-1 flex-col",
      )}
    >
      {databaseWorkspace && (
        <header className="flex min-h-9 min-w-0 flex-wrap items-center justify-between gap-x-2 border-b bg-background px-2 py-1">
          {databaseControls?.context}
          <DesignDiagramToolbar className="ml-auto justify-end">
            <DiagramAction
              label="選択"
              aria-pressed={databaseMode === "select"}
              onClick={() => setDatabaseMode("select")}
            >
              <MousePointer2Icon />
            </DiagramAction>
            <DiagramAction
              label="パン"
              aria-pressed={databaseMode === "pan"}
              onClick={() => setDatabaseMode("pan")}
            >
              <HandIcon />
            </DiagramAction>
            {onConnect && canEdit && (
              <DiagramAction
                label="接続"
                disabled={!selectedNode || busy}
                onClick={() => selectedNode && onConnect(selectedNode.id)}
              >
                <ArrowRightIcon />
              </DiagramAction>
            )}
            {onAdd && (
              <DiagramAction label="テーブルを追加" onClick={() => onAdd()}>
                <PlusIcon />
              </DiagramAction>
            )}
            {arrange}
            {databaseControls?.filters}
            {databaseControls?.inspector}
            {focusMode && <DiagramFocusAction {...focusMode} />}
          </DesignDiagramToolbar>
        </header>
      )}
      <div
        ref={viewport}
        className={cn(
          editor || focusMode?.active
            ? "relative min-h-0 flex-1 overflow-clip overscroll-contain bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[16px_16px]"
            : databaseWorkspace
              ? "relative h-[min(64dvh,46rem)] min-h-80 overflow-clip overscroll-contain bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[16px_16px]"
              : "h-[min(64dvh,46rem)] min-h-80 overflow-auto overscroll-contain",
          viewportMode === "pan" && "cursor-grab active:cursor-grabbing",
          editor?.mode === "connect" && "cursor-crosshair",
        )}
        data-viewport-zoom={zoom}
        role="region"
        aria-label="設計図キャンバス"
        tabIndex={0}
        onScroll={
          !sharedViewport && !historical
            ? (event) => {
                const area = event.currentTarget;
                clearTimeout(releaseScroll.current);
                releaseScroll.current = setTimeout(
                  () => setSavedScroll(`${area.scrollLeft},${area.scrollTop}`),
                  150,
                );
              }
            : undefined
        }
        onKeyDown={(event) => {
          if (event.defaultPrevented || event.nativeEvent.isComposing) return;
          if (
            !editor &&
            event.key === "Escape" &&
            onClearSelection &&
            !busy &&
            (selected.size > 0 || selectedEdge) &&
            event.target instanceof Element &&
            !event.target.closest("input,textarea,select,[contenteditable]")
          ) {
            event.preventDefault();
            event.stopPropagation();
            onClearSelection();
            viewport.current?.focus({ preventScroll: true });
            return;
          }
          if (event.target !== event.currentTarget) return;
          if (sharedViewport && event.key === " ") {
            event.preventDefault();
            heldSpace.current = true;
          }
        }}
        onKeyUp={(event) => {
          if (event.key !== " ") return;
          if (spacePanned.current) event.preventDefault();
          heldSpace.current = false;
          spacePanned.current = false;
        }}
        onBlur={() => {
          heldSpace.current = false;
        }}
        onPointerDownCapture={
          sharedViewport
            ? (event) => {
                suppressClick.current = false;
                if (
                  event.button !== 1 &&
                  (event.button !== 0 ||
                    (!heldSpace.current && viewportMode !== "pan"))
                ) {
                  if (
                    event.target === event.currentTarget ||
                    event.target === stage.current
                  )
                    event.currentTarget.focus();
                  return;
                }
                event.preventDefault();
                event.stopPropagation();
                spacePanned.current = heldSpace.current;
                editorPan.current = {
                  id: event.pointerId,
                  x: event.clientX,
                  y: event.clientY,
                  start: navigation.current.current,
                  moved: false,
                };
                event.currentTarget.setPointerCapture(event.pointerId);
              }
            : undefined
        }
        onPointerMove={
          sharedViewport
            ? (event) => {
                const pan = editorPan.current;
                if (pan?.id === event.pointerId) {
                  const dx = event.clientX - pan.x,
                    dy = event.clientY - pan.y;
                  if (Math.hypot(dx, dy) >= 3) pan.moved = true;
                  if (pan.moved)
                    navigation.panTo({
                      x: pan.start.x + dx,
                      y: pan.start.y + dy,
                    });
                } else if (clickSource.current !== null && stage.current) {
                  const rect = stage.current.getBoundingClientRect();
                  setConnection({
                    sourceId: clickSource.current,
                    targetId: connectionTarget(event.clientX, event.clientY),
                    x: (event.clientX - rect.left) / zoom,
                    y: (event.clientY - rect.top) / zoom,
                  });
                }
              }
            : undefined
        }
        onLostPointerCapture={(event) => {
          if (editorPan.current?.id === event.pointerId) {
            suppressClick.current = true;
            editorPan.current = null;
          }
        }}
        onClickCapture={
          sharedViewport
            ? (event) => {
                if (suppressClick.current && event.detail) {
                  event.stopPropagation();
                  suppressClick.current = false;
                }
              }
            : undefined
        }
        onClick={
          sharedViewport
            ? (event) => {
                if (
                  event.target !== event.currentTarget &&
                  event.target !== stage.current
                )
                  return;
                if (clickSource.current !== null) {
                  const source = clickSource.current;
                  clearConnection();
                  onConnect?.(source);
                } else if (viewportMode === "select" && !busy) {
                  if (editor) editor.onClear();
                  else onClearSelection?.();
                }
              }
            : undefined
        }
      >
        {databaseWorkspace && saveFeedback && (
          <div className="absolute bottom-2 left-2 z-10 max-w-[min(90%,28rem)] rounded border bg-background p-2 shadow-sm">
            {saveFeedback}
          </div>
        )}
        <div
          className={sharedViewport ? "contents" : "relative"}
          style={
            sharedViewport
              ? undefined
              : {
                  width: width * zoom + fitOffset.x,
                  height: height * zoom + fitOffset.y,
                }
          }
        >
          <div
            ref={stage}
            className={cn(
              "absolute top-0 left-0 origin-top-left touch-none",
              !sharedViewport &&
                "bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[16px_16px]",
            )}
            data-diagram-stage=""
            style={
              sharedViewport
                ? {
                    width,
                    height,
                    transform: `translate(${navigation.view.x}px, ${navigation.view.y}px) scale(${zoom})`,
                    visibility: ready ? undefined : "hidden",
                  }
                : {
                    width,
                    height,
                    transform: `translate(${fitOffset.x}px, ${fitOffset.y}px) scale(${zoom})`,
                  }
            }
            onPointerDown={(event) => {
              const area = viewport.current;
              if (
                sharedViewport ||
                !area ||
                event.target !== event.currentTarget ||
                event.button !== 0
              )
                return;
              pan.current = {
                x: event.clientX,
                y: event.clientY,
                left: area.scrollLeft,
                top: area.scrollTop,
              };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              if (!pan.current) return;
              viewport.current?.scrollTo(
                pan.current.left + pan.current.x - event.clientX,
                pan.current.top + pan.current.y - event.clientY,
              );
            }}
            onLostPointerCapture={() => {
              pan.current = null;
            }}
            onDoubleClick={(event) => {
              if (editor || !canEdit || event.target !== event.currentTarget)
                return;
              const rect = event.currentTarget.getBoundingClientRect();
              onAdd?.({
                x: Math.round((event.clientX - rect.left) / zoom),
                y: Math.round((event.clientY - rect.top) / zoom),
              });
            }}
          >
            <svg
              className="pointer-events-none absolute inset-0 overflow-visible text-muted-foreground"
              width={width}
              height={height}
              aria-hidden={
                editor || databasePaths.length > 0 ? undefined : true
              }
            >
              <defs>
                <marker
                  id={markerId}
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="4"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 8 4 L 0 8 z" fill="currentColor" />
                </marker>
                {editor && (
                  <marker
                    id={`${markerId}-selected`}
                    markerWidth="8"
                    markerHeight="8"
                    refX="7"
                    refY="4"
                    orient="auto"
                  >
                    <path
                      d="M 0 0 L 8 4 L 0 8 z"
                      fill="var(--status-info-chart)"
                    />
                  </marker>
                )}
              </defs>
              {routes.map(({ edge, auto }) => {
                if (!auto) return null;
                const isActive = activeRoute?.edge === edge;
                const related =
                  isActive ||
                  (!selectedEdge &&
                    (selected.has(edge.source_id) ||
                      selected.has(edge.target_id)));
                const d = drawnPaths.get(edgeKey(edge));
                const label = labels.get(edgeKey(edge));
                return (
                  <g
                    key={edgeKey(edge)}
                    data-screen-edge-id={edge.id}
                    data-source-id={edge.source_id}
                    className={cn(
                      related &&
                        (editor
                          ? "text-(--status-info-chart)"
                          : "text-primary"),
                      (selected.size > 0 || selectedEdge) &&
                        !related &&
                        (editor ? "opacity-20" : "opacity-40"),
                    )}
                  >
                    {edge.name && <title>{edge.name}</title>}
                    <path
                      data-target-id={edge.target_id}
                      data-source-port={auto.route.source_port}
                      data-target-port={auto.route.target_port}
                      d={d}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={isActive ? 3 : related ? 2.5 : 1.5}
                      strokeDasharray={
                        edge.mode === "modal" || edge.mode === "drawer"
                          ? "6 4"
                          : undefined
                      }
                    />
                    <path
                      d={polylinePath(auto.points.slice(-2))}
                      fill="none"
                      stroke="transparent"
                      markerEnd={`url(#${markerId}${editor && related ? "-selected" : ""})`}
                    />
                    <path
                      className="pointer-events-auto cursor-pointer focus-visible:stroke-primary/50 focus-visible:outline-none"
                      d={d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={editor ? Math.max(12, 12 / zoom) : 12}
                      tabIndex={editor ? 0 : undefined}
                      role={editor ? "button" : undefined}
                      aria-label={
                        editor ? `遷移線 ${edge.name || edge.id}` : undefined
                      }
                      onKeyDown={(event) => {
                        if (
                          editor &&
                          (event.key === "Enter" || event.key === " ")
                        ) {
                          event.preventDefault();
                          onEdge(edge);
                        }
                      }}
                      onClick={() => {
                        setRouteError(undefined);
                        setSegmentIndex(0);
                        onEdge(edge);
                      }}
                    />
                    {label && (!editor || editor.labels || isActive) && (
                      <text
                        x={label.x + label.width / 2}
                        y={label.y + label.height / 2}
                        className="fill-current stroke-background text-[11px]"
                        textAnchor="middle"
                        dominantBaseline="central"
                        strokeWidth={3}
                        paintOrder="stroke"
                      >
                        {label.text}
                      </text>
                    )}
                  </g>
                );
              })}
              {databaseEdgeElements}
              {previewPath && (
                <path
                  d={polylinePath(previewPath)}
                  fill="none"
                  stroke="currentColor"
                  className="text-primary"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  markerEnd={`url(#${markerId})`}
                />
              )}
              {!screenDiagram && connection && (
                <line
                  x1={point(connection.sourceId).x + nodeWidth}
                  y1={point(connection.sourceId).y + 36}
                  x2={connection.x}
                  y2={connection.y}
                  className="text-primary"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  markerEnd={`url(#${markerId})`}
                />
              )}
            </svg>
            {onRoute &&
              editingRoute &&
              activeRoute?.auto?.route.points.slice(1).map((b, index, rest) => {
                const route = activeRoute.auto!.route;
                const a = route.points[index];
                const verticalSegment = a.x === b.x;
                if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 28) return null;
                return (
                  <button
                    key={index}
                    type="button"
                    disabled={busy}
                    aria-label={`線分 ${index + 1}/${rest.length} を${verticalSegment ? "左右" : "上下"}へ移動`}
                    className={cn(
                      "absolute z-20 h-4 w-4 -translate-1/2 touch-none rounded-sm border border-background bg-primary focus-visible:ring-2 focus-visible:ring-primary",
                      verticalSegment ? "cursor-ew-resize" : "cursor-ns-resize",
                    )}
                    style={{ left: (a.x + b.x) / 2, top: (a.y + b.y) / 2 }}
                    onPointerDown={(event) => {
                      if (event.button !== 0) return;
                      event.stopPropagation();
                      setSegmentIndex(index);
                      routeDrag.current = {
                        index,
                        route,
                        vertical: verticalSegment,
                        origin: verticalSegment ? event.clientX : event.clientY,
                        coordinate: verticalSegment ? a.x : a.y,
                      };
                      event.currentTarget.setPointerCapture(event.pointerId);
                    }}
                    onPointerUp={(event) => {
                      const drag = routeDrag.current;
                      routeDrag.current = null;
                      setRoutePreview(undefined);
                      if (!drag) return;
                      const delta =
                        ((drag.vertical ? event.clientX : event.clientY) -
                          drag.origin) /
                        zoom;
                      if (Math.abs(delta) >= 2)
                        editSegment(
                          drag.index,
                          drag.route,
                          drag.coordinate + delta,
                        );
                    }}
                    onLostPointerCapture={() => {
                      routeDrag.current = null;
                      setRoutePreview(undefined);
                    }}
                    onPointerMove={(event) => {
                      const drag = routeDrag.current;
                      if (!drag) return;
                      const delta =
                        ((drag.vertical ? event.clientX : event.clientY) -
                          drag.origin) /
                        zoom;
                      const route = {
                        ...drag.route,
                        points: moveSegment(
                          drag.route.points,
                          drag.index,
                          Math.round(drag.coordinate + delta),
                        ),
                      };
                      if (
                        routeConnection(
                          activeRoute.from,
                          activeRoute.to,
                          obstacles,
                          { lane: activeRoute.lane, manual: route },
                        )
                      ) {
                        setRoutePreview({
                          key: edgeKey(activeRoute.edge),
                          route,
                        });
                      }
                    }}
                    onKeyDown={(event) => {
                      const delta = verticalSegment
                        ? { ArrowLeft: -step, ArrowRight: step }
                        : { ArrowUp: -step, ArrowDown: step };
                      const shift = delta[event.key as keyof typeof delta];
                      if (!shift) return;
                      event.preventDefault();
                      editSegment(
                        index,
                        route,
                        (verticalSegment ? a.x : a.y) + shift,
                      );
                    }}
                  />
                );
              })}
            {nodes.map((node) => {
              const position = point(node.id);
              const reference = referenceIds.has(node.id);
              const title =
                node.kind === "database" && node.id > 0 && !logical
                  ? node.identifier || node.title
                  : node.title;
              return (
                <div
                  key={node.id}
                  data-design-node-id={node.id}
                  data-screen-node-id={
                    node.kind === "screen" ? node.id : undefined
                  }
                  className={cn(
                    "group absolute rounded-md border bg-background shadow-xs",
                    selected.has(node.id) &&
                      (editor
                        ? "z-[1] border-(--status-info-chart) bg-(--status-info-bg) ring-2 ring-(--status-info-chart) shadow-[0_0_0_5px_color-mix(in_oklab,var(--status-info-chart)_22%,transparent)]"
                        : "border-primary ring-2 ring-primary/20"),
                    (editor || databaseWorkspace) &&
                      (selected.size > 0 || selectedEdge) &&
                      !selected.has(node.id) &&
                      !incident.has(node.id) &&
                      "text-muted-foreground shadow-none hover:text-foreground hover:shadow-xs focus-within:text-foreground focus-within:shadow-xs",
                    shownConnection?.targetId === node.id &&
                      "border-primary ring-2 ring-primary",
                    reference && "border-dashed",
                  )}
                  style={{
                    left: position.x,
                    top: position.y,
                    width: nodeWidth,
                    minHeight: screenDiagram
                      ? previewNodes && node.id > 0
                        ? 108
                        : nodeHeight
                      : undefined,
                  }}
                >
                  <div className="flex min-h-16 items-start gap-1">
                    {canEdit &&
                      !reference &&
                      (!editor || editor.mode === "select") && (
                        <button
                          type="button"
                          className="m-1 cursor-grab touch-none select-none rounded p-2 text-muted-foreground hover:bg-muted focus-visible:outline-ring [-webkit-user-select:none]"
                          aria-label={`${title}を移動（矢印キーでも操作）`}
                          disabled={busy}
                          onPointerDown={(event) => start(event, node)}
                          onPointerMove={move}
                          onPointerUp={finish}
                          onLostPointerCapture={() => {
                            drag.current = null;
                            setOffset(null);
                          }}
                          onKeyDown={(event) => keyMove(event, node)}
                        >
                          <GripIcon className="size-4" />
                        </button>
                      )}
                    <button
                      type="button"
                      onFocus={(event) => {
                        if (
                          editor &&
                          event.currentTarget.matches(":focus-visible")
                        ) {
                          const target = rectangles.get(node.id);
                          if (target) reveal(target, viewport.current);
                        }
                      }}
                      aria-pressed={selected.has(node.id)}
                      className={cn(
                        "flex min-w-0 flex-1 flex-col rounded p-2 text-left focus-visible:outline-ring",
                        previewNodes ? "gap-0.5" : "gap-1",
                      )}
                      onClick={(event) => {
                        clickNode(node.id, event.shiftKey);
                      }}
                      onDoubleClick={() => openNode(node)}
                    >
                      <span
                        className={cn(
                          "font-mono text-xs",
                          editor && selected.has(node.id)
                            ? "text-(--status-info-fg)"
                            : "text-muted-foreground",
                        )}
                      >
                        {node.id < 0
                          ? node.identifier
                          : specificationCode(node)}
                        {historical && ` · 版 ${node.version}`}
                        {reference && " · 参照"}
                        {node.id > 0 &&
                          node.kind === "screen" &&
                          node.subtype &&
                          ` · ${screenKinds[node.subtype as keyof typeof screenKinds] ?? node.subtype}`}
                      </span>
                      <span
                        className={cn(
                          "w-full break-words text-sm font-medium",
                          previewNodes
                            ? "line-clamp-2 leading-4"
                            : "line-clamp-3",
                        )}
                        title={title}
                      >
                        {title}
                      </span>
                      {previewNodes &&
                        node.id > 0 &&
                        node.kind === "screen" &&
                        (node.thumbnail_image_id ? (
                          <MarkdownImage
                            src={`${bodyImagePrefix}${node.thumbnail_image_id}`}
                            alt="代表画像"
                            inert
                            thumbnail
                          />
                        ) : node.thumbnail?.length ? (
                          <svg
                            viewBox="0 0 100 60"
                            preserveAspectRatio="none"
                            aria-label={
                              node.thumbnail_html
                                ? "代表HTMLの構成"
                                : "代表ワイヤーフレーム"
                            }
                            className="h-6 w-full rounded-sm border bg-muted/35 text-foreground/40"
                          >
                            {node.thumbnail.map((layer, index) => (
                              <rect
                                key={index}
                                x={layer.x * 100}
                                y={layer.y * 60}
                                width={layer.width * 100}
                                height={layer.height * 60}
                                stroke="currentColor"
                                strokeWidth="1"
                                fill={
                                  layer.kind === "button" ||
                                  layer.kind === "heading"
                                    ? "currentColor"
                                    : "none"
                                }
                              />
                            ))}
                          </svg>
                        ) : (
                          <AppWindowIcon
                            aria-hidden="true"
                            className="size-4 text-muted-foreground"
                          />
                        ))}
                    </button>
                  </div>
                  {onConnect &&
                    canEdit &&
                    !reference &&
                    (!editor || editor.mode !== "pan") && (
                      <button
                        type="button"
                        aria-label={`${title}から${node.kind === "screen" ? "遷移先" : "テーブル"}を接続`}
                        className={cn(
                          "absolute top-1/2 -right-3 z-10 grid size-7 -translate-y-1/2 cursor-crosshair touch-none place-items-center rounded-full border border-primary bg-background text-primary shadow-xs select-none focus-visible:ring-2 focus-visible:ring-primary [-webkit-user-select:none]",
                          screenDiagram &&
                            editor?.mode !== "connect" &&
                            !selected.has(node.id) &&
                            "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                        )}
                        disabled={busy}
                        onPointerDown={(event) => {
                          if (event.button !== 0 || connectionDrag.current)
                            return;
                          event.stopPropagation();
                          connectionDrag.current = {
                            pointer: event.pointerId,
                            sourceId: node.id,
                            x: event.clientX,
                            y: event.clientY,
                          };
                          event.currentTarget.setPointerCapture(
                            event.pointerId,
                          );
                        }}
                        onPointerMove={updateConnection}
                        onPointerUp={finishConnection}
                        onLostPointerCapture={clearConnection}
                        onKeyDown={(event) => {
                          if (event.key === "Escape") clearConnection();
                        }}
                        onClick={(event) => {
                          if (event.detail === 0) onConnect(node.id);
                        }}
                      >
                        <ArrowRightIcon className="size-4" />
                      </button>
                    )}
                  {!!node.field_labels?.length && (
                    <ul
                      data-er-detail={
                        databaseWorkspace
                          ? zoom < 0.6
                            ? "name"
                            : zoom < 1
                              ? "keys"
                              : "columns"
                          : undefined
                      }
                      className="overflow-hidden border-t px-2 py-1 font-mono text-xs leading-4"
                      style={
                        databaseWorkspace
                          ? {
                              height:
                                Math.min(3, node.field_labels.length) * 16 + 9,
                            }
                          : undefined
                      }
                    >
                      {!databaseWorkspace || zoom >= 1 ? (
                        node.field_labels.slice(0, 3).map((field, index) => (
                          <li key={index} className="truncate" title={field}>
                            {field}
                          </li>
                        ))
                      ) : zoom >= 0.6 ? (
                        <>
                          {node.field_labels
                            .filter((field) => / · (PK|FK)( · |$)/.test(field))
                            .slice(0, 2)
                            .map((field, index) => (
                              <li
                                key={index}
                                className="truncate"
                                title={field}
                              >
                                {field}
                              </li>
                            ))}
                          <li>
                            {node.column_count ?? 0}カラム · FK{" "}
                            {node.foreign_key_count ?? 0}件
                          </li>
                        </>
                      ) : null}
                    </ul>
                  )}
                </div>
              );
            })}
            {!editor && !nodes.length && canEdit && (
              <Button
                className="absolute top-12 left-10"
                onClick={() => onAdd?.()}
              >
                <PlusIcon /> 最初の設計を追加
              </Button>
            )}
          </div>
        </div>
        {editor && !nodes.length && (
          <p className="absolute inset-0 grid place-items-center text-sm text-muted-foreground pointer-events-none">
            表示する画面がありません。
          </p>
        )}
      </div>
      {nodes.length > 1 && (!editor || editor.minimap) && (
        <button
          type="button"
          onClick={(event) => {
            if (!sharedViewport || event.detail === 0) {
              fit();
              return;
            }
            const image = event.currentTarget.querySelector("svg");
            const transform = image?.getScreenCTM();
            if (!transform) return;
            const world = new DOMPoint(
              event.clientX,
              event.clientY,
            ).matrixTransform(transform.inverse());
            navigation.panTo({
              x: navigation.area.current.width / 2 - world.x * zoom,
              y: navigation.area.current.height / 2 - world.y * zoom,
            });
          }}
          onKeyDown={(event) => {
            if (
              !sharedViewport ||
              !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                event.key,
              )
            )
              return;
            event.preventDefault();
            const view = navigation.current.current;
            navigation.panTo({
              x:
                view.x +
                (event.key === "ArrowLeft"
                  ? 40
                  : event.key === "ArrowRight"
                    ? -40
                    : 0),
              y:
                view.y +
                (event.key === "ArrowUp"
                  ? 40
                  : event.key === "ArrowDown"
                    ? -40
                    : 0),
            });
          }}
          aria-label={
            sharedViewport
              ? "ミニマップで表示位置を移動"
              : "ミニマップから全体を表示"
          }
          title={sharedViewport ? "ミニマップで表示位置を移動" : undefined}
          className="absolute right-3 bottom-14 hidden h-16 w-26 overflow-hidden rounded border bg-background/90 shadow-sm sm:block"
        >
          <svg
            width="100%"
            height="100%"
            viewBox={
              bounds
                ? `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`
                : `0 0 ${width} ${height}`
            }
            aria-hidden="true"
          >
            {nodes.map((node) => {
              const position = point(node.id);
              return (
                <rect
                  key={node.id}
                  x={position.x}
                  y={position.y}
                  width={sizes.get(node.id)!.width}
                  height={sizes.get(node.id)!.height}
                  className={
                    selected.has(node.id)
                      ? "fill-primary"
                      : "fill-muted-foreground/45"
                  }
                  rx={10}
                />
              );
            })}
            {sharedViewport && (
              <rect
                x={-navigation.view.x / zoom}
                y={-navigation.view.y / zoom}
                width={navigation.area.current.width / zoom}
                height={navigation.area.current.height / zoom}
                className="fill-primary/10 stroke-primary"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
        </button>
      )}
      {editor?.arrangementHost && createPortal(arrange, editor.arrangementHost)}
      {editor?.routeHost &&
        activeRoute &&
        onRoute &&
        createPortal(
          <section className="space-y-2 border-t pt-3">
            <h3 className="text-xs font-semibold">図の経路</h3>
            <Button
              size="sm"
              variant="outline"
              aria-expanded={!!editingRoute}
              onClick={() =>
                setRouteEditing(
                  editingRoute ? undefined : edgeKey(activeRoute.edge),
                )
              }
            >
              接続経路を編集
            </Button>
            {!editingRoute && activeRoute.edge.route_placement?.route && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void saveRoute(null)}
              >
                自動経路に戻す
              </Button>
            )}
            {editingRoute && routeTools}
          </section>,
          editor.routeHost,
        )}
      {editor &&
      (saveFeedback ||
        layoutError ||
        resolved?.repaired.size ||
        invalidRoutes.length ||
        invalidManualRoutes.length ||
        smallOverview ||
        (crop && zoom === minimumZoom)) ? (
        <div className="absolute bottom-12 left-2 max-w-[min(90%,28rem)] space-y-1 rounded border bg-background p-2 text-xs shadow-sm">
          {saveFeedback}
          {canvasFeedback}
          {smallOverview && !crop && (
            <p>
              画面名を読むには拡大するか、左のツリーから対象を選んでください。
            </p>
          )}
          {crop && zoom === minimumZoom && (
            <p>
              最小倍率でも図が収まりません。機能グループを選ぶと範囲を絞れます。
            </p>
          )}
        </div>
      ) : null}
      <div
        className={cn(
          "flex items-center justify-between gap-1 border-t bg-background/95",
          editor ? "h-10 shrink-0 px-2" : "sticky bottom-0 flex-wrap p-2",
        )}
      >
        {!editor && canvasFeedback}
        {!editor && routeTools}
        <div
          className={cn(
            "flex items-center gap-1",
            databaseWorkspace && "min-w-0 flex-wrap",
          )}
        >
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="縮小"
            title="縮小"
            onClick={() => zoomButton(-0.1)}
          >
            <MinusIcon />
          </Button>
          {sharedViewport ? (
            <Button
              variant="ghost"
              size="sm"
              className="min-w-11 px-1 text-xs tabular-nums"
              title="標準倍率（100%）"
              aria-label={`表示倍率 ${Math.round(zoom * 100)}%。100%に戻す`}
              onClick={() => navigation.zoomTo(1)}
            >
              {Math.round(zoom * 100)}%
            </Button>
          ) : (
            <span className="min-w-11 text-center text-xs tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="拡大"
            title="拡大"
            onClick={() => zoomButton(0.1)}
          >
            <PlusIcon />
          </Button>
          {sharedViewport && (
            <select
              aria-label="倍率を指定"
              className="h-7 max-w-16 rounded border bg-background px-1 text-xs"
              value={
                [
                  0.1,
                  0.2,
                  0.5,
                  0.6,
                  0.75,
                  0.8,
                  1,
                  1.25,
                  1.5,
                  maximumZoom,
                ].includes(zoom)
                  ? zoom
                  : ""
              }
              onChange={(event) =>
                event.target.value &&
                navigation.zoomTo(Number(event.target.value))
              }
            >
              <option value="">倍率</option>
              {[0.1, 0.2, 0.5, 0.6, 0.75, 0.8, 1, 1.25, 1.5, maximumZoom].map(
                (level) => (
                  <option key={level} value={level}>
                    {level * 100}%
                  </option>
                ),
              )}
            </select>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={fit}
            title="図を画面に合わせる"
            aria-label="図を画面に合わせる"
          >
            <MaximizeIcon />{" "}
            {editor ? (
              <span className="hidden xl:inline">図を画面に合わせる</span>
            ) : (
              "全体表示"
            )}
          </Button>
          {(editor || !screenDiagram) && (
            <Button
              variant="ghost"
              size="sm"
              disabled={!selected.size}
              onClick={() => fitNodes("selected")}
              aria-label="選択にフィット"
              title="選択にフィット"
            >
              {editor ? (
                <>
                  <ScanIcon />
                  <span className="hidden xl:inline">選択にフィット</span>
                </>
              ) : (
                "選択にフィット"
              )}
            </Button>
          )}
          {!screenDiagram && (
            <>
              {onClearSelection && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy || (!selected.size && !selectedEdge)}
                  onClick={() => {
                    onClearSelection();
                    viewport.current?.focus({ preventScroll: true });
                  }}
                >
                  選択解除
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={!selected.size}
                onClick={() => fitNodes("around")}
              >
                周辺にフィット
              </Button>
            </>
          )}
          {!editor && !databaseWorkspace && arrange}
        </div>
        {editor ? (
          <span className="truncate text-xs text-muted-foreground">
            {nodes.length}{" "}
            {nodes.some((node) => node.id < 0) ? "グループ" : "画面"} /{" "}
            {visibleEdgeKeys.size} 遷移
            {referenceIds.size > 0 && `（参照 ${referenceIds.size}）`}
          </span>
        ) : screenDiagram ? (
          <div
            className="flex min-w-0 items-center gap-1 overflow-x-auto"
            aria-label="接続線を選択"
          >
            {connections
              .filter(
                (edge) =>
                  selected.has(edge.source_id) || selected.has(edge.target_id),
              )
              .map((edge) => (
                <Button
                  key={edge.id}
                  size="sm"
                  variant="outline"
                  onClick={() => onEdge(edge)}
                >
                  {edge.name || (edge.kind === "transition" ? "遷移" : "関連")}
                </Button>
              ))}
            {selectedNode && (
              <Button asChild size="sm" variant="ghost">
                <Link href={detailHref(selectedNode)}>設計を開く</Link>
              </Button>
            )}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">
            {nodes.length}テーブル · {connections.length}接続
          </span>
        )}
        {!editor && screenDiagram && connections.length > 0 && (
          <details className="min-w-0 text-xs">
            <summary className="cursor-pointer rounded px-2 py-1 focus-visible:outline-ring">
              遷移 {connections.length}件
              {invalidRoutes.length > 0 &&
                `・経路要確認 ${invalidRoutes.length}件`}
            </summary>
            <ul className="max-h-44 max-w-96 overflow-auto">
              {routes.map(({ edge, auto }) => (
                <li key={edgeKey(edge)}>
                  <button
                    type="button"
                    onClick={() => onEdge(edge)}
                    className="w-full px-2 py-1 text-left wrap-anywhere hover:bg-muted focus-visible:outline-ring"
                  >
                    {edge.name || "遷移"}
                    {!auto && "（経路要確認）"}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
  return (
    <GridContextMenu
      className="contents"
      targetFrom={diagramTarget}
      actions={(target) => (
        <>
          {target.kind === "node" && (
            <>
              <GridContextMenuItem
                afterClose
                onSelect={() => onSelect(target.id, false)}
              >
                対象を選択
              </GridContextMenuItem>
              {target.id > 0 && (!editor || editor.mode === "select") && (
                <GridContextMenuItem
                  afterClose
                  onSelect={() => {
                    const node = nodes.find(({ id }) => id === target.id);
                    if (node) openNode(node);
                  }}
                >
                  詳細を開く
                </GridContextMenuItem>
              )}
            </>
          )}
          {target.kind === "edge" && (
            <GridContextMenuItem
              afterClose
              onSelect={() => onEdge(target.edge)}
            >
              接続の詳細を開く
            </GridContextMenuItem>
          )}
          <GridContextMenuItem onSelect={fit}>
            図を画面に合わせる
          </GridContextMenuItem>
          {(editor || !screenDiagram) && selected.size > 0 && (
            <GridContextMenuItem onSelect={() => fitNodes("selected")}>
              選択にフィット
            </GridContextMenuItem>
          )}
          {onClearSelection && (selected.size > 0 || selectedEdge) && (
            <GridContextMenuItem
              disabled={busy}
              afterClose
              onSelect={onClearSelection}
            >
              選択解除
            </GridContextMenuItem>
          )}
        </>
      )}
    >
      {canvas}
    </GridContextMenu>
  );
}

function useCanvasViewport(
  projectId: number,
  sharedViewport: boolean,
  historical: boolean,
  viewScope: string,
  screenDiagram: boolean,
  viewport: React.RefObject<HTMLDivElement | null>,
) {
  const [zoomPreference, saveZoom] = useScreenViewPreference<number>(
    !sharedViewport && !historical ? projectId : 0,
    `zoom:${viewScope}`,
    1,
  );
  const [localZoom, setLocalZoom] = useState(1);
  const legacyZoom = historical
    ? localZoom
    : Math.min(1.8, Math.max(screenDiagram ? 0.2 : 0.08, zoomPreference));
  const setZoom = historical ? setLocalZoom : saveZoom;
  const [savedScroll, setSavedScroll] = useScreenViewPreference<string>(
    !sharedViewport && !historical ? projectId : 0,
    `pan:${viewScope}`,
    "0,0",
  );
  const releaseScroll = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    const [left, top] = savedScroll.split(",").map(Number);
    if (Number.isFinite(left) && Number.isFinite(top))
      viewport.current?.scrollTo(left, top);
  }, [savedScroll]);
  useEffect(() => () => clearTimeout(releaseScroll.current), []);

  return { legacyZoom, setZoom, setSavedScroll, releaseScroll };
}

"use client";

import Link from "next/link";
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
} from "react";
import {
  AppWindowIcon,
  ArrowRightIcon,
  GripIcon,
  MaximizeIcon,
  MinusIcon,
  PlusIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { MarkdownImage } from "@/components/shared/forms/markdown-image";
import { bodyImagePrefix } from "@/lib/markdown-body-images";
import { cn } from "@/lib/utils";
import type {
  DesignEdge,
  DesignNode,
  PlacementInput,
} from "@/lib/api/generated/model";
import { specificationCode, specificationHref } from "../../lib/specification";
import { screenKinds } from "../../lib/workspace";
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
  viewScope = "fixed",
}: {
  projectId: number;
  nodes: DiagramNode[];
  edges: DesignEdge[];
  selected: Set<number>;
  onSelect: (id: number, multiple: boolean) => void;
  onEdge: (edge: DesignEdge) => void;
  onConnect?: (sourceId: number, targetId?: number) => void;
  onPlace: (positions: PlacementInput[]) => void;
  onAdd?: (position?: Position) => void;
  canEdit: boolean;
  busy: boolean;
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
}) {
  const markerId = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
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
  const [zoomPreference, saveZoom] = useScreenViewPreference<number>(
    screenDiagram ? projectId : 0,
    `zoom:${viewScope}`,
    1,
  );
  const [localZoom, setLocalZoom] = useState(1);
  const zoom = screenDiagram
    ? Math.min(1.8, Math.max(0.2, zoomPreference))
    : localZoom;
  const setZoom = screenDiagram ? saveZoom : setLocalZoom;
  const [savedScroll, setSavedScroll] = useScreenViewPreference<string>(
    screenDiagram ? projectId : 0,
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
  const positions = useMemo(
    () =>
      resolved?.placed ??
      new Map(
        nodes.map((node, index) => [
          node.id,
          {
            ...sizes.get(node.id)!,
            ...(node.placement ?? defaultPosition(index)),
          },
        ]),
      ),
    [resolved, nodes, sizes],
  );
  const detailHref = (node: DiagramNode) => {
    const href = specificationHref(projectId, node.id);
    return historical ? `${href}?tab=history&version=${node.version}` : href;
  };
  const selectedNode =
    selected.size === 1 && nodes.find((node) => selected.has(node.id));
  const point = useCallback(
    (id: number): Position => {
      const start = positions.get(id) ?? defaultPosition(0);
      return offset?.ids.has(id)
        ? {
            x: Math.max(0, start.x + offset.x),
            y: Math.max(0, start.y + offset.y),
          }
        : start;
    },
    [offset, positions],
  );
  const width = Math.max(
    780,
    ...nodes.map((node) => point(node.id).x + sizes.get(node.id)!.width + 52),
  );
  const height = Math.max(
    520,
    ...nodes.map((node) => point(node.id).y + sizes.get(node.id)!.height + 88),
  );
  const save = (entries: Iterable<[number, Position]>) => {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const values = Array.from(entries, ([specification_id, { x, y }]) => ({
      x,
      y,
      specification_id,
      version: byId.get(specification_id)?.placement?.version ?? 0,
    }));
    if (values.length) onPlace(values);
  };
  function start(event: PointerEvent<HTMLButtonElement>, node: DiagramNode) {
    if (event.button !== 0 || busy || !canEdit || referenceIds.has(node.id))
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
    if (!delta || busy) return;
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
    if (target !== undefined || stage.current?.contains(underPointer))
      onConnect?.(drag.sourceId, target);
  }
  const fit = () => {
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
  const labels = useMemo(
    () =>
      placeScreenLabels(
        routes.flatMap(({ edge, auto }) =>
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
    [routes, obstacles, textSizes],
  );
  const activeRoute = routes.find(
    ({ edge }) => selectedEdge && edgeKey(edge) === edgeKey(selectedEdge),
  );
  const activeDraft =
    selectedEdge && routeDraft?.key === edgeKey(selectedEdge)
      ? routeDraft.route
      : undefined;
  const previewSource = connection && rectangles.get(connection.sourceId);
  const previewTarget =
    connection?.targetId === undefined
      ? undefined
      : rectangles.get(connection.targetId);
  const previewPath =
    connection &&
    previewSource &&
    screenDiagram &&
    (previewTarget
      ? routeConnection(previewSource, previewTarget, obstacles, { vertical })
          ?.points
      : orthogonalPreview(
          previewSource,
          { x: Math.round(connection.x), y: Math.round(connection.y) },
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
    if (!activeRoute || !onRoute) return;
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

  return (
    <div className="relative min-w-0 overflow-hidden bg-muted/25">
      <div
        ref={viewport}
        className="h-[min(64dvh,46rem)] min-h-80 overflow-auto overscroll-contain"
        aria-label="設計図キャンバス"
        tabIndex={0}
        onScroll={
          screenDiagram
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
      >
        <div
          className="relative"
          style={{ width: width * zoom, height: height * zoom }}
        >
          <div
            ref={stage}
            className="absolute origin-top-left touch-none bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[16px_16px]"
            style={{ width, height, transform: `scale(${zoom})` }}
            onPointerDown={(event) => {
              const area = viewport.current;
              if (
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
              if (!canEdit || event.target !== event.currentTarget) return;
              const rect = event.currentTarget.getBoundingClientRect();
              onAdd?.({
                x: Math.round((event.clientX - rect.left) / zoom),
                y: Math.round((event.clientY - rect.top) / zoom),
              });
            }}
          >
            <svg
              className="pointer-events-none absolute inset-0 text-muted-foreground"
              width={width}
              height={height}
              aria-hidden="true"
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
              </defs>
              {routes.map(({ edge, auto }) => {
                if (!auto) return null;
                const isActive = activeRoute?.edge === edge;
                const related =
                  isActive ||
                  selected.has(edge.source_id) ||
                  selected.has(edge.target_id);
                const d =
                  routes.length <= 300 && !offset
                    ? crossingPath(
                        auto.points,
                        routes
                          .filter((value) => value.edge !== edge && value.auto)
                          .map((value) => value.auto!.points),
                      )
                    : polylinePath(auto.points);
                const label = labels.get(edgeKey(edge));
                return (
                  <g
                    key={edgeKey(edge)}
                    className={cn(
                      related && "text-primary",
                      selected.size > 0 && !related && "opacity-40",
                    )}
                  >
                    {edge.name && <title>{edge.name}</title>}
                    <path
                      data-screen-edge-id={edge.id}
                      data-source-id={edge.source_id}
                      data-target-id={edge.target_id}
                      data-source-port={auto.route.source_port}
                      data-target-port={auto.route.target_port}
                      d={d}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={isActive ? 2.7 : 1.5}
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
                      markerEnd={`url(#${markerId})`}
                    />
                    <path
                      className="pointer-events-auto cursor-pointer"
                      d={d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={12}
                      onClick={() => {
                        setRouteError(undefined);
                        setSegmentIndex(0);
                        onEdge(edge);
                      }}
                    />
                    {label && (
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
              {!screenDiagram &&
                [...parallelEdges.values()].flatMap((parallel) =>
                  parallel.map((edge, index) => {
                    const from = point(edge.source_id);
                    const to = point(edge.target_id);
                    const related =
                      selected.has(edge.source_id) ||
                      selected.has(edge.target_id);
                    const curve = (index - (parallel.length - 1) / 2) * 18;
                    const forward = to.x >= from.x;
                    const sourceX = from.x + (forward ? nodeWidth : 0);
                    const sourceY = from.y + 36;
                    const targetX = to.x + (forward ? 0 : nodeWidth);
                    const targetY = to.y + 36;
                    const direction = forward ? 1 : -1;
                    const d =
                      edge.source_id === edge.target_id
                        ? `M ${sourceX} ${sourceY} C ${sourceX + 112 + curve} ${sourceY - 110}, ${targetX - 112 - curve} ${targetY - 110}, ${targetX} ${targetY}`
                        : `M ${sourceX} ${sourceY} C ${sourceX + 64 * direction} ${sourceY + curve}, ${targetX - 64 * direction} ${targetY + curve}, ${targetX} ${targetY}`;
                    return (
                      <path
                        key={edge.id}
                        d={d}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={related ? 2.5 : 1.4}
                        className={cn(related && "text-primary")}
                        strokeDasharray={
                          edge.kind === "logical" ? "5 4" : undefined
                        }
                        markerEnd={`url(#${markerId})`}
                      />
                    );
                  }),
                )}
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
                node.kind === "database" && !logical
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
                      "border-primary ring-2 ring-primary/20",
                    connection?.targetId === node.id &&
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
                    {canEdit && !reference && (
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
                      aria-pressed={selected.has(node.id)}
                      className={cn(
                        "flex min-w-0 flex-1 flex-col rounded p-2 text-left focus-visible:outline-ring",
                        previewNodes ? "gap-0.5" : "gap-1",
                      )}
                      onClick={(event) => {
                        if (!onActivate?.(node.id))
                          onSelect(node.id, event.shiftKey);
                      }}
                      onDoubleClick={() => {
                        if (onOpen) onOpen(node.id);
                        else window.location.assign(detailHref(node));
                      }}
                    >
                      <span className="font-mono text-xs text-muted-foreground">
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
                  {onConnect && canEdit && !reference && (
                    <button
                      type="button"
                      aria-label={`${title}から${node.kind === "screen" ? "遷移先" : "テーブル"}を接続`}
                      className={cn(
                        "absolute top-1/2 -right-3 z-10 grid size-7 -translate-y-1/2 cursor-crosshair touch-none place-items-center rounded-full border border-primary bg-background text-primary shadow-xs select-none focus-visible:ring-2 focus-visible:ring-primary [-webkit-user-select:none]",
                        screenDiagram &&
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
                        event.currentTarget.setPointerCapture(event.pointerId);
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
                    <ul className="border-t px-2 py-1 font-mono text-xs">
                      {node.field_labels.slice(0, 3).map((field, index) => (
                        <li key={index} className="truncate" title={field}>
                          {field}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
            {!nodes.length && canEdit && (
              <Button
                className="absolute top-12 left-10"
                onClick={() => onAdd?.()}
              >
                <PlusIcon /> 最初の設計を追加
              </Button>
            )}
          </div>
        </div>
      </div>
      {nodes.length > 1 && (
        <button
          type="button"
          onClick={fit}
          aria-label="ミニマップから全体を表示"
          className="absolute right-3 bottom-14 hidden h-16 w-26 overflow-hidden rounded border bg-background/90 shadow-sm sm:block"
        >
          <svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${width} ${height}`}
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
          </svg>
        </button>
      )}
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t bg-background/95 p-2">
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
        {activeRoute && onRoute && (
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
                    onChange={(event) =>
                      setSegmentIndex(Number(event.target.value))
                    }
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
                    const index = Math.min(
                      segmentIndex,
                      route.points.length - 2,
                    );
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
                    const index = Math.min(
                      segmentIndex,
                      route.points.length - 2,
                    );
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
                        setRouteError(
                          "指定した辺に接続できる経路がありません。",
                        );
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
                disabled={busy}
                onClick={() => void saveRoute(null)}
              >
                自動経路に戻す
              </Button>
            )}
            <Button
              size="sm"
              disabled={busy || !activeDraft || !activeRoute.routed}
              onClick={() => activeDraft && void saveRoute(activeDraft)}
            >
              経路を保存
            </Button>
          </div>
        )}
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="縮小"
            onClick={() => setZoom((value) => Math.max(0.2, value - 0.1))}
          >
            <MinusIcon />
          </Button>
          <span className="min-w-11 text-center text-xs tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="拡大"
            onClick={() => setZoom((value) => Math.min(1.8, value + 0.1))}
          >
            <PlusIcon />
          </Button>
          <Button variant="ghost" size="sm" onClick={fit}>
            <MaximizeIcon /> 全体表示
          </Button>
          {canEdit && (
            <Button
              variant="ghost"
              size="sm"
              disabled={
                busy || !nodes.length || nodes.length - referenceIds.size > 100
              }
              title={
                screenDiagram
                  ? "この図で編集できる画面の配置を整列します。100画面を超える場合は機能別で整列してください。"
                  : undefined
              }
              onClick={() => {
                const editable = nodes.filter(
                  (node) => !referenceIds.has(node.id),
                );
                setPreviousLayout(
                  new Map(editable.map((node) => [node.id, point(node.id)])),
                );
                const proposed =
                  defaults &&
                  resolveScreenPositions(
                    sizes,
                    defaults,
                    new Map(
                      [...referenceIds]
                        .filter((id) => positions.has(id))
                        .map((id) => [id, point(id)]),
                    ),
                    vertical,
                  ).placed;
                save(
                  editable.map((node, index) => [
                    node.id,
                    proposed?.get(node.id) ?? defaultPosition(index),
                  ]),
                );
              }}
            >
              自動整列
            </Button>
          )}
          {canEdit && previousLayout && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                save(previousLayout);
                setPreviousLayout(undefined);
              }}
            >
              整列を元に戻す
            </Button>
          )}
        </div>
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
        {screenDiagram && connections.length > 0 && (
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
                    className="w-full px-2 py-1 text-left break-words hover:bg-muted focus-visible:outline-ring"
                    onClick={() => onEdge(edge)}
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
}

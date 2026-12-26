"use client";

import { diagramScope } from "@/features/specifications/lib/design-view";
import { useProjectViewKey } from "@/hooks/use-project-view-preference";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRightIcon,
  ChevronLeftIcon,
  EllipsisIcon,
  HandIcon,
  HistoryIcon,
  ListIcon,
  MessageSquareIcon,
  MousePointer2Icon,
  PanelLeftIcon,
  PlusIcon,
  Settings2Icon,
  WaypointsIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SourceCommentTabs } from "@/features/artifact-publications/components/source-comment-tabs";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import type {
  CollectionRead,
  DesignDiagram,
  DesignEdge,
  DesignNode,
} from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/api/error";
import { readRevision, readSpecification } from "../../lib/api";
import {
  groupOverview,
  readScreenCandidates,
  readDesignGraph,
} from "../../lib/screen-graph";
import {
  useScreenPaneWidth,
  useScreenViewPreference,
} from "../../lib/screen-view-preference";
import {
  specificationCode,
  specificationKeys,
  statusLabels,
} from "../../lib/specification";
import { designKey, screenKinds } from "../../lib/workspace";
import { SpecificationReview } from "../specification-review";
import { DesignCanvas } from "./design-canvas";
import { ScreenDiagramReview } from "./screen-diagram-review";
import { DiagramAction } from "./diagram-action";
import { DiagramWorkspacePane } from "./diagram-workspace-pane";
import { DesignWorkspaceShell } from "./design-workspace-shell";
import {
  DesignDiagramToolbar,
  DiagramFocusAction,
} from "./design-diagram-toolbar";
import {
  DesignInspectorContent,
  DesignInspectorPane,
} from "./design-inspector-shell";
import type { TreeScreen } from "../../lib/screen-tree";
import {
  DiagramMemberships,
  DiagramTree,
  type GroupChange,
} from "./diagram-groups";
import {
  formSelect,
  modeName,
  screenName,
  TransitionForm,
  TransitionList,
  transitionKey,
  transitionName,
} from "./diagram-transitions";
import { DesignReviewRequestDialog } from "./design-review-requests";
import { ClassifyScreensDialog } from "./classify-screens-dialog";

type Mode = "select" | "pan" | "connect";
type Selection =
  | { kind: "screens"; ids: Set<number> }
  | { kind: "edge"; key: string; fallback: DesignEdge; reveal: boolean }
  | { kind: "aggregate"; source: string; target: string }
  | { kind: "group"; id: string };
type InspectorReturn = {
  context: string;
  selection?: Exclude<Selection, { kind: "edge" }>;
  tab: string;
  diagramReview: boolean;
  jumped: string;
  scroll: number;
  focus?: HTMLElement | SVGElement;
  focusKey?: string;
  restoreViewport?: () => void;
};
type Connection = { sourceId: number; targetId?: number; edge?: DesignEdge };
const emptySelection = new Set<number>();
const emptyEdges: DesignEdge[] = [];
const emptyNodes: DesignNode[] = [];
const emptyReferences = new Set<number>();

const compactTreeQuery = "(width < 64rem)";
function subscribeCompactTree(listener: () => void) {
  const query = window.matchMedia(compactTreeQuery);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

export function ScreenDiagramEditor({
  projectId,
  view,
  renderAlternate,
  rightPane,
  onPaneDeparture,
  listGroup,
  listUnclassified,
  listGuard,
  workspaceGuardRef,
  onListScopeChange,
  groupId,
  screenId,
  expanded,
  canEdit,
  canCreate,
  groups,
  graph,
  loading,
  graphError,
  onRetry,
  onNavigate,
  detailHref,
  onOpen,
  onAddScreen,
  createdId,
  onPlace,
  onRoute,
  busy,
  saveNotice,
  onSave,
  footerAlert,
  dialogs,
  groupStatus,
}: {
  projectId: number;
  view: "diagram" | "list" | "layouts";
  renderAlternate: (diagramReturn: ReactNode) => ReactNode;
  rightPane?: ReactNode;
  onPaneDeparture?: () => boolean;
  listGroup: string;
  listUnclassified: boolean;
  listGuard: MutableRefObject<(() => boolean) | null>;
  workspaceGuardRef: MutableRefObject<(() => boolean) | null>;
  onListScopeChange: () => void;
  groupId: string;
  screenId?: number;
  expanded: boolean;
  canEdit: boolean;
  canCreate: boolean;
  groups: CollectionRead[];
  graph?: DesignDiagram;
  loading: boolean;
  graphError?: Error | null;
  onRetry: () => void;
  onNavigate: (updates: Record<string, string>) => void;
  detailHref: (id: number) => string;
  onOpen: (id: number) => void;
  onAddScreen: () => void;
  createdId?: number;
  onPlace: ComponentProps<typeof DesignCanvas>["onPlace"];
  onRoute: ComponentProps<typeof DesignCanvas>["onRoute"];
  busy: boolean;
  saveNotice: ComponentProps<typeof DesignCanvas>["saveNotice"];
  onSave: () => Promise<void>;
  footerAlert?: ReactNode;
  dialogs?: ReactNode;
  groupStatus?: ReactNode;
}) {
  const { collapsed, contextKey } = diagramScope(groupId, screenId, expanded);
  const selectionReturnKey = useProjectViewKey(
    projectId,
    `diagram-return:${contextKey}`,
  ).key;
  const [common, setCommon] = useScreenViewPreference<boolean>(
    projectId,
    "common",
    false,
  );
  const [labels, setLabels] = useScreenViewPreference<boolean>(
    projectId,
    "diagram-labels",
    true,
  );
  const [minimap, setMinimap] = useScreenViewPreference<boolean>(
    projectId,
    "diagram-minimap",
    true,
  );
  const [vertical, setVertical] = useScreenViewPreference<boolean>(
    projectId,
    "vertical",
    false,
  );
  const [previewNodes, setPreviewNodes] = useScreenViewPreference<boolean>(
    projectId,
    "preview",
    false,
  );
  const [trackpad, setTrackpad] = useScreenViewPreference<boolean>(
    projectId,
    "diagram-trackpad",
    false,
  );
  const {
    compactTree,
    setOverlayOpen,
    treeChoice,
    setTreeChoice,
    treeSize,
    inspectorSize,
  } = useDiagramPanes(projectId);
  const [storedMode, setMode] = useState<Mode>("select");
  const mode =
    storedMode === "connect" && (collapsed || !canEdit) ? "select" : storedMode;
  const [selection, setSelection] = useState<Selection>();
  const [focus, setFocus] = useState<{ id: number; token: number } | null>(
    null,
  );
  const focusSequence = useRef(0);
  const [inspectorTab, setInspectorTab] = useState("summary");
  const [routeHost, setRouteHost] = useState<HTMLDivElement | null>(null);
  const [arrangementHost, setArrangementHost] = useState<HTMLDivElement | null>(
    null,
  );
  const [listOpen, setListOpen] = useState(false);
  const [projectWide, setProjectWide] = useState(false);
  const [visible, setVisible] = useState<Set<string>>(new Set());
  const [connection, setConnection] = useState<Connection>();
  const [connectionDirty, setConnectionDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [routeDirty, setRouteDirty] = useState(false);
  const [routeOpen, setRouteOpen] = useState(false);
  const [reviewDirty, setReviewDirty] = useState(false);
  const [diagramReview, setDiagramReview] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const workspace = useRef<HTMLElement>(null);
  const [treeScroll, saveTreeScroll] = useScreenViewPreference<number>(
    projectId,
    "tree-scroll",
    0,
  );
  const treeScrollElement = useRef<HTMLDivElement>(null);
  const treePaneId = useId();
  const treeToggleButton = useRef<HTMLButtonElement>(null);
  const treeSearch = useRef<HTMLInputElement>(null);
  const initialTreeScroll = useRef(treeScroll);
  useLayoutEffect(() => {
    if (treeScrollElement.current)
      treeScrollElement.current.scrollTop = initialTreeScroll.current;
  }, [treeChoice]);
  const inspectorBody = useRef<HTMLDivElement>(null);
  const lastInspectorFocus = useRef<HTMLElement>(null);
  const [returnTo, setReturnTo] = useState<InspectorReturn>();
  const navigationRevision = useRef(0);
  const restore = useRef<InspectorReturn>(undefined);
  const captureViewport = useRef<(() => () => void) | null>(null);
  const setCaptureViewport = useCallback((value: (() => () => void) | null) => {
    captureViewport.current = value;
  }, []);
  const [restoreTick, setRestoreTick] = useState(0);
  const [returnNotice, setReturnNotice] = useState("");
  useLayoutEffect(() => {
    const target = restore.current;
    if (!target) return;
    restore.current = undefined;
    const frame = requestAnimationFrame(() => {
      if (inspectorBody.current)
        inspectorBody.current.scrollTop = target.scroll;
      const focus = target.focus?.isConnected
        ? target.focus
        : target.focusKey
          ? [
              ...(workspace.current?.querySelectorAll<HTMLElement>(
                "[data-inspector-origin]",
              ) ?? []),
            ].find((node) => node.dataset.inspectorOrigin === target.focusKey)
          : undefined;
      (
        focus ??
        workspace.current?.querySelector<HTMLElement>(
          '[aria-label="設計図キャンバス"]',
        )
      )?.focus({ preventScroll: true });
      target.restoreViewport?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [restoreTick]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmExpand, setConfirmExpand] = useState(false);
  const [groupChange, setGroupChange] = useState<GroupChange | null>(null);
  const [classify, setClassify] = useState(false);
  const [choice, setChoice] = useState<TreeScreen>();
  const [sourceChoice, setSourceChoice] = useState(false);
  const [sourceSearch, setSourceSearch] = useState("");
  const [jumped, setJumped] = useState("");
  const expectedContext = useRef<string | null>(null);
  const contextSeen = useRef(contextKey);
  const handledCreated = useRef<number>(undefined);
  const cancelConnect = useRef<(() => boolean) | null>(null);
  const setCancelConnect = useCallback((value: (() => boolean) | null) => {
    cancelConnect.current = value;
  }, []);
  const cancelRoute = useRef<(() => void) | null>(null);
  const setCancelRoute = useCallback((callback: (() => void) | null) => {
    cancelRoute.current = callback;
  }, []);

  const interrupted = saving || routeDirty || reviewDirty || connectionDirty;
  useEffect(() => {
    if (!interrupted) return;
    const prevent = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [interrupted]);

  const allowSwitch = useCallback(() => {
    if (saving || (routeOpen && busy) || onPaneDeparture?.() === false)
      return false;
    if (
      (connectionDirty || routeDirty || reviewDirty) &&
      !window.confirm("保存していない変更を取り消しますか？")
    )
      return false;
    navigationRevision.current++;
    setConnection(undefined);
    if (routeOpen) cancelRoute.current?.();
    setRouteDirty(false);
    setReviewDirty(false);
    return true;
  }, [
    busy,
    connectionDirty,
    reviewDirty,
    routeDirty,
    routeOpen,
    saving,
    onPaneDeparture,
  ]);

  const allowWorkspaceDeparture = useCallback(
    () => listGuard.current?.() !== false && allowSwitch(),
    [allowSwitch, listGuard],
  );
  useLayoutEffect(() => {
    workspaceGuardRef.current = allowWorkspaceDeparture;
    return () => {
      if (workspaceGuardRef.current === allowWorkspaceDeparture)
        workspaceGuardRef.current = null;
    };
  }, [allowWorkspaceDeparture, workspaceGuardRef]);

  function reset() {
    setReturnTo(undefined);
    setReturnNotice("");
    setSelection(undefined);
    setFocus(null);
    setDiagramReview(false);
    setConnection(undefined);
    setInspectorTab("summary");
  }

  function clear() {
    if (!allowSwitch()) return;
    reset();
    workspace.current
      ?.querySelector<HTMLElement>('[aria-label="設計図キャンバス"]')
      ?.focus({ preventScroll: true });
  }

  function focusScreen(id: number) {
    focusSequence.current++;
    setFocus({ id, token: focusSequence.current });
  }

  useEffect(() => {
    if (contextSeen.current === contextKey) return;
    contextSeen.current = contextKey;
    setReturnTo(undefined);
    if (expectedContext.current === contextKey) expectedContext.current = null;
    else {
      reset();
      setConnection(undefined);
    }
  }, [contextKey]);

  const all = useQuery({
    queryKey: [...designKey(projectId), "diagram-project-transitions"],
    queryFn: ({ signal }) =>
      readDesignGraph(projectId, { kind: "screen", page_size: 100 }, signal),
    enabled: listOpen && projectWide && !collapsed,
  });
  const sourceTerm = useDeferredValue(sourceSearch.trim());
  const availableSources = useQuery({
    queryKey: [...designKey(projectId), "diagram-source-search", sourceTerm],
    queryFn: ({ signal }) =>
      readScreenCandidates(projectId, sourceTerm, signal),
    enabled: sourceChoice,
    retry: false,
  });
  const rawNodes = graph?.nodes ?? emptyNodes;
  const rawEdges = graph?.edges ?? emptyEdges;
  const currentNodes = useMemo(
    () => new Map(rawNodes.map((node) => [node.id, node])),
    [rawNodes],
  );
  const catalog = useMemo(
    () =>
      new Map(
        [...(all.data?.nodes ?? []), ...rawNodes].map((node) => [
          node.id,
          node,
        ]),
      ),
    [all.data?.nodes, rawNodes],
  );
  const canvasData = useMemo(() => {
    const admissible = new Set(
      rawNodes
        .filter(
          (node) =>
            !node.placement?.hidden &&
            (common || node.subtype !== "layout" || node.id === screenId),
        )
        .map((node) => node.id),
    );
    const edges = rawEdges.filter(
      (edge) =>
        (common || !edge.common) &&
        admissible.has(edge.source_id) &&
        admissible.has(edge.target_id),
    );
    const reference = new Set(graph?.reference_ids ?? []);
    const connected = new Set(
      edges.flatMap((edge) => [edge.source_id, edge.target_id]),
    );
    const nodes = rawNodes.filter(
      (node) =>
        admissible.has(node.id) &&
        (!reference.has(node.id) || connected.has(node.id)),
    );
    return {
      nodes,
      edges,
      reference: new Set(
        nodes.filter((node) => reference.has(node.id)).map((node) => node.id),
      ),
    };
  }, [rawNodes, rawEdges, graph?.reference_ids, common, screenId]);
  const aggregate = useMemo(
    () =>
      collapsed
        ? groupOverview(canvasData.nodes, canvasData.edges, groups)
        : null,
    [collapsed, canvasData, groups],
  );
  const groupNodes = useMemo(
    () =>
      new Map([...(aggregate?.groups ?? [])].map(([id, group]) => [group, id])),
    [aggregate],
  );
  const displayed = aggregate?.nodes ?? canvasData.nodes;
  const diagramEdges = aggregate?.edges ?? canvasData.edges;
  const drawnIds = useMemo(
    () => new Set(displayed.map((node) => node.id)),
    [displayed],
  );
  const viewEdges =
    listOpen && projectWide && !collapsed
      ? (all.data?.edges ?? emptyEdges)
      : rawEdges;
  const allEdges = useMemo(
    () =>
      new Map(
        [...(all.data?.edges ?? []), ...rawEdges].map((edge) => [
          transitionKey(edge),
          edge,
        ]),
      ),
    [all.data?.edges, rawEdges],
  );

  useEffect(() => {
    if (
      !createdId ||
      handledCreated.current === createdId ||
      !currentNodes.has(createdId)
    )
      return;
    handledCreated.current = createdId;
    if (collapsed) {
      onNavigate({
        screen: String(createdId),
        group: "",
        expanded: "",
        view: "diagram",
      });
      expectedContext.current = `screen:${createdId}`;
    }
    setSelection({ kind: "screens", ids: new Set([createdId]) });
    focusSequence.current++;
    setFocus({ id: createdId, token: focusSequence.current });
  }, [createdId, collapsed, currentNodes, onNavigate]);

  useEffect(() => {
    if (view !== "diagram" || loading || !graph || !selectionReturnKey) return;
    let saved: string | null;
    try {
      saved = window.sessionStorage.getItem(selectionReturnKey);
    } catch {
      return;
    }
    if (!saved) return;
    const frame = requestAnimationFrame(() => {
      try {
        window.sessionStorage.removeItem(selectionReturnKey);
        const value: unknown = JSON.parse(saved);
        if (!Array.isArray(value)) return;
        const ids = value.filter(
          (id): id is number =>
            typeof id === "number" &&
            (drawnIds.has(id) ||
              currentNodes.get(id)?.placement?.hidden === true),
        );
        if (ids.length) setSelection({ kind: "screens", ids: new Set(ids) });
      } catch {
        // The diagram remains available when session storage is blocked.
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [currentNodes, drawnIds, graph, loading, selectionReturnKey, view]);

  useEffect(() => {
    if (loading || !graph || expectedContext.current) return;
    setSelection((previous) => {
      if (!previous) return previous;
      if (previous.kind === "screens") {
        const ids = [...previous.ids].filter(
          (id) => drawnIds.has(id) || currentNodes.get(id)?.placement?.hidden,
        );
        return ids.length === previous.ids.size
          ? previous
          : ids.length
            ? { kind: "screens", ids: new Set(ids) }
            : undefined;
      }
      if (
        previous.kind === "aggregate" &&
        !aggregate?.transitions.has(
          `${groupNodes.get(previous.source)}:${groupNodes.get(previous.target)}`,
        )
      )
        return undefined;
      if (previous.kind === "group" && !groupNodes.has(previous.id))
        return undefined;
      if (
        previous.kind === "edge" &&
        !graph.has_more_references &&
        currentNodes.has(previous.fallback.source_id) &&
        !canvasData.reference.has(previous.fallback.source_id) &&
        !allEdges.has(previous.key)
      )
        return undefined;
      return previous;
    });
  }, [
    loading,
    graph,
    drawnIds,
    aggregate,
    groupNodes,
    allEdges,
    currentNodes,
    canvasData.reference,
  ]);
  const active =
    selection?.kind === "screens" && selection.ids.size === 1
      ? currentNodes.get([...selection.ids][0])
      : undefined;
  const groupNode =
    selection?.kind === "group"
      ? displayed.find((node) => node.id === groupNodes.get(selection.id))
      : undefined;
  const groupRow =
    groupNode &&
    groups.find((item) => item.id === aggregate?.groups.get(groupNode.id));
  const activeEdge =
    selection?.kind === "edge"
      ? (allEdges.get(selection.key) ?? selection.fallback)
      : undefined;
  const aggregateEdge =
    selection?.kind === "aggregate"
      ? diagramEdges.find(
          (item) =>
            item.source_id === groupNodes.get(selection.source) &&
            item.target_id === groupNodes.get(selection.target),
        )
      : undefined;
  const selected =
    selection?.kind === "screens"
      ? selection.ids
      : groupNode
        ? new Set([groupNode.id])
        : emptySelection;
  const hasInspector = !!(
    connection ||
    active ||
    activeEdge ||
    groupNode ||
    aggregateEdge ||
    selected.size > 1 ||
    diagramReview
  );
  const activeGroup = groups.find((item) => item.id === groupId);
  const context = screenId
    ? screenName(catalog, screenId)
    : (activeGroup?.name ?? (expanded ? "全画面展開" : "全体構成"));
  const showTree = treeChoice !== "closed";
  const scopeDescription = screenId
    ? "画面別遷移図"
    : groupId
      ? "機能別遷移図"
      : expanded
        ? "画面遷移図"
        : "機能グループの集約図";
  const showWideInspector = hasInspector && (!listOpen || jumped !== "list");

  function navigate(updates: Record<string, string>, preserve?: string) {
    if (!allowSwitch()) return;
    setGroupChange(null);
    if (!preserve) reset();
    expectedContext.current = preserve ?? null;
    onNavigate(updates);
  }

  function openGroup(id: string) {
    if (view === "list" && listGuard.current?.() === false) return;
    if (id && view === "list") {
      onListScopeChange();
      onNavigate({ group: id, unclassified: "", page: "1" });
      return;
    }
    navigate({
      group: id,
      screen: "",
      expanded: "",
      view: "diagram",
      unclassified: "",
    });
  }

  function openView(next: string) {
    if (!allowWorkspaceDeparture()) return;
    setReturnTo(undefined);
    setReturnNotice("");
    const changesListScope =
      next === "unclassified" || (next === "list" && view === "list");
    if (changesListScope) onListScopeChange();
    onNavigate({
      ...(changesListScope && { page: "1" }),
      group: next === "list" && view !== "list" ? listGroup : "",
      screen: "",
      expanded: "",
      view: next === "unclassified" ? "list" : next,
      unclassified:
        next === "unclassified" ||
        (next === "list" && view !== "list" && listUnclassified)
          ? "1"
          : "",
    });
  }

  function toggleTree() {
    setTreeChoice(showTree ? "closed" : "open");
    if (compactTree && !showTree)
      requestAnimationFrame(() =>
        treeSearch.current?.focus({ preventScroll: true }),
      );
  }

  function closeCompactTree() {
    setTreeChoice("closed");
    treeToggleButton.current?.focus({ preventScroll: true });
  }

  function openScreenGraph(id: number, edge?: DesignEdge) {
    if (!allowSwitch()) return;
    expectedContext.current =
      contextKey === `screen:${id}` ? null : `screen:${id}`;
    setDiagramReview(false);
    setInspectorTab("summary");
    setSelection(
      edge
        ? {
            kind: "edge",
            key: transitionKey(edge),
            fallback: edge,
            reveal: true,
          }
        : { kind: "screens", ids: new Set([id]) },
    );
    if (!edge) focusScreen(id);
    onNavigate({
      screen: String(id),
      group: "",
      expanded: "",
      view: "diagram",
      unclassified: "",
    });
  }

  function selectScreen(id: number, multiple = false) {
    if (!allowSwitch()) return false;
    setReturnTo(undefined);
    setDiagramReview(false);
    setInspectorTab("summary");
    setJumped("inspector");
    setFocus(null);
    if (id < 0) {
      const group = aggregate?.groups.get(id);
      if (group === undefined) return false;
      setSelection({ kind: "group", id: group });
      return true;
    }
    const next =
      multiple && selection?.kind === "screens"
        ? new Set(selection.ids)
        : new Set<number>();
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelection(next.size ? { kind: "screens", ids: next } : undefined);
    if (!multiple) focusScreen(id);
    return true;
  }

  function focusFromTree(
    node: TreeScreen,
    treeGroup: string,
    multiple = false,
    forcedGroup?: string,
  ) {
    if (drawnIds.has(node.id) || currentNodes.get(node.id)?.placement?.hidden) {
      if (selectScreen(node.id, multiple) && multiple) focusScreen(node.id);
      return;
    }
    const candidates = node.group_ids ?? [];
    if (!forcedGroup && !treeGroup && candidates.length > 1) {
      setChoice(node);
      return;
    }
    const next =
      forcedGroup ??
      (candidates.includes(groupId) ? groupId : treeGroup || candidates[0]);
    if (!next) {
      openScreenGraph(node.id);
      return;
    }
    if (!allowSwitch()) return;
    expectedContext.current = next;
    setDiagramReview(false);
    setInspectorTab("summary");
    setJumped("inspector");
    setSelection({ kind: "screens", ids: new Set([node.id]) });
    focusScreen(node.id);
    onNavigate({
      group: next,
      screen: "",
      expanded: "",
      view: "diagram",
      unclassified: "",
    });
  }

  function selectEdge(
    edge: DesignEdge,
    reveal = false,
    aggregated = false,
    origin?: HTMLElement,
  ) {
    if (!allowSwitch()) return;
    if (aggregated) {
      setReturnTo(undefined);
    } else if (selection?.kind !== "edge") {
      const focused = document.activeElement;
      const priorInspectorFocus = lastInspectorFocus.current;
      const trigger =
        origin ??
        ((focused instanceof HTMLElement || focused instanceof SVGElement) &&
        workspace.current?.contains(focused)
          ? focused
          : priorInspectorFocus?.isConnected
            ? priorInspectorFocus
            : undefined);
      setReturnTo({
        context: contextKey,
        selection,
        tab: inspectorTab,
        diagramReview,
        jumped,
        scroll: inspectorBody.current?.scrollTop ?? 0,
        focus: trigger,
        focusKey: trigger?.dataset.inspectorOrigin,
        restoreViewport: captureViewport.current?.(),
      });
    }
    setReturnNotice("");
    setFocus(null);
    setDiagramReview(false);
    setInspectorTab("summary");
    setJumped("inspector");
    if (inspectorBody.current) inspectorBody.current.scrollTop = 0;
    if (aggregated) {
      const source = aggregate?.groups.get(edge.source_id);
      const target = aggregate?.groups.get(edge.target_id);
      if (source !== undefined && target !== undefined)
        setSelection({ kind: "aggregate", source, target });
    } else
      setSelection({
        kind: "edge",
        key: transitionKey(edge),
        fallback: edge,
        reveal,
      });
  }

  async function goBack() {
    if (connection || routeOpen || inspectorTab === "review") {
      if (allowSwitch()) {
        setInspectorTab("summary");
        requestAnimationFrame(() =>
          inspectorBody.current
            ?.querySelector<HTMLElement>("[data-transition-edit]")
            ?.focus({ preventScroll: true }),
        );
      }
      return;
    }
    if (!allowSwitch()) return;
    const target = returnTo;
    const previous = target?.selection;
    let valid =
      target?.context === contextKey &&
      !graphError &&
      (!previous ||
        (previous.kind === "screens" &&
          [...previous.ids].every((id) => currentNodes.has(id))) ||
        (previous.kind === "group" && groupNodes.has(previous.id)) ||
        (previous.kind === "aggregate" &&
          diagramEdges.some(
            (edge) =>
              edge.source_id === groupNodes.get(previous.source) &&
              edge.target_id === groupNodes.get(previous.target),
          )));
    if (valid && previous?.kind === "screens" && previous.ids.size === 1) {
      const revision = navigationRevision.current;
      let retry = false;
      try {
        const row = await readSpecification(projectId, [...previous.ids][0]);
        valid = row.kind === "screen";
      } catch (error) {
        valid = false;
        retry =
          !(error instanceof ApiError) ||
          ![401, 403, 404, 410].includes(error.status);
      }
      if (
        revision !== navigationRevision.current ||
        target?.context !== contextSeen.current
      )
        return;
      if (retry) {
        setReturnNotice(
          "前の画面情報を取得できませんでした。戻るボタンで再試行できます。",
        );
        return;
      }
    }
    reset();
    if (target && !valid)
      setReturnNotice(
        "前に表示していた対象を開けません。現在の図に戻りました。",
      );
    if (target && valid) {
      setSelection(previous);
      setInspectorTab(target.tab);
      setDiagramReview(target.diagramReview);
      setJumped(target.jumped);
      restore.current = target;
    } else {
      restore.current = {
        context: contextKey,
        tab: "summary",
        diagramReview: false,
        jumped: "",
        scroll: 0,
      };
    }
    setRestoreTick((tick) => tick + 1);
  }

  function connect(sourceId: number, targetId?: number, edge?: DesignEdge) {
    if (!allowSwitch()) return;
    setSourceChoice(false);
    setDiagramReview(false);
    setJumped("inspector");
    setConnection({ sourceId, targetId, edge });
    if (!edge) setSelection({ kind: "screens", ids: new Set([sourceId]) });
  }

  async function connectionSaved(source: number, edgeId: string | null) {
    await onSave();
    const previous = connection?.edge;
    setConnection(undefined);
    const updated =
      edgeId &&
      (previous ??
        (connection?.targetId && {
          id: edgeId,
          source_id: source,
          target_id: connection.targetId,
          kind: "transition" as const,
          name: "",
        }));
    if (updated && edgeId)
      setSelection({
        kind: "edge",
        key: `${source}:${edgeId}`,
        fallback: updated,
        reveal: false,
      });
    else {
      setSelection({ kind: "screens", ids: new Set([source]) });
      setInspectorTab("transitions");
    }
  }

  function edgeHidden(edge: DesignEdge) {
    if (visible.has(transitionKey(edge))) return;
    if (!common && edge.common) return "共通遷移が非表示";
    if (collapsed) return "集約表示中";
    if (!drawnIds.has(edge.source_id) || !drawnIds.has(edge.target_id))
      return "表示範囲外";
    return "経路要確認";
  }

  const openDetail = (id: number) => {
    if (listGuard.current?.() === false || !allowSwitch()) return;
    if (view === "diagram" && selectionReturnKey) {
      const ids =
        selection?.kind === "screens" && selection.ids.has(id)
          ? [...selection.ids]
          : [id];
      try {
        window.sessionStorage.setItem(selectionReturnKey, JSON.stringify(ids));
      } catch {
        // Navigation remains available without session storage.
      }
    }
    if (compactTree) setOverlayOpen(false);
    onOpen(id);
  };
  const launchAdd = () => {
    if (allowSwitch()) onAddScreen();
  };
  const editorKeyDown: ComponentProps<"div">["onKeyDown"] = (event) => {
    if (
      view !== "diagram" ||
      event.key !== "Escape" ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing
    )
      return;
    if (
      event.target instanceof Element &&
      event.target.closest("[role=dialog],[role=menu]")
    )
      return;
    if (cancelConnect.current?.()) {
      event.preventDefault();
      return;
    }
    if (connection && !saving) {
      event.preventDefault();
      if (allowSwitch()) setConnection(undefined);
      return;
    }
    if (
      event.target instanceof Element &&
      event.target.closest("input, textarea, select, [contenteditable]")
    )
      return;
    if (routeDirty) {
      event.preventDefault();
      if (window.confirm("保存していない経路変更を取り消しますか？"))
        cancelRoute.current?.();
      return;
    }
    if (hasInspector) {
      event.preventDefault();
      clear();
    } else if (listOpen) {
      event.preventDefault();
      setListOpen(false);
    } else if (maximized) setMaximized(false);
  };

  const showSettings = (
    <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant={settingsOpen ? "secondary" : "ghost"}
          size="icon-sm"
          aria-label="表示設定"
          title="表示設定"
        >
          <Settings2Icon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-3">
        <h2 className="text-sm font-semibold">表示設定</h2>
        <label className="flex items-center justify-between gap-2 text-xs">
          ノード表示
          <select
            aria-label="画面の表示密度"
            className={cn(formSelect, "w-auto text-xs")}
            value={previewNodes ? "preview" : "compact"}
            onChange={(event) =>
              setPreviewNodes(event.target.value === "preview")
            }
          >
            <option value="compact">コンパクト</option>
            <option value="preview">プレビュー</option>
          </select>
        </label>
        <label className="flex items-center justify-between gap-2 text-xs">
          配置方向
          <select
            aria-label="接続の方向"
            className={cn(formSelect, "w-auto text-xs")}
            value={vertical ? "vertical" : "horizontal"}
            onChange={(event) => setVertical(event.target.value === "vertical")}
          >
            <option value="horizontal">左から右</option>
            <option value="vertical">上から下</option>
          </select>
        </label>
        <fieldset className="space-y-2 border-t pt-2">
          <legend className="sr-only">図に表示する要素</legend>
          {(
            [
              ["共通ナビゲーションの遷移", common, setCommon],
              ["遷移ラベル", labels, setLabels],
              ["ミニマップ", minimap, setMinimap],
            ] as const
          ).map(([name, value, set]) => (
            <label className="flex items-center gap-2 text-xs" key={name}>
              <input
                type="checkbox"
                className="accent-primary"
                checked={value}
                onChange={(event) => set(event.target.checked)}
              />
              {name}
            </label>
          ))}
        </fieldset>
        <label className="grid gap-1 border-t pt-2 text-xs">
          入力操作
          <select
            aria-label="入力操作"
            className={cn(formSelect, "text-xs")}
            value={trackpad ? "trackpad" : "wheel"}
            onChange={(event) => setTrackpad(event.target.value === "trackpad")}
          >
            <option value="wheel">ホイールでズーム</option>
            <option value="trackpad">トラックパッド向け</option>
          </select>
        </label>
        <p className="text-xs text-muted-foreground">
          {trackpad
            ? "2本指でパン。ピンチ・Alt＋ホイール・±でズーム。"
            : "ホイール・ピンチでズーム。Space＋ドラッグでパン。"}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() => {
            setSettingsOpen(false);
            if (!expanded && (graph?.total ?? 0) >= 50) setConfirmExpand(true);
            else
              navigate({
                expanded: expanded ? "" : "1",
                group: "",
                screen: "",
                view: "diagram",
                unclassified: "",
              });
          }}
        >
          {expanded ? "集約表示に戻る" : "全画面展開"}
        </Button>
      </PopoverContent>
    </Popover>
  );

  const treeToggle = (
    <Button
      ref={treeToggleButton}
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label="画面構成ツリー"
      title="画面構成ツリー"
      aria-controls={treePaneId}
      aria-pressed={showTree}
      onClick={toggleTree}
    >
      <PanelLeftIcon />
    </Button>
  );

  const diagramReturn = (!collapsed || selection) && (
    <DiagramAction
      label="前の遷移図に戻る"
      onClick={() => {
        if (listGuard.current?.() === false) return;
        onNavigate({
          group: groupId,
          screen: screenId ? String(screenId) : "",
          expanded: expanded ? "1" : "",
          view: "diagram",
          unclassified: "",
        });
      }}
    >
      <HistoryIcon />
    </DiagramAction>
  );

  return (
    <TooltipProvider delayDuration={300}>
      <div
        className={cn(
          "flex min-w-0 flex-col gap-2 bg-background",
          maximized && "fixed inset-0 z-40 p-2",
        )}
        onKeyDown={editorKeyDown}
        aria-label="画面遷移図エディタ"
      >
        <DesignWorkspaceShell
          workspaceRef={workspace}
          label="画面遷移図"
          expanded={maximized}
          explorer={
            <DiagramWorkspacePane
              id={treePaneId}
              side="left"
              resizeLabel="画面構成の幅"
              onWidthChange={treeSize.setWidth}
              aria-label="画面構成ペイン"
              width={treeSize.width}
              className={cn(
                "relative min-w-40 max-w-[min(45%,25rem)] shrink-0 overflow-hidden border-r bg-muted/25",
                !showTree
                  ? "hidden"
                  : treeChoice === "default"
                    ? "hidden lg:block"
                    : "absolute inset-y-0 left-0 z-30 max-lg:max-w-[calc(100%-32px)] max-lg:bg-background max-lg:shadow-lg lg:relative",
              )}
            >
              <div
                ref={treeScrollElement}
                className="h-full overflow-auto overscroll-contain p-2"
                onKeyDown={(event) => {
                  if (
                    event.key !== "Escape" ||
                    event.defaultPrevented ||
                    event.nativeEvent.isComposing ||
                    !(event.target instanceof Node) ||
                    !event.currentTarget.contains(event.target) ||
                    !compactTree
                  )
                    return;
                  event.preventDefault();
                  event.stopPropagation();
                  closeCompactTree();
                }}
                onScroll={(event) => {
                  if (!event.currentTarget.clientHeight) return;
                  initialTreeScroll.current = event.currentTarget.scrollTop;
                  saveTreeScroll(initialTreeScroll.current);
                }}
              >
                <DiagramTree
                  detailHref={view === "diagram" ? undefined : detailHref}
                  searchRef={treeSearch}
                  projectId={projectId}
                  groups={groups}
                  groupStatus={groupStatus}
                  group={
                    view === "list"
                      ? listGroup
                      : view === "diagram"
                        ? groupId
                        : ""
                  }
                  overview={view === "diagram" && collapsed}
                  view={view}
                  unclassified={view === "list" && listUnclassified}
                  canCreate={canCreate}
                  canEdit={canEdit}
                  selected={view === "diagram" ? selected : emptySelection}
                  selectedGroup={view === "diagram" ? groupRow?.id : undefined}
                  change={groupChange}
                  onChange={setGroupChange}
                  onGroup={openGroup}
                  onView={openView}
                  onSelect={(node, group, multiple) => {
                    if (view !== "diagram") return openDetail(node.id);
                    focusFromTree(node, group, multiple);
                    if (compactTree) setOverlayOpen(false);
                  }}
                  onOpen={(node) => openDetail(node.id)}
                  onSave={async () => {
                    await onSave();
                  }}
                  onClose={closeCompactTree}
                />
              </div>
            </DiagramWorkspacePane>
          }
          inspector={
            hasInspector && (
              <DesignInspectorPane
                resizeLabel="インスペクターの幅"
                onWidthChange={inspectorSize.setWidth}
                aria-label="インスペクター"
                width={inspectorSize.width}
                className={cn(
                  !showWideInspector && "max-lg:hidden",
                  view !== "diagram" && "hidden",
                )}
              >
                <DesignInspectorContent
                  back={
                    (activeEdge || connection?.edge) && (
                      <DiagramAction
                        label={
                          connection || routeOpen || inspectorTab === "review"
                            ? "遷移仕様に戻る"
                            : returnTo?.focusKey?.startsWith("list:")
                              ? "遷移一覧に戻る"
                              : returnTo?.selection?.kind === "aggregate"
                                ? "グループ間の遷移に戻る"
                                : returnTo?.selection || returnTo?.diagramReview
                                  ? "前の画面情報に戻る"
                                  : "図に戻る"
                        }
                        className="size-8 shrink-0"
                        onClick={() => void goBack()}
                      >
                        <ChevronLeftIcon />
                      </DiagramAction>
                    )
                  }
                  title={
                    diagramReview
                      ? "図への指摘"
                      : connection
                        ? connection.edge
                          ? "遷移仕様を編集"
                          : "遷移を追加"
                        : activeEdge
                          ? "遷移仕様"
                          : aggregateEdge
                            ? "グループ間の遷移"
                            : groupNode
                              ? "機能グループ"
                              : "画面の情報"
                  }
                  close={
                    <DiagramAction
                      label="インスペクターを閉じる"
                      onClick={clear}
                    >
                      <XIcon />
                    </DiagramAction>
                  }
                  scrollRef={inspectorBody}
                  onFocusCapture={(event) => {
                    if (event.target instanceof HTMLElement)
                      lastInspectorFocus.current = event.target;
                  }}
                >
                  {diagramReview ? (
                    <ScreenDiagramReview
                      projectId={projectId}
                      canEdit={canEdit}
                      onDirty={setReviewDirty}
                      onJump={() =>
                        document
                          .querySelector<HTMLElement>(
                            '[aria-label="設計図キャンバス"]',
                          )
                          ?.focus()
                      }
                    />
                  ) : connection ? (
                    <TransitionForm
                      projectId={projectId}
                      {...connection}
                      groupId={groupId}
                      nodes={catalog}
                      canCreate={canCreate}
                      onSave={connectionSaved}
                      onCancel={() => {
                        if (allowSwitch()) setConnection(undefined);
                      }}
                      onBusy={setSaving}
                      onDirty={setConnectionDirty}
                    />
                  ) : activeEdge ? (
                    <>
                      <EdgeDetails
                        projectId={projectId}
                        edge={activeEdge}
                        nodes={catalog}
                        reason={edgeHidden(activeEdge)}
                        canEdit={canEdit}
                        onEdit={() =>
                          connect(
                            activeEdge.source_id,
                            activeEdge.target_id,
                            activeEdge,
                          )
                        }
                        onJump={() =>
                          !common && activeEdge.common
                            ? setCommon(true)
                            : openScreenGraph(activeEdge.source_id, activeEdge)
                        }
                        onFocusNode={(id) => {
                          const node = catalog.get(id);
                          if (node) focusFromTree(node, "");
                        }}
                        reviewing={inspectorTab === "review"}
                        onReview={() => {
                          if (allowSwitch())
                            setInspectorTab(
                              inspectorTab === "review" ? "summary" : "review",
                            );
                        }}
                      />
                      {inspectorTab === "review" ? (
                        <TargetReview
                          key={transitionKey(activeEdge)}
                          projectId={projectId}
                          nodeId={activeEdge.source_id}
                          canEdit={canEdit}
                          label={transitionName(activeEdge)}
                          path={`content/transitions/${activeEdge.id}`}
                          onDirty={setReviewDirty}
                          onJump={() => {
                            if (edgeHidden(activeEdge))
                              openScreenGraph(activeEdge.source_id, activeEdge);
                            else
                              setSelection({
                                kind: "edge",
                                key: transitionKey(activeEdge),
                                fallback: activeEdge,
                                reveal: true,
                              });
                          }}
                        />
                      ) : (
                        <div ref={setRouteHost} />
                      )}
                    </>
                  ) : aggregateEdge ? (
                    <div className="space-y-2">
                      <p className="text-sm font-semibold">
                        {screenName(
                          new Map(displayed.map((node) => [node.id, node])),
                          aggregateEdge.source_id,
                        )}{" "}
                        →{" "}
                        {screenName(
                          new Map(displayed.map((node) => [node.id, node])),
                          aggregateEdge.target_id,
                        )}
                      </p>
                      <ul className="divide-y">
                        {aggregate?.transitions
                          .get(aggregateEdge.id)
                          ?.map((edge) => (
                            <li key={transitionKey(edge)}>
                              <button
                                type="button"
                                className="w-full space-y-0.5 rounded px-1 py-2 text-start text-xs hover:bg-accent"
                                data-inspector-origin={`aggregate:${transitionKey(edge)}`}
                                onClick={(event) =>
                                  selectEdge(
                                    edge,
                                    true,
                                    false,
                                    event.currentTarget,
                                  )
                                }
                              >
                                <span className="block font-semibold">
                                  {transitionName(edge)}
                                </span>
                                {screenName(catalog, edge.source_id)} →{" "}
                                {screenName(catalog, edge.target_id)}
                              </button>
                            </li>
                          ))}
                      </ul>
                    </div>
                  ) : groupNode ? (
                    <div className="space-y-3">
                      <h3 className="text-base font-semibold wrap-anywhere">
                        {groupNode.title}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        親グループ{" "}
                        {groups.find((item) => item.id === groupRow?.parent_id)
                          ?.name ?? "最上位"}{" "}
                        · {groupNode.identifier}
                      </p>
                      <Button
                        size="sm"
                        onClick={() =>
                          groupRow
                            ? openGroup(groupRow.id)
                            : openView("unclassified")
                        }
                      >
                        {groupRow ? "機能別の図を開く" : "未分類の画面一覧"}
                      </Button>
                      {canEdit && groupRow && (
                        <div className="flex flex-wrap gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setTreeChoice("open");
                              setGroupChange({
                                kind: "rename",
                                group: groupRow,
                              });
                            }}
                          >
                            名称を変更
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              navigate({
                                group: groupRow.id,
                                view: "list",
                                screen: "",
                                expanded: "",
                              })
                            }
                          >
                            所属を整理
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : active ? (
                    <ScreenInspector
                      projectId={projectId}
                      node={active}
                      canEdit={canEdit}
                      groups={groups}
                      edges={rawEdges}
                      nodes={catalog}
                      tab={inspectorTab}
                      onTab={(tab) => {
                        if (allowSwitch()) setInspectorTab(tab);
                      }}
                      onSave={onSave}
                      onAdd={() => connect(active.id)}
                      onSelectEdge={(edge, origin) =>
                        selectEdge(edge, true, false, origin)
                      }
                      onOpen={() => openDetail(active.id)}
                      onOpenGraph={() => openScreenGraph(active.id)}
                      onHide={
                        canEdit &&
                        !saveNotice?.onVerify &&
                        !canvasData.reference.has(active.id)
                          ? async () => {
                              if (!allowSwitch()) return;
                              if (
                                !active.placement?.hidden &&
                                !window.confirm(
                                  "この図から画面の配置を解除しますか？画面設計は保持されます。",
                                )
                              )
                                return;
                              try {
                                await onPlace([
                                  {
                                    specification_id: active.id,
                                    x: active.placement?.x ?? 38,
                                    y: active.placement?.y ?? 40,
                                    version: active.placement?.version ?? 0,
                                    hidden: !active.placement?.hidden,
                                  },
                                ]);
                                reset();
                              } catch {
                                // The diagram shows the save result and retains the selection.
                              }
                            }
                          : undefined
                      }
                      onDirty={setReviewDirty}
                      onFocus={() => focusScreen(active.id)}
                    />
                  ) : (
                    canEdit && (
                      <div className="space-y-3">
                        <p className="text-sm font-medium">
                          {selected.size}画面を選択中
                        </p>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setClassify(true)}
                        >
                          グループに分類
                        </Button>
                        <DesignReviewRequestDialog
                          projectId={projectId}
                          defaults={rawNodes.filter(
                            (node) =>
                              selected.has(node.id) &&
                              node.status !== "approved",
                          )}
                        />
                      </div>
                    )
                  )}
                </DesignInspectorContent>
              </DesignInspectorPane>
            )
          }
          overlay={rightPane}
        >
          {
            <div
              className={cn(
                "min-h-0 min-w-0 flex-1 flex-col",
                view === "diagram" ? "hidden" : "flex",
              )}
            >
              {view === "layouts" && (
                <header className="flex min-h-11 shrink-0 items-center gap-2 border-b px-3">
                  {treeToggle}
                  <h1 className="flex-1 text-sm font-semibold sm:text-lg">
                    共通レイアウト
                  </h1>
                  {diagramReturn}
                </header>
              )}
              {renderAlternate(
                view === "list" ? (
                  <>
                    {treeToggle}
                    {diagramReturn}
                  </>
                ) : null,
              )}
            </div>
          }
          <div
            className={cn(
              "min-w-0 flex-1 flex-col",
              view === "diagram" ? "flex" : "hidden",
            )}
          >
            <header className="z-10 flex min-h-11 shrink-0 items-center justify-between gap-1 border-b bg-background px-2 py-1">
              <div className="flex min-w-0 items-center gap-1">
                {view === "diagram" && treeToggle}
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-xs font-semibold" title={context}>
                    {context}
                  </p>
                  <p className="hidden truncate text-[11px] text-muted-foreground xl:block">
                    {scopeDescription}
                  </p>
                </div>
              </div>
              <DesignDiagramToolbar className="justify-end">
                {(
                  [
                    ["select", "選択", MousePointer2Icon],
                    ["pan", "パン", HandIcon],
                    ["connect", "接続", WaypointsIcon],
                  ] as const
                ).map(
                  ([value, label, Icon]) =>
                    (value !== "connect" || (canEdit && !collapsed)) && (
                      <DiagramAction
                        key={value}
                        label={label}
                        aria-pressed={mode === value}
                        variant={mode === value ? "secondary" : "ghost"}
                        onClick={() => {
                          if (allowSwitch()) {
                            cancelConnect.current?.();
                            setMode(value);
                          }
                        }}
                      >
                        <Icon />
                      </DiagramAction>
                    ),
                )}
                {canCreate && (
                  <DiagramAction label="画面追加" onClick={launchAdd}>
                    <PlusIcon />
                  </DiagramAction>
                )}
                <div
                  ref={setArrangementHost}
                  className="flex items-center border-l pl-0.5"
                />
                <DiagramAction
                  label="遷移一覧"
                  aria-pressed={listOpen}
                  onClick={() => {
                    setListOpen((value) => !value);
                    setJumped("list");
                  }}
                >
                  <ListIcon />
                </DiagramAction>
                {showSettings}
                <DiagramAction
                  label="図への指摘"
                  aria-pressed={diagramReview}
                  onClick={() => {
                    if (!allowSwitch()) return;
                    setDiagramReview(!diagramReview);
                    setJumped("inspector");
                  }}
                >
                  <MessageSquareIcon />
                </DiagramAction>
                <DiagramFocusAction
                  active={maximized}
                  onToggle={() => setMaximized(!maximized)}
                />
              </DesignDiagramToolbar>
            </header>
            {graphError ? (
              <DataLoadError
                error={graphError}
                resourceName="画面遷移図"
                onRetry={onRetry}
              />
            ) : groupStatus && collapsed ? (
              groupStatus
            ) : loading ? (
              <p role="status" className="p-4 text-sm">
                図を読み込み中…
              </p>
            ) : (
              <DesignCanvas
                key={contextKey}
                projectId={projectId}
                nodes={displayed}
                edges={diagramEdges}
                selected={selected}
                selectedEdge={aggregateEdge ?? activeEdge}
                onSelect={selectScreen}
                onEdge={(edge) => selectEdge(edge, false, !!aggregate)}
                onOpen={(id) => {
                  if (id > 0) openDetail(id);
                  else {
                    const group = aggregate?.groups.get(id);
                    if (group) openGroup(group);
                    else openView("unclassified");
                  }
                }}
                onConnect={canEdit && !collapsed ? connect : undefined}
                onPlace={onPlace}
                onRoute={canEdit && !collapsed ? onRoute : undefined}
                referenceIds={
                  aggregate ? emptyReferences : canvasData.reference
                }
                logical={false}
                busy={busy || saving}
                saveNotice={saveNotice}
                canEdit={canEdit && !collapsed}
                screenDiagram
                inspectorOpen={showWideInspector}
                vertical={vertical}
                previewNodes={previewNodes}
                viewScope={contextKey}
                editor={{
                  mode,
                  trackpad,
                  labels,
                  minimap,
                  focus,
                  draftConnection:
                    connection && !connection.edge ? connection : undefined,
                  edgeFocus: selection?.kind === "edge" && selection.reveal,
                  routeHost,
                  arrangementHost,
                  onClear: clear,
                  onRouteDirty: setRouteDirty,
                  onRouteOpen: setRouteOpen,
                  onCaptureViewport: setCaptureViewport,
                  onVisibleEdges: setVisible,
                  onCancelConnect: setCancelConnect,
                  onCancelRoute: setCancelRoute,
                }}
              />
            )}
            {returnNotice && (
              <p
                className="px-2 py-1 text-xs text-muted-foreground"
                role="status"
              >
                {returnNotice}
              </p>
            )}
            {footerAlert}
            {listOpen && (
              <div
                className={cn(
                  "h-[min(42%,18rem)] min-h-32 shrink-0",
                  showWideInspector && "max-lg:hidden",
                )}
              >
                {projectWide && !collapsed && (all.isPending || all.isError) ? (
                  <div className="border-t p-3 text-sm" role="status">
                    {all.isError ? (
                      <DataLoadError
                        error={all.error}
                        isRetrying={all.isFetching}
                        resourceName="プロジェクトの遷移"
                        onRetry={() => void all.refetch()}
                      />
                    ) : (
                      "プロジェクトの遷移を読み込み中…"
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setProjectWide(false)}
                    >
                      現在の図へ戻す
                    </Button>
                  </div>
                ) : (
                  <TransitionList
                    edges={viewEdges}
                    nodes={catalog}
                    visible={edgeHidden}
                    selected={activeEdge && transitionKey(activeEdge)}
                    projectWide={projectWide}
                    onProjectWide={setProjectWide}
                    onSelect={(edge, origin) =>
                      selectEdge(edge, true, false, origin)
                    }
                    onClose={() => setListOpen(false)}
                    onAdd={
                      canEdit
                        ? () =>
                            active
                              ? connect(active.id)
                              : allowSwitch() && setSourceChoice(true)
                        : undefined
                    }
                    truncated={
                      (projectWide
                        ? (all.data?.total ?? 0)
                        : (graph?.total ?? 0)) > 500 ||
                      !!(projectWide
                        ? all.data?.has_more_references
                        : graph?.has_more_references)
                    }
                  />
                )}
              </div>
            )}
          </div>
        </DesignWorkspaceShell>
        {dialogs}
        {confirmExpand && (
          <Dialog open onOpenChange={setConfirmExpand}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>全画面を展開</DialogTitle>
                <DialogDescription>
                  {graph?.total ?? 0}画面の図を開きます。
                </DialogDescription>
              </DialogHeader>
              <Button
                size="sm"
                className="justify-self-end"
                onClick={() => {
                  setConfirmExpand(false);
                  navigate({
                    expanded: "1",
                    group: "",
                    screen: "",
                    view: "diagram",
                  });
                }}
              >
                展開する
              </Button>
            </DialogContent>
          </Dialog>
        )}
        {choice && (
          <DiagramGroupChoice
            choice={choice}
            groups={groups}
            setChoice={setChoice}
            focusFromTree={focusFromTree}
          />
        )}
        {sourceChoice && (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open) {
                setSourceChoice(false);
                setSourceSearch("");
              }
            }}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>遷移元を選択</DialogTitle>
                <DialogDescription>
                  遷移を登録する画面を選択してください。
                </DialogDescription>
              </DialogHeader>
              <InputForSource value={sourceSearch} onChange={setSourceSearch} />
              <div className="max-h-64 space-y-1 overflow-auto">
                {availableSources.isError && (
                  <DataLoadError
                    error={availableSources.error}
                    isRetrying={availableSources.isFetching}
                    resourceName="遷移元候補"
                    onRetry={() => void availableSources.refetch()}
                  />
                )}
                {availableSources.isPending && (
                  <p role="status" className="text-sm">
                    遷移元候補を読み込み中…
                  </p>
                )}
                {availableSources.data?.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    候補がありません。
                  </p>
                )}
                {availableSources.data?.map((node) => (
                  <Button
                    key={node.id}
                    variant="ghost"
                    size="sm"
                    className="block h-auto w-full text-start whitespace-normal"
                    onClick={() => {
                      connect(node.id);
                      setSourceSearch("");
                    }}
                  >
                    {specificationCode(node)} {node.title}
                  </Button>
                ))}
              </div>
            </DialogContent>
          </Dialog>
        )}
        {classify && (
          <ClassifyScreensDialog
            projectId={projectId}
            groups={groups}
            rows={rawNodes
              .filter((node) => selected.has(node.id))
              .map((node) => ({
                ...node,
                route: node.identifier ?? "",
                groups: groups
                  .filter((item) => node.group_ids?.includes(item.id))
                  .map(({ id, name }) => ({ id, name })),
              }))}
            onClose={() => setClassify(false)}
            onSaved={onSave}
          />
        )}
      </div>
    </TooltipProvider>
  );
}

function InputForSource({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      type="search"
      aria-label="遷移元を検索"
      placeholder="画面名・IDを検索"
      value={value}
      className="h-9 w-full rounded-md border border-input px-2 text-sm"
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function ScreenInspector({
  projectId,
  node,
  canEdit,
  groups,
  edges,
  nodes,
  tab,
  onTab,
  onSave,
  onAdd,
  onSelectEdge,
  onOpen,
  onOpenGraph,
  onHide,
  onDirty,
  onFocus,
}: {
  projectId: number;
  node: DesignNode;
  canEdit: boolean;
  groups: CollectionRead[];
  edges: DesignEdge[];
  nodes: Map<number, DesignNode>;
  tab: string;
  onTab: (value: string) => void;
  onSave: () => Promise<void>;
  onAdd: () => void;
  onSelectEdge: (edge: DesignEdge, origin: HTMLElement) => void;
  onOpen: () => void;
  onOpenGraph: () => void;
  onHide?: () => void;
  onDirty: (value: boolean) => void;
  onFocus: () => void;
}) {
  const route = node.identifier;
  const incoming = edges.filter((edge) => edge.target_id === node.id);
  const outgoing = edges.filter((edge) => edge.source_id === node.id);
  const [copied, setCopied] = useState(false);
  return (
    <>
      <header className="space-y-1.5">
        <p className="font-mono text-xs text-muted-foreground">
          {specificationCode(node)} · 版 {node.version}
        </p>
        <h3 className="text-base font-semibold wrap-anywhere">{node.title}</h3>
        <p className="text-xs text-muted-foreground">
          {[
            screenKinds[node.subtype as keyof typeof screenKinds],
            statusLabels[node.status],
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <div className="flex flex-wrap items-center gap-1">
          <Button size="sm" variant="outline" onClick={onOpen}>
            画面設計を開く <ArrowUpRightIcon />
          </Button>
          <DiagramAction
            label="画面への指摘"
            aria-pressed={tab === "review"}
            onClick={() => onTab("review")}
          >
            <MessageSquareIcon />
          </DiagramAction>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="画面のその他の操作"
                title="画面のその他の操作"
              >
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onOpenGraph}>
                この画面の遷移
              </DropdownMenuItem>
              {onHide && (
                <DropdownMenuItem onSelect={onHide}>
                  {node.placement?.hidden
                    ? "この図へ表示"
                    : "この図から配置を解除"}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <nav aria-label="画面の情報の表示" className="flex gap-1 border-b">
        {(
          [
            ["summary", "概要"],
            ["transitions", `遷移 (${incoming.length + outgoing.length})`],
            ["review", "指摘"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={cn(
              "border-b-2 border-transparent px-2 py-1.5 text-xs focus-visible:outline-ring",
              id === tab && "border-primary font-semibold",
            )}
            aria-current={id === tab ? "true" : undefined}
            data-inspector-origin={`node-tab:${node.id}:${id}`}
            onClick={() => onTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === "summary" ? (
        <div className="space-y-3">
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">目的</dt>
              <dd className="mt-1 whitespace-pre-wrap wrap-anywhere">
                {node.summary || "未設定"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">URL</dt>
              <dd className="mt-1 font-mono text-xs wrap-anywhere">
                {route || "未設定"}
              </dd>
              {route && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-1 text-xs"
                  onClick={() =>
                    void navigator.clipboard.writeText(route).then(
                      () => setCopied(true),
                      () => setCopied(false),
                    )
                  }
                >
                  {copied ? "コピーしました" : "コピー"}
                </Button>
              )}
            </div>
          </dl>
          <DiagramMemberships
            projectId={projectId}
            node={node}
            groups={groups}
            canEdit={canEdit}
            onSaved={onSave}
          />
        </div>
      ) : tab === "transitions" ? (
        <>
          {(
            [
              ["遷移先", outgoing, "target_id"],
              ["遷移元", incoming, "source_id"],
            ] as const
          ).map(([label, rows, other]) => (
            <section key={label} className="space-y-1">
              <div className="flex h-8 items-center justify-between">
                <h4 className="text-xs font-semibold">
                  {label} {rows.length}
                </h4>
                {canEdit && label === "遷移先" && (
                  <DiagramAction label="遷移先を追加" onClick={onAdd}>
                    <PlusIcon />
                  </DiagramAction>
                )}
              </div>
              <ul className="divide-y border-y">
                {rows.map((edge) => (
                  <li key={transitionKey(edge)}>
                    <button
                      type="button"
                      className="w-full rounded px-1 py-2 text-start text-xs wrap-anywhere hover:bg-accent"
                      data-inspector-origin={`node:${transitionKey(edge)}`}
                      onClick={(event) =>
                        onSelectEdge(edge, event.currentTarget)
                      }
                    >
                      <span className="block font-medium">
                        {transitionName(edge)}
                      </span>
                      <span className="text-muted-foreground">
                        {screenName(nodes, edge[other])} · {modeName(edge)}
                        {edge.event_pending && " · イベント未確定"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      ) : (
        <TargetReview
          key={node.id}
          projectId={projectId}
          nodeId={node.id}
          label={node.title}
          path="screen"
          canEdit={canEdit}
          onDirty={onDirty}
          onJump={onFocus}
        />
      )}
    </>
  );
}

function EdgeDetails({
  projectId,
  edge,
  nodes,
  reason,
  canEdit,
  onEdit,
  onJump,
  onFocusNode,
  reviewing,
  onReview,
}: {
  projectId: number;
  edge: DesignEdge;
  nodes: Map<number, DesignNode>;
  reason?: string;
  canEdit: boolean;
  onEdit: () => void;
  onJump: () => void;
  onFocusNode: (id: number) => void;
  reviewing: boolean;
  onReview: () => void;
}) {
  const source = useQuery({
    queryKey: specificationKeys.detail(projectId, edge.source_id),
    queryFn: () => readSpecification(projectId, edge.source_id),
    retry: false,
  });
  const definition =
    source.data?.content.type === "screen"
      ? source.data.content.transitions?.find((item) => item.id === edge.id)
      : undefined;
  const event =
    source.data?.content.type === "screen"
      ? source.data.content.actions?.find(
          (item) => item.id === definition?.event_id,
        )
      : undefined;
  return (
    <>
      <header className="space-y-1">
        <div className="flex items-start justify-between gap-1">
          <h3 className="text-base font-semibold wrap-anywhere">
            {transitionName(edge)}
          </h3>
          <DiagramAction
            label="遷移への指摘"
            aria-pressed={reviewing}
            onClick={onReview}
          >
            <MessageSquareIcon />
          </DiagramAction>
        </div>
        <p
          className="break-all font-mono text-[10px] text-muted-foreground"
          title={edge.id}
        >
          {edge.id}
        </p>
      </header>
      <dl className="space-y-2 text-xs">
        {(
          [
            ["遷移元", edge.source_id],
            ["遷移先", edge.target_id],
          ] as const
        ).map(([label, id]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd>
              <button
                type="button"
                className="text-start font-medium text-primary wrap-anywhere hover:underline"
                onClick={() => onFocusNode(id)}
              >
                {screenName(nodes, id)}
              </button>
            </dd>
          </div>
        ))}
      </dl>
      {reason && (
        <div className="rounded bg-muted p-2 text-xs">
          <p>{reason}</p>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1"
            onClick={onJump}
          >
            {reason === "共通遷移が非表示"
              ? "共通遷移を表示"
              : "画面別の図で開く"}
          </Button>
        </div>
      )}
      {!reviewing && (
        <>
          <dl className="space-y-2 border-t pt-2 text-xs">
            {[
              ["遷移方式", modeName(edge)],
              [
                "発火イベント",
                event?.name ||
                  (definition?.event_id ? "対象イベントを確認" : "未確定"),
              ],
              ["発火条件", definition?.trigger],
              ["遷移条件", definition?.condition ?? edge.condition],
              ["パラメータ", definition?.parameters],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="wrap-anywhere">{value || "—"}</dd>
              </div>
            ))}
          </dl>
          {source.error && (
            <DataLoadError
              error={source.error}
              isRetrying={source.isFetching}
              resourceName="遷移仕様"
              onRetry={() => void source.refetch()}
            />
          )}
          {canEdit && definition && (
            <Button
              size="sm"
              variant="outline"
              data-transition-edit
              onClick={onEdit}
            >
              仕様を編集
            </Button>
          )}
        </>
      )}
    </>
  );
}

function TargetReview({
  projectId,
  nodeId,
  path,
  label,
  canEdit,
  onDirty,
  onJump,
}: {
  projectId: number;
  nodeId: number;
  path: string;
  label: string;
  canEdit: boolean;
  onDirty: (value: boolean) => void;
  onJump: () => void;
}) {
  const row = useQuery({
    queryKey: specificationKeys.detail(projectId, nodeId),
    queryFn: () => readSpecification(projectId, nodeId),
    retry: false,
  });
  const [target, setTarget] = useState<{ path: string } | null>({ path });
  const [internalDirty, setInternalDirty] = useState(false);
  const [sharedDirty, setSharedDirty] = useState(false);
  const [history, setHistory] = useState<number>();
  const historical = useQuery({
    queryKey: [
      ...specificationKeys.detail(projectId, nodeId),
      "diagram-review-history",
      history,
    ],
    queryFn: () => readRevision(projectId, nodeId, history!),
    enabled: history !== undefined,
    retry: false,
  });
  useEffect(() => {
    onDirty(internalDirty || sharedDirty);
    return () => onDirty(false);
  }, [internalDirty, sharedDirty, onDirty]);
  if (row.isError)
    return (
      <DataLoadError
        error={row.error}
        isRetrying={row.isFetching}
        resourceName="指摘対象"
        onRetry={() => void row.refetch()}
      />
    );
  if (!row.data)
    return (
      <p role="status" className="text-sm">
        指摘対象を読み込み中…
      </p>
    );
  const fixed = historical.data?.snapshot;
  const fixedContent = fixed?.content as
    | {
        route?: string;
        transitions?: {
          id: string;
          name?: string;
          mode?: string;
          condition?: string;
          parameters?: string;
        }[];
      }
    | undefined;
  const item = fixedContent?.transitions?.find((transition) =>
    path.endsWith(`/${transition.id}`),
  );
  return (
    <>
      <SourceCommentTabs
        projectId={projectId}
        sourceKind="specification"
        sourceId={nodeId}
        onSharedDirty={setSharedDirty}
      >
        <SpecificationReview
          projectId={projectId}
          row={row.data}
          canEdit={canEdit}
          target={target}
          onTarget={(next) => setTarget(next ? { path: next.path } : { path })}
          onNavigate={onJump}
          onHistory={setHistory}
          onDirty={setInternalDirty}
          scope={{
            path,
            label,
            includePaths: path === "screen" ? ["title"] : undefined,
          }}
        />
      </SourceCommentTabs>
      {history !== undefined && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setHistory(undefined);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>指摘時の版 {history}</DialogTitle>
              <DialogDescription>
                {specificationCode(row.data)} · {label}
              </DialogDescription>
            </DialogHeader>
            {historical.isError ? (
              <DataLoadError
                error={historical.error}
                isRetrying={historical.isFetching}
                resourceName="指摘時の版"
                onRetry={() => void historical.refetch()}
              />
            ) : !fixed ? (
              <p role="status" className="text-sm">
                読み込み中…
              </p>
            ) : (
              <dl className="max-h-[48dvh] space-y-2 overflow-auto text-sm wrap-anywhere">
                {(item
                  ? [
                      ["操作名", item.name],
                      ["遷移方式", item.mode],
                      ["遷移条件", item.condition],
                      ["パラメータ", item.parameters],
                    ]
                  : [
                      ["画面名", fixed.title],
                      ["目的", fixed.summary],
                      ["URL", fixedContent?.route],
                    ]
                ).map(([name, value]) => (
                  <div key={String(name)}>
                    <dt className="text-xs text-muted-foreground">
                      {String(name)}
                    </dt>
                    <dd>{String(value || "—")}</dd>
                  </div>
                ))}
              </dl>
            )}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

function useDiagramPanes(projectId: number) {
  const [desktopTree, setDesktopTree] = useScreenViewPreference<
    "default" | "open" | "closed"
  >(projectId, "workspace-tree", "default");
  // A compact overlay belongs to its tab. Opening it must not obscure a new detail tab.
  const compactTree = useSyncExternalStore(
    subscribeCompactTree,
    () => window.matchMedia(compactTreeQuery).matches,
    () => false,
  );
  const [overlayOpen, setOverlayOpen] = useState(false);
  const treeChoice = compactTree
    ? overlayOpen
      ? "open"
      : "closed"
    : desktopTree;
  function setTreeChoice(choice: "open" | "closed") {
    if (compactTree) setOverlayOpen(choice === "open");
    else setDesktopTree(choice);
  }
  const treeSize = useScreenPaneWidth(projectId, "screen-tree-width", 222);
  const inspectorSize = useScreenPaneWidth(
    projectId,
    "diagram-inspector-width",
    294,
  );

  return {
    compactTree,
    setOverlayOpen,
    treeChoice,
    setTreeChoice,
    treeSize,
    inspectorSize,
  };
}

function DiagramGroupChoice({
  choice,
  groups,
  setChoice,
  focusFromTree,
}: {
  choice: TreeScreen;
  groups: CollectionRead[];
  setChoice: (choice: undefined) => void;
  focusFromTree: (
    node: TreeScreen,
    group: string,
    multiple: boolean,
    forcedGroup: string,
  ) => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) setChoice(undefined);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>表示するグループを選択</DialogTitle>
          <DialogDescription>{choice.title}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1">
          {groups
            .filter((item) => choice.group_ids?.includes(item.id))
            .map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant="outline"
                onClick={() => {
                  focusFromTree(choice, item.id, false, item.id);
                  setChoice(undefined);
                }}
              >
                {item.name}
              </Button>
            ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

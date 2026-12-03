"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type MutableRefObject,
} from "react";
import {
  hashKey,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ArrowLeftIcon,
  XIcon,
  PanelLeftIcon,
  PanelRightIcon,
  PlusIcon,
  ScanIcon,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useGridTitlePaste } from "@/components/shared/grids/use-grid-title-paste";
import { GridPastePreview } from "@/components/shared/grids/grid-paste-preview";
import { GridBulkBar } from "@/components/shared/grids/grid-bulk-bar";
import { useGridRowSelection } from "@/components/shared/grids/use-grid-row-selection";
import { TableCopyButton } from "@/components/shared/tables/table-copy-button";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import {
  MutationFeedback,
  mutationFailure,
} from "@/components/shared/forms/mutation-feedback";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import {
  canCreateDocument,
  canUpdateDocument,
} from "@/features/auth/utils/authorization";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { ApiError } from "@/lib/api/error";
import { formatDateTime } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import type {
  CollectionRead,
  CollectionInput,
  CollectionInputConfiguration,
  DatabaseConstraint,
  DatabaseRelationship,
  DesignEdge,
  DesignNode,
  PlacementInput,
  SpecificationRead,
} from "@/lib/api/generated/model";
import {
  createSpecification,
  listLinks,
  readSpecification,
  updateSpecification,
} from "../lib/api";
import {
  initialValues,
  kindLabels,
  relatedHref,
  screenListDetailHref,
  specificationCode,
  specificationHref,
  specificationKeys,
  statusLabels,
  type Kind,
} from "../lib/specification";
import {
  createDesignCollection,
  designKey,
  readDesignCollections,
  readDesignDiagram,
  saveScreenListEdits,
  savePlacements,
  saveScreenEdgePlacement,
  screenKinds,
  updateDesignCollection,
  updateMemberships,
} from "../lib/workspace";
import type { ManualRoute } from "../lib/orthogonal-route";
import { readScreenGraph } from "../lib/screen-graph";
import { asObject, asString } from "../lib/openapi-schema";
import { GridColumnSettings } from "@/components/shared/grids/grid-column-settings";
import { useGridColumnPreferences } from "@/hooks/use-grid-column-preferences";
import { designDetailHref } from "../lib/design-navigation";
import {
  DatabaseDictionary,
  dictionaryColumnDefinitions,
  DesignResultLink,
  DesignResults,
  ResultText,
} from "./workspace/design-results";
import { SpecificationPage } from "./specification-page";
import { ApiSetSettings } from "./workspace/api-set-settings";
import { DesignCanvas } from "./workspace/design-canvas";
import { ScreenDiagramEditor } from "./workspace/screen-diagram-editor";
import { ConstraintDetails } from "./workspace/design-details";
import { DesignNodeList } from "./workspace/design-node-list";
import {
  useScreenPaneWidth,
  useScreenViewPreference,
} from "../lib/screen-view-preference";
import { DiagramWorkspacePane } from "./workspace/diagram-workspace-pane";
import { DesignOverview } from "./workspace/design-overview";
import { DesignReviewRequestDialog } from "./workspace/design-review-requests";
import { ScreenLayoutsView } from "./workspace/screen-layouts-view";
import { useTableGrid } from "@/components/shared/grids/use-table-grid";
import { ScreenListTable } from "./workspace/screen-list-table";
import { ScreenWorkPane } from "./workspace/screen-work-pane";
import { DesignBatchCreate } from "./workspace/design-batch-create";
import { ScreenCreatePane } from "./workspace/screen-create-pane";
import { DesignFormats, OpenApiImportPanel } from "./workspace/design-formats";

type View = "all" | Kind;
const designTabs = [
  ["all", "設計概要"],
  ["screen", kindLabels.screen],
  ["api", kindLabels.api],
  ["database", kindLabels.database],
] as const satisfies ReadonlyArray<readonly [View, string]>;
const selectClass = "h-8 min-w-0 rounded-md border bg-background px-2 text-sm";

const databaseListColumns = {
  id: { label: "ID", width: 96, required: true },
  title: { label: "論理名", width: 226, required: true },
  physical: { label: "物理名", width: 164, required: false },
  schema: { label: "スキーマ", width: 110, required: false },
  model: { label: "DBモデル", width: 150, required: false },
  columns: { label: "カラム", width: 82, required: false },
  foreignKeys: { label: "外部キー", width: 94, required: false },
  logical: { label: "論理関連", width: 94, required: false },
  status: { label: "状態", width: 100, required: false },
  updated: { label: "更新日時", width: 146, required: false },
} as const;
const apiListColumnDefinitions = {
  id: { label: "ID", width: 96, required: true },
  title: { label: "API名", width: 245, required: true },
  method: { label: "メソッド", width: 100 },
  path: { label: "パス", width: 215 },
  collection: { label: "仕様セット", width: 150 },
  status: { label: "状態", width: 98 },
} as const;

export function SpecificationsPage({ projectId }: { projectId: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const workspaceGuardRef = useRef<(() => boolean) | null>(null);
  const raw = params.get("kind");
  const { user } = useAuth();
  const kind: View =
    raw === "screen" || raw === "api" || raw === "database" ? raw : "all";
  const navigate = (updates: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    router.push(next.size ? `${pathname}?${next}` : pathname, {
      scroll: false,
    });
  };
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <nav
        aria-label="設計ワークスペース"
        className="flex flex-wrap gap-0.5 border-b"
      >
        {designTabs.map(([tab, label]) => (
          <Button
            asChild
            key={tab}
            variant="ghost"
            size="sm"
            className="rounded-none border-b-2 border-transparent aria-[current=page]:border-b-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary"
          >
            <Link
              href={
                tab === kind
                  ? `${pathname}${params.size ? `?${params}` : ""}`
                  : `${pathname}${tab === "all" ? "" : `?kind=${tab}`}`
              }
              aria-current={tab === kind ? "page" : undefined}
              onNavigate={(event) => {
                if (tab === kind || workspaceGuardRef.current?.() === false)
                  event.preventDefault();
              }}
            >
              {label}
            </Link>
          </Button>
        ))}
      </nav>
      {kind === "all" ? (
        <DesignOverview projectId={projectId} />
      ) : (
        <DesignBrowser
          key={`${user?.id ?? "unknown"}:${projectId}:${kind}`}
          projectId={projectId}
          kind={kind}
          initialGroup={params.get("group") ?? ""}
          initialView={params.get("view") ?? ""}
          expanded={params.get("expanded") === "1"}
          unclassified={params.get("unclassified") === "1"}
          focusScreen={Number(params.get("screen")) || undefined}
          onNavigate={navigate}
          workspaceGuardRef={workspaceGuardRef}
        />
      )}
    </div>
  );
}

function DesignBrowser({
  projectId,
  kind,
  initialGroup,
  initialView,
  expanded,
  unclassified,
  focusScreen,
  onNavigate,
  workspaceGuardRef,
}: {
  projectId: number;
  kind: Kind;
  initialGroup: string;
  initialView: string;
  expanded: boolean;
  unclassified: boolean;
  focusScreen?: number;
  onNavigate: (updates: Record<string, string>) => void;
  workspaceGuardRef: MutableRefObject<(() => boolean) | null>;
}) {
  const router = useRouter();
  const cache = useQueryClient();
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const canCreate = canCreateDocument(currentProjectRole);
  const canEdit = canUpdateDocument(currentProjectRole);
  const browserParams = useSearchParams();
  const inlineGuard = useRef<(() => boolean) | null>(null);
  const setBrowser = (updates: Record<string, string>, push = false) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const href = `${window.location.pathname}?${next}`;
    if (push) window.history.pushState(null, "", href);
    else window.history.replaceState(null, "", href);
  };
  const group = initialGroup;
  const setGuard = useCallback(
    (guard: (() => boolean) | null) => {
      inlineGuard.current = guard;
      if (kind === "api") workspaceGuardRef.current = guard;
    },
    [kind, workspaceGuardRef],
  );
  useEffect(() => {
    if (kind === "api")
      return () => {
        workspaceGuardRef.current = null;
      };
  }, [kind, workspaceGuardRef]);
  const setGroup = (group: string) => {
    setEdge(undefined);
    setSelected(new Set());
    if (kind === "screen")
      onNavigate({
        group,
        screen: "",
        view: "diagram",
        expanded: "",
        unclassified: "",
      });
    else setBrowser({ group, page: "", table: "" });
  };
  const setId = browserParams.get("set") ?? "";
  const setSetId = (set: string) => setBrowser({ set, page: "", table: "" });
  const q = browserParams.get("q") ?? "";
  const setQ = (q: string) => setBrowser({ q, page: "", table: "" });
  const namespace = browserParams.get("namespace") ?? "";
  const setNamespace = (namespace: string) =>
    setBrowser({ namespace, page: "", table: "" });
  const state = browserParams.get("state") ?? "";
  const apiId = Number(browserParams.get("api")) || undefined;
  const tableId = Number(browserParams.get("table")) || undefined;
  const schema = useDeferredValue(namespace);
  const search = useDeferredValue(q);
  const page = Math.min(
    100_000,
    Math.max(1, Math.trunc(Number(browserParams.get("page")) || 1)),
  );
  const setPage = (value: number) =>
    setBrowser({ page: value === 1 ? "" : String(value), table: "" });
  const [multiSelected, setSelected] = useState<Set<number>>(new Set());
  const selected = multiSelected.size
    ? multiSelected
    : kind === "database" && tableId
      ? new Set([tableId])
      : multiSelected;
  const erViewportCapture = useRef<(() => () => void) | null>(null);
  const registerErViewport = useCallback(
    (capture: (() => () => void) | null) => {
      erViewportCapture.current = capture;
    },
    [],
  );
  const inspectorEnter = useRef<HTMLElement>(null);
  const inspectorTitle = useRef<HTMLHeadingElement>(null);
  const relationReturn = useRef<{
    focus: HTMLElement | null;
    restore?: () => void;
  }>(undefined);
  const [edge, setEdge] = useState<DesignEdge>();
  const [newConnection, setNewConnection] = useState<{
    targetId?: number;
    request: number;
  }>();
  const connectionRequest = useRef(0);
  const [connectionSaving, setConnectionSaving] = useState(false);
  const [name, setName] = useState("");
  const [screenAdding, setScreenAdding] = useState(false);
  const [newScreenResult, setNewScreenResult] = useState<{
    id: number;
    title: string;
  }>();
  const screenCreateGuard = useRef<(() => boolean) | null>(null);
  const screenAddingTrigger = useRef<HTMLElement | null>(null);
  const layoutAddingTrigger = useRef<HTMLButtonElement | null>(null);
  const closeScreenAdd = () => {
    setScreenAdding(false);
    requestAnimationFrame(() =>
      screenAddingTrigger.current?.focus({ preventScroll: true }),
    );
  };
  const [creation, setCreation] = useState<{
    x?: number;
    y?: number;
  } | null>(null);
  const [batchCreate, setBatchCreate] = useState<{
    setId: string;
    namespace: string;
    group: string;
    label: string;
  } | null>(null);
  const createTrigger = useRef<HTMLButtonElement>(null);
  const batchTrigger = useRef<HTMLButtonElement>(null);
  const batchGuard = useRef<(() => boolean) | null>(null);
  const [left, setOtherLeft] = useState(true);
  const [explorerView, setExplorerView] = useState<string>();
  const explorerId = useId();
  const compactExplorerToggle = useRef<HTMLButtonElement>(null);
  const [right, setRight] = useState(true);
  const [maximized, setMaximized] = useState(false);
  const logical = browserParams.get("links") === "logical";
  const neighborhood = browserParams.get("scope") === "nearby";
  const direction = browserParams.get("direction") ?? "both";
  const hops = browserParams.get("hops") === "2" ? 2 : 1;
  const [relationSearch, setRelationSearch] = useState("");

  const [previewNodes] = useScreenViewPreference<boolean>(
    projectId,
    "preview",
    false,
  );
  const apiSort =
    browserParams.get("apiClassification") === "tag"
      ? "tag"
      : browserParams.get("apiClassification") === "group"
        ? "group"
        : "path";
  const order =
    browserParams.get("designSort") === "descending"
      ? "descending"
      : "ascending";
  const setOrder = (next: string) =>
    setBrowser({ designSort: next === "ascending" ? "" : next }, true);
  const dbListLayout = useGridColumnPreferences(
    projectId,
    "db-table-columns",
    databaseListColumns,
  );
  const apiListLayout = useGridColumnPreferences(
    projectId,
    "api-list-columns",
    apiListColumnDefinitions,
  );
  const dictionaryLayout = useGridColumnPreferences(
    projectId,
    "db-dictionary-columns",
    dictionaryColumnDefinitions,
  );
  const dictionaryQuery = browserParams.get("columnQuery") ?? "";
  const dictionarySearch = useDeferredValue(dictionaryQuery);
  const visibleDbColumns = dbListLayout.visible;
  const [collectionEditor, setCollectionEditor] = useState<
    CollectionRead | "group" | "api_set" | "db_model" | null
  >(null);
  const view = initialView || (kind === "api" ? "tree" : "diagram");
  const hasExplorer = [
    "tree",
    "diagram",
    "dictionary",
    "list",
    "output",
  ].includes(view);
  const explorerSize = useScreenPaneWidth(
    projectId,
    `explorer-width:${kind}`,
    222,
  );
  const [explorerQuery, setExplorerQuery] = useState("");
  const explorerSearch = useDeferredValue(explorerQuery)
    .trim()
    .toLocaleLowerCase();
  const inspectorSize = useScreenPaneWidth(
    projectId,
    `inspector-width:${kind}`,
    300,
  );
  const compactExplorerOpen = explorerView === view;
  const dictionaryAll =
    kind === "database" &&
    view === "dictionary" &&
    browserParams.get("dictionary") === "all";
  const pageSize = dictionaryAll ? 12 : 50;
  const isScreen = kind === "screen";
  const screenView = view === "list" || view === "layouts" ? view : "diagram";
  const screenGraph = isScreen && screenView === "diagram";
  const listGuard = useRef<(() => boolean) | null>(null);
  const [lastDiagram, setLastDiagram] = useState({
    group: "",
    screen: undefined as number | undefined,
    expanded: false,
  });
  const [lastList, setLastList] = useState({
    group: "",
    unclassified: false,
    visited: false,
  });
  if (
    screenGraph &&
    (lastDiagram.group !== group ||
      lastDiagram.screen !== focusScreen ||
      lastDiagram.expanded !== expanded)
  )
    setLastDiagram({ group, screen: focusScreen, expanded });
  if (
    isScreen &&
    screenView === "list" &&
    (!lastList.visited ||
      lastList.group !== group ||
      lastList.unclassified !== unclassified)
  )
    setLastList({ group, unclassified, visited: true });
  const diagramGroup = screenGraph ? group : lastDiagram.group;
  const screenId = screenGraph ? focusScreen : lastDiagram.screen;
  const diagramExpanded = screenGraph ? expanded : lastDiagram.expanded;
  const collapsed = isScreen && !diagramGroup && !screenId && !diagramExpanded;
  const listGroup = screenView === "list" ? group : lastList.group;
  const listUnclassified =
    screenView === "list" ? unclassified : lastList.unclassified;
  const [searchPreference, setScreenSearch] = useScreenViewPreference<string>(
    projectId,
    "list-search",
    "",
  );
  const [listPage, setListPage] = useScreenViewPreference<number>(
    projectId,
    "list-page",
    1,
  );
  const screenSearch = useDeferredValue(searchPreference);
  const refresh = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: designKey(projectId) }),
      cache.invalidateQueries({ queryKey: specificationKeys.all(projectId) }),
    ]);
  };
  const collections = useQuery({
    queryKey: [...designKey(projectId), "collections"],
    queryFn: () => readDesignCollections(projectId),
  });
  const groups =
    collections.data?.filter((item) => item.kind === "group") ?? [];
  const sets =
    collections.data?.filter(
      (item) => item.kind === (kind === "api" ? "api_set" : "db_model"),
    ) ?? [];
  const selectedSet = sets.find((item) => item.id === setId);
  const graphKey = [
    ...designKey(projectId),
    kind,
    isScreen ? diagramGroup : group,
    setId,
    isScreen ? null : search,
    schema,
    state,
    isScreen ? null : page,
    isScreen || view === "diagram",
    dictionaryAll,
    screenId,
    isScreen && !collapsed && previewNodes,
  ] as const;
  const graph = useQuery({
    queryKey: graphKey,
    queryFn: ({ signal }) => {
      const params = {
        kind,
        group_id: screenId
          ? undefined
          : (isScreen ? diagramGroup : group) || undefined,
        screen_id: screenId,
        thumbnails: isScreen && !collapsed && previewNodes,
        collection_id: setId || undefined,
        include_references: isScreen || view === "diagram",
        q: isScreen ? undefined : search,
        namespace: kind === "database" ? schema : undefined,
        state:
          kind === "database" && Object.hasOwn(statusLabels, state)
            ? (state as DesignNode["status"])
            : undefined,
        page: isScreen ? 1 : page,
        page_size: pageSize,
        dictionary_columns: dictionaryAll || undefined,
      };
      return isScreen
        ? readScreenGraph(projectId, params, signal)
        : readDesignDiagram(projectId, params, { signal });
    },
    retry: false,
    enabled: isScreen || view !== "output",
  });
  const id =
    kind === "api" ? apiId : selected.size === 1 ? [...selected][0] : undefined;
  const nodes = graph.data?.nodes ?? [];
  const outsidePage = new Set(graph.data?.reference_ids ?? []);
  const matches = nodes.filter(
    (node) =>
      !outsidePage.has(node.id) &&
      (!group || node.group_ids?.includes(group)) &&
      (!setId || node.collection_id === setId),
  );
  const explorerNodes =
    view === "list" && explorerSearch
      ? matches.filter((node) =>
          [
            specificationCode(node),
            node.title,
            node.identifier,
            node.subtype,
            ...groups
              .filter((group) => node.group_ids?.includes(group.id))
              .map((group) => group.name),
          ].some((value) =>
            value?.toLocaleLowerCase().includes(explorerSearch),
          ),
        )
      : matches;
  const matchingIds = new Set(matches.map((node) => node.id));
  const edgeList = (graph.data?.edges ?? []).filter(
    (item) =>
      (kind !== "database" ||
        item.kind === (logical ? "logical" : "foreign_key")) &&
      (matchingIds.has(item.source_id) || matchingIds.has(item.target_id)),
  );
  const referenceIds = new Set(
    edgeList
      .flatMap((item) => [item.source_id, item.target_id])
      .filter((value) => !matchingIds.has(value)),
  );
  const diagram = nodes.filter(
    (node) =>
      !node.placement?.hidden &&
      (matchingIds.has(node.id) || referenceIds.has(node.id)),
  );
  const active = nodes.find((node) => node.id === (edge?.source_id ?? id));
  const rootId = tableId ?? id;
  const relatedIds = new Set(rootId ? [rootId] : []);
  const nearbyEdges = new Set<string>();
  const edgeKey = (item: DesignEdge) => `${item.source_id}:${item.id}`;
  for (let hop = 0; hop < hops && rootId; hop++) {
    const frontier = new Set(relatedIds);
    for (const item of edgeList) {
      if (
        (direction !== "incoming" && frontier.has(item.source_id)) ||
        (direction !== "outgoing" && frontier.has(item.target_id))
      ) {
        relatedIds.add(item.source_id);
        relatedIds.add(item.target_id);
        nearbyEdges.add(edgeKey(item));
      }
    }
  }
  const useNearby = Boolean(neighborhood && rootId);
  const visibleEdges = useNearby
    ? edgeList.filter((item) => nearbyEdges.has(edgeKey(item)))
    : edgeList;
  const names = new Map(
    nodes.map((node) => [
      node.id,
      [node.subtype, node.identifier].filter(Boolean).join(".") || node.title,
    ]),
  );
  const relationTerm = relationSearch.trim().toLocaleLowerCase();
  const inspectorEdges = (
    useNearby
      ? visibleEdges
      : rootId
        ? edgeList.filter(
            (item) => item.source_id === rootId || item.target_id === rootId,
          )
        : edgeList
  ).filter((item) =>
    [item.name, names.get(item.source_id), names.get(item.target_id)].some(
      (name) => name?.toLocaleLowerCase().includes(relationTerm),
    ),
  );
  const openEdge = (item: DesignEdge) => {
    if (
      connectionSaving ||
      (newConnection && !window.confirm("編集中の接続を破棄しますか？"))
    )
      return;
    const focus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    inspectorEnter.current = focus;
    if (!edge)
      relationReturn.current = {
        focus,
        restore: erViewportCapture.current?.(),
      };
    setNewConnection(undefined);
    setEdge(item);
    setRight(true);
    requestAnimationFrame(() =>
      inspectorTitle.current?.focus({ preventScroll: true }),
    );
  };
  function focusDiagramOrigin(origin?: HTMLElement | null) {
    requestAnimationFrame(() => {
      const canvas = document.querySelector<HTMLElement>(
        '[aria-label="設計図キャンバス"]',
      );
      (origin?.isConnected && !origin.closest('[aria-label="インスペクター"]')
        ? origin
        : canvas
      )?.focus({ preventScroll: true });
    });
  }
  function inspectorBack() {
    if (
      connectionSaving ||
      (newConnection && !window.confirm("編集中の接続を破棄しますか？"))
    )
      return;
    const previous = relationReturn.current;
    relationReturn.current = undefined;
    setEdge(undefined);
    setNewConnection(undefined);
    previous?.restore?.();
    requestAnimationFrame(() => {
      if (previous?.focus?.isConnected)
        previous.focus.focus({ preventScroll: true });
      else inspectorTitle.current?.focus({ preventScroll: true });
    });
  }
  function closeInspector() {
    if (
      connectionSaving ||
      (newConnection && !window.confirm("編集中の接続を破棄しますか？"))
    )
      return;
    setNewConnection(undefined);
    setRight(false);
    focusDiagramOrigin(inspectorEnter.current);
  }
  const select = (value: number, multiple = false) => {
    if (kind === "api") {
      if (apiId !== value) {
        if (inlineGuard.current?.() === false) return false;
        setBrowser(
          { api: String(value), tab: "", focus: "", version: "" },
          true,
        );
      }
      return true;
    }
    if (view === "dictionary") {
      setBrowser({ table: String(value), dictionary: "" }, true);
      return true;
    }
    inspectorEnter.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    relationReturn.current = undefined;
    setEdge(undefined);
    setNewConnection(undefined);
    setRight(true);
    if (!multiple) {
      if (kind === "database") setBrowser({ table: String(value) });
      setSelected(new Set([value]));
      return true;
    }
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
    return true;
  };
  const selectFromExplorer = (value: number, multiple = false) => {
    if (!select(value, multiple) || multiple) return;
    const toggle = compactExplorerToggle.current;
    if (toggle?.getClientRects().length) {
      setExplorerView(undefined);
      toggle.focus();
    }
  };
  const place = useMutation({
    mutationFn: async (positions: PlacementInput[]) => {
      const saved = await savePlacements(projectId, {
        group_id: screenId ? null : (isScreen ? diagramGroup : group) || null,
        screen_id: screenId,
        placements: positions,
      });
      await cache.invalidateQueries({
        queryKey: [...designKey(projectId), kind],
      });
      return saved;
    },
  });
  const routeSave = useMutation({
    mutationFn: ({
      edge,
      route,
    }: {
      edge: DesignEdge;
      route: ManualRoute | null;
    }) =>
      saveScreenEdgePlacement(projectId, {
        group_id: screenId ? null : (isScreen ? diagramGroup : group) || null,
        screen_id: screenId,
        source_id: edge.source_id,
        transition_id: edge.id,
        version: edge.route_placement?.version ?? 0,
        route,
      }),
    onSuccess: refresh,
    onError: () => void graph.refetch(),
  });
  const latestIsPlacement = place.submittedAt >= routeSave.submittedAt;
  const latestDiagramSave = latestIsPlacement ? place : routeSave;
  const { reset: resetDiagramSave } = latestDiagramSave;
  const [verifiedDiagramSave, setVerifiedDiagramSave] = useState(false);
  const diagramSaveState = latestDiagramSave.isPending
    ? "pending"
    : latestDiagramSave.isError
      ? mutationFailure(latestDiagramSave.error)
      : latestDiagramSave.isSuccess || verifiedDiagramSave
        ? "success"
        : "idle";
  const verifyDiagramSave =
    diagramSaveState === "unknown" || diagramSaveState === "conflict"
      ? async () => {
          const latest = await graph.refetch();
          if (!latest.isSuccess) return null;
          const placements = place.variables;
          const route = routeSave.variables;
          const applyWasConfirmed = latestIsPlacement
            ? Boolean(
                placements?.length &&
                placements.every((input) => {
                  const saved = latest.data.nodes.find(
                    (node) => node.id === input.specification_id,
                  )?.placement;
                  return (
                    saved?.x === input.x &&
                    saved.y === input.y &&
                    Boolean(saved.hidden) === Boolean(input.hidden)
                  );
                }),
              )
            : Boolean(
                route &&
                latest.data.edges.some(
                  (edge) =>
                    edge.id === route.edge.id &&
                    edge.source_id === route.edge.source_id &&
                    hashKey([edge.route_placement?.route ?? null]) ===
                      hashKey([route.route]),
                ),
              );
          resetDiagramSave();
          setVerifiedDiagramSave(applyWasConfirmed);
          return {
            applyWasConfirmed,
            kind: latestIsPlacement
              ? ("placement" as const)
              : ("route" as const),
          };
        }
      : undefined;
  useEffect(() => {
    if (diagramSaveState !== "success") return;
    const timer = window.setTimeout(() => {
      setVerifiedDiagramSave(false);
      resetDiagramSave();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [diagramSaveState, resetDiagramSave]);
  const diagramSaveNotice = {
    state: diagramSaveState,
    verifying: graph.isFetching,
    onVerify: verifyDiagramSave,
  };
  function createDesignDraft(title: string, context = { setId, namespace }) {
    const { content } = initialValues(kind);
    if (content.type === "api") {
      content.method = null;
      content.provisional = true;
    }
    if (content.type === "screen" && screenView === "layouts")
      content.screen_kind = "layout";
    if (
      (content.type === "api" || content.type === "database") &&
      context.setId
    )
      content.collection_id = context.setId;
    if (content.type === "database" && context.namespace)
      content.namespace = context.namespace;
    return createSpecification(projectId, { title, summary: "", content });
  }
  const create = useMutation({
    mutationFn: async ({
      title,
      asGroup,
    }: {
      title: string;
      asGroup: string;
    }) => {
      if (isScreen && canEdit) {
        const request = {
          request_id: crypto.randomUUID(),
          edits: [
            {
              title,
              group_ids: asGroup ? [asGroup] : undefined,
              screen_kind: (screenView === "layouts" ? "layout" : "other") as
                "layout" | "other",
            },
          ],
        };
        const [created] = await saveScreenListEdits(projectId, request);
        return {
          row: created,
          createdKind: screenView === "layouts" ? "layout" : "screen",
        };
      }
      const created = await createDesignDraft(title);
      if (asGroup) {
        try {
          await updateMemberships(projectId, created.id, {
            version: created.version,
            group_ids: [asGroup],
          });
        } catch {
          return {
            row: created,
            partial:
              "設計を作成しました。グループへの登録はプロパティから再試行できます。",
          };
        }
      }
      try {
        if (
          creation?.x !== undefined &&
          creation.y !== undefined &&
          kind !== "api"
        ) {
          await savePlacements(projectId, {
            group_id: group || null,
            placements: [
              { specification_id: created.id, x: creation.x, y: creation.y },
            ],
          });
        }
      } catch {
        return {
          row: created,
          partial:
            "設計を作成しました。配置または接続の保存を再試行してください。",
        };
      }
      return { row: created };
    },
    onSuccess: async ({ row }) => {
      setName("");
      setCreation(null);
      if (
        !isScreen &&
        ((graph.data?.total ?? 0) >= 50 ||
          (q && !row.title.toLowerCase().includes(q.toLowerCase())))
      ) {
        setPage(1);
        setQ(row.title);
      }
      select(row.id);
      await refresh();
    },
  });
  async function reflectSavedTitles(saved: SpecificationRead[]) {
    if (!saved.length) return;
    const current = cache
      .getQueryCache()
      .find({ queryKey: graphKey, exact: true });
    const byId = new Map(saved.map((row) => [row.id, row]));
    const detailKeys = saved.map((row) =>
      specificationKeys.detail(projectId, row.id),
    );
    const graphOptions = { queryKey: graphKey, exact: true } as const;
    // The server pages by immutable ID. Search and status may change list membership.
    const needsSync =
      Boolean(search.trim()) ||
      Boolean(
        state &&
        graph.data?.nodes.some((node) => {
          const latest = byId.get(node.id);
          return latest && latest.status !== node.status;
        }),
      );
    await Promise.all([
      ...detailKeys.map((queryKey) =>
        cache.cancelQueries({ queryKey, exact: true }),
      ),
      cache.cancelQueries(graphOptions),
    ]);
    saved.forEach((row) =>
      cache.setQueryData<SpecificationRead>(
        specificationKeys.detail(projectId, row.id),
        (previous) =>
          previous && previous.version > row.version ? previous : row,
      ),
    );
    if (!needsSync) {
      cache.setQueryData(
        graphKey,
        (previous: typeof graph.data) =>
          previous && {
            ...previous,
            nodes: previous.nodes.map((node) => {
              const row = byId.get(node.id);
              return row && node.version <= row.version
                ? {
                    ...node,
                    title: row.title,
                    summary: row.summary ?? "",
                    status: row.status,
                    version: row.version,
                    updated_at: row.updated_at,
                  }
                : node;
            }),
          },
      );
    }
    void cache.invalidateQueries({
      queryKey: designKey(projectId),
      predicate: (query) =>
        query !== current && query.queryKey[2] !== "collections",
      refetchType: "none",
    });
    void cache.invalidateQueries({
      queryKey: specificationKeys.all(projectId),
      predicate: ({ queryKey }) =>
        !(
          queryKey.length === 3 &&
          typeof queryKey[2] === "number" &&
          byId.has(queryKey[2])
        ),
      refetchType: "none",
    });
    if (needsSync) await cache.invalidateQueries(graphOptions);
  }
  const reflectSavedTitle = (row: SpecificationRead) =>
    reflectSavedTitles([row]);
  const createLabel = kind === "api" ? "APIを追加" : "テーブルを追加";
  const saveName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (name.trim() && !create.isPending && !createUnconfirmed)
      create.mutate({ title: name.trim(), asGroup: group });
  };
  const sorted = [...matches].sort((a, b) =>
    order === "ascending"
      ? a.title.localeCompare(b.title, "ja")
      : b.title.localeCompare(a.title, "ja"),
  );
  const listColumns = kind === "api" ? apiListLayout.visible : visibleDbColumns;
  const listIds = sorted.map((node) => node.id);
  const listNodes = new Map(sorted.map((node) => [node.id, node]));
  const collectionNames = new Map(sets.map((item) => [item.id, item.name]));
  const valuesFor = (node: DesignNode) => {
    const collection =
      collectionNames.get(node.collection_id ?? "") ?? "未所属";
    return {
      id: specificationCode(node),
      title: node.title,
      method: node.subtype,
      path: node.identifier,
      collection,
      physical: node.identifier,
      schema: node.subtype,
      model: collection,
      columns: node.column_count,
      foreignKeys: node.foreign_key_count,
      logical: node.logical_relation_count,
      status: statusLabels[node.status],
      updated: formatDateTime(node.updated_at),
    };
  };
  const listSelectionKey = JSON.stringify([
    kind,
    view,
    group,
    setId,
    schema,
    state,
    page,
    search,
    order,
    listIds,
    listColumns,
  ]);
  const paste = useGridTitlePaste({
    rows: listIds,
    columns: listColumns,
    scope: listSelectionKey,
    getItem: (id) => (canEdit ? listNodes.get(id) : undefined),
    maxLength: 200,
    save: ({ id, after, version }) =>
      saveDesignTitle(projectId, id, after, version),
    reconcile: reflectSavedTitles,
    label: (id) => specificationCode({ id, kind }),
  });
  const listGrid = useTableGrid({
    rows: listIds,
    columns: listColumns,
    scope: listSelectionKey,
    onPasteCells: canEdit ? paste.prepare : undefined,
    onSelectCells: (): void => {
      rowsSelected.clear();
    },
    value: ({ id, column }) => {
      const node = listNodes.get(id);
      return node ? valuesFor(node)[column] : undefined;
    },
  });
  const rowsSelected = useGridRowSelection({
    rows: listIds,
    scope: listSelectionKey,
    onSelectRows: listGrid.clear,
  });
  const columnLabels =
    kind === "api"
      ? apiListLayout.visible.map((key) => apiListColumnDefinitions[key].label)
      : visibleDbColumns.map((key) => databaseListColumns[key].label);
  function listCopyRows(ids: number[]) {
    return [
      columnLabels,
      ...ids.flatMap((id) => {
        const node = listNodes.get(id);
        if (!node) return [];
        const values = valuesFor(node);
        return [listColumns.map((column) => values[column])];
      }),
    ];
  }
  function listCheckbox(node: DesignNode) {
    const checked = rowsSelected.checked.has(node.id);
    return (
      <td className="sticky left-0 z-[2] w-10 bg-background">
        <Checkbox
          checked={checked}
          aria-label={`${specificationCode(node)}を選択`}
          onClick={(event) => {
            if (event.shiftKey) {
              event.preventDefault();
              rowsSelected.toggle(node.id, !checked, true);
            }
          }}
          onKeyDown={(event) => {
            if (
              event.shiftKey &&
              (event.key === " " || event.key === "Enter")
            ) {
              event.preventDefault();
              rowsSelected.toggle(node.id, !checked, true);
            }
          }}
          onCheckedChange={(next) =>
            rowsSelected.toggle(node.id, next === true, false)
          }
        />
      </td>
    );
  }

  const reviewTargets = matches.filter(
    (design) => selected.has(design.id) && design.status !== "approved",
  );
  const detailHref = (id: number, columnId?: string) =>
    designDetailHref(
      projectId,
      id,
      view,
      browserParams,
      columnId
        ? { tab: "columns", focus: `content/columns/${columnId}/physical_name` }
        : undefined,
    );
  const dictionaryHref = (node: DesignNode, column?: string) => {
    const context = new URLSearchParams(browserParams);
    context.set("table", String(node.id));
    return designDetailHref(
      projectId,
      node.id,
      view,
      context,
      column
        ? { tab: "columns", focus: `content/columns/${column}/physical_name` }
        : undefined,
    );
  };
  const dictionaryNode =
    matches.find((node) => node.id === tableId) ?? matches[0];
  const filterState = (
    <label className="grid gap-1 text-xs font-medium">
      状態
      <select
        className={selectClass}
        value={state}
        onChange={(event) =>
          setBrowser({ state: event.target.value, page: "", table: "" })
        }
      >
        <option value="">すべての状態</option>
        {Object.entries(statusLabels).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
  const searchInput = (
    <Input
      aria-label="設計を検索"
      placeholder="コード・設計名・識別子を検索"
      value={q}
      maxLength={200}
      onChange={(event) => {
        setPage(1);
        setQ(event.target.value);
      }}
    />
  );
  if (isScreen) {
    const newScreen = () => {
      screenAddingTrigger.current =
        document.activeElement as HTMLElement | null;
      setNewScreenResult(undefined);
      setScreenAdding(true);
    };
    const closeScreenOnDeparture = () => {
      if (screenCreateGuard.current?.() === false) return false;
      if (screenAdding) setScreenAdding(false);
      return true;
    };
    const addLayout = (event: MouseEvent<HTMLButtonElement>) => {
      layoutAddingTrigger.current = event.currentTarget;
      create.reset();
      setCreation({});
    };
    return (
      <ScreenDiagramEditor
        projectId={projectId}
        view={screenView}
        groupId={diagramGroup}
        screenId={screenId}
        expanded={diagramExpanded}
        listGroup={listGroup}
        listUnclassified={listUnclassified}
        listGuard={listGuard}
        workspaceGuardRef={workspaceGuardRef}
        onListScopeChange={() => setListPage(1)}
        onPaneDeparture={closeScreenOnDeparture}
        rightPane={
          canCreate &&
          screenAdding && (
            <ScreenCreatePane
              projectId={projectId}
              groups={groups}
              groupId={(screenView === "list" ? listGroup : diagramGroup) || ""}
              canEdit={canEdit}
              close={closeScreenAdd}
              guardRef={screenCreateGuard}
              created={(row, open) => {
                setNewScreenResult(row);
                closeScreenAdd();
                void refresh();
                if (open)
                  router.push(
                    screenView === "list"
                      ? screenListDetailHref(
                          projectId,
                          row.id,
                          listGroup,
                          listUnclassified,
                        )
                      : specificationHref(projectId, row.id),
                  );
              }}
            />
          )
        }
        renderAlternate={(diagramReturn) => (
          <>
            {(lastList.visited || screenView === "list") && (
              <div
                className={
                  screenView === "list"
                    ? "flex min-h-0 flex-1 flex-col"
                    : "hidden"
                }
              >
                <ScreenListTable
                  projectId={projectId}
                  canEdit={canEdit}
                  canCreate={canCreate}
                  groups={groups}
                  groupId={listGroup}
                  unclassified={listUnclassified}
                  onUnclassified={(value) => {
                    setListPage(1);
                    onNavigate({ unclassified: value ? "1" : "" });
                  }}
                  search={screenSearch}
                  searchValue={searchPreference}
                  onSearch={(value) => {
                    setListPage(1);
                    setScreenSearch(value);
                  }}
                  page={listPage}
                  onPage={setListPage}
                  onCreate={newScreen}
                  created={newScreenResult}
                  onCreated={setNewScreenResult}
                  guardCreateDeparture={closeScreenOnDeparture}
                  diagramReturn={diagramReturn}
                  navigationGuardRef={listGuard}
                  active={screenView === "list"}
                />
              </div>
            )}
            {screenView === "layouts" && (
              <ScreenLayoutsView
                projectId={projectId}
                canCreate={canCreate}
                onCreate={addLayout}
                createdId={
                  create.data?.createdKind === "layout"
                    ? create.data.row.id
                    : undefined
                }
              />
            )}
          </>
        )}
        canEdit={canEdit}
        canCreate={canCreate}
        groups={groups}
        groupLoading={collections.isPending}
        graph={graph.data}
        loading={graph.isPending}
        graphError={graph.error}
        onRetry={() => void graph.refetch()}
        onNavigate={onNavigate}
        onOpen={(id) =>
          router.push(
            screenView === "list"
              ? screenListDetailHref(projectId, id, listGroup, listUnclassified)
              : specificationHref(projectId, id),
          )
        }
        onAddScreen={newScreen}
        createdId={
          create.data?.createdKind === "screen" ? create.data.row.id : undefined
        }
        onPlace={(positions) => place.mutateAsync(positions)}
        onRoute={(edge, route) => routeSave.mutateAsync({ edge, route })}
        busy={place.isPending || routeSave.isPending}
        saveNotice={diagramSaveNotice}
        onSave={refresh}
        footerAlert={
          (screenView === "diagram" && newScreenResult) ||
          place.error ||
          graph.data?.has_more_references ||
          (graph.data?.total ?? 0) > 500 ? (
            <div className="shrink-0 px-2 py-1 text-xs text-muted-foreground">
              {screenView === "diagram" && newScreenResult && (
                <p
                  role="status"
                  className="truncate"
                  title={newScreenResult.title}
                >
                  {newScreenResult.title}を下書きに追加しました。{" "}
                  <Link
                    className="text-primary underline"
                    href={specificationHref(projectId, newScreenResult.id)}
                  >
                    {specificationCode({ ...newScreenResult, kind: "screen" })}
                    を開く
                  </Link>
                </p>
              )}
              <FormApiError error={place.error} />
              {graph.data?.has_more_references && (
                <p role="status">
                  参照先の表示上限に達しました。機能別の図で絞り込めます。
                </p>
              )}
              {(graph.data?.total ?? 0) > 500 && (
                <p role="status">
                  図に表示できるのは先頭500画面です。機能別の図で確認できます。
                </p>
              )}
            </div>
          ) : null
        }
        dialogs={
          <Dialog
            open={Boolean(creation)}
            onOpenChange={(open) => {
              if (!open && !create.isPending) setCreation(null);
            }}
          >
            <DialogContent
              onCloseAutoFocus={(event) => {
                const trigger = layoutAddingTrigger.current;
                if (!trigger?.isConnected) return;
                event.preventDefault();
                trigger.focus({ preventScroll: true });
              }}
            >
              <DialogHeader>
                <DialogTitle>共通レイアウトを追加</DialogTitle>
                <DialogDescription>
                  共通レイアウトの下書きを登録します。
                </DialogDescription>
              </DialogHeader>
              <form className="space-y-3" onSubmit={saveName}>
                <Input
                  autoFocus
                  aria-label="新しい画面名"
                  placeholder="画面名"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  maxLength={200}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      (event.nativeEvent.isComposing || event.keyCode === 229)
                    )
                      event.preventDefault();
                  }}
                />
                <FormApiError error={create.error} />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={create.isPending}
                    onClick={() => setCreation(null)}
                  >
                    取消
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={create.isPending || !name.trim()}
                  >
                    画面を追加
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        }
      />
    );
  }
  const viewNavigation = (
    <div
      className="flex flex-col items-stretch gap-0.5"
      aria-label="設計の表示形式"
    >
      {(kind === "api"
        ? [
            ["tree", "API一覧"],
            ["output", "OpenAPI 取込・出力"],
          ]
        : [
            ["diagram", "ER図"],
            ["list", "テーブル一覧"],
            ["dictionary", "データ辞書"],
            ["output", "DDL"],
          ]
      ).map(([key, label]) => {
        const current =
          view === key || (kind === "api" && key === "tree" && view === "list");
        return (
          <Button
            key={key}
            size="sm"
            className="justify-start"
            variant={current ? "secondary" : "ghost"}
            aria-pressed={current}
            onClick={() => {
              if (
                current ||
                connectionSaving ||
                inlineGuard.current?.() === false ||
                batchGuard.current?.() === false ||
                !allowCreateDeparture() ||
                (newConnection &&
                  !window.confirm("編集中の接続を破棄しますか？"))
              )
                return;
              setBatchCreate(null);
              setCreation(null);
              setName("");
              setExplorerView(undefined);
              setSelected(new Set());
              setEdge(undefined);
              setNewConnection(undefined);
              setBrowser(
                {
                  view: key,
                  page: "",
                  api: "",
                  tab: "",
                  table: kind === "database" && tableId ? String(tableId) : "",
                  focus: "",
                  version: "",
                },
                true,
              );
            }}
          >
            {label}
          </Button>
        );
      })}
    </div>
  );
  const createUnconfirmed =
    create.error && mutationFailure(create.error) === "unknown";
  function allowCreateDeparture() {
    return (
      !create.isPending &&
      (!creation ||
        !name.trim() ||
        window.confirm("入力した名称を破棄しますか？"))
    );
  }
  function closeCreate() {
    if (!allowCreateDeparture()) return;
    setCreation(null);
    setName("");
    requestAnimationFrame(() =>
      createTrigger.current?.focus({ preventScroll: true }),
    );
  }
  function closeBatch() {
    setBatchCreate(null);
    requestAnimationFrame(() =>
      batchTrigger.current?.focus({ preventScroll: true }),
    );
  }
  const content = (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        {graph.error ? viewNavigation : null}
        <div className="flex flex-wrap items-center gap-1">
          {canEdit && reviewTargets.length > 0 && (
            <DesignReviewRequestDialog
              projectId={projectId}
              defaults={reviewTargets}
            />
          )}
          {hasExplorer && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden lg:inline-flex"
              aria-label="左ペイン"
              aria-pressed={left}
              aria-controls={explorerId}
              onClick={() => setOtherLeft(!left)}
            >
              <PanelLeftIcon />
            </Button>
          )}
          {hasExplorer && !graph.error && (
            <Button
              ref={compactExplorerToggle}
              size="sm"
              variant="outline"
              className="lg:hidden"
              aria-controls={explorerId}
              aria-expanded={compactExplorerOpen}
              onClick={() =>
                setExplorerView(compactExplorerOpen ? undefined : view)
              }
            >
              <PanelLeftIcon /> 設計を探す
            </Button>
          )}
          {view === "diagram" && (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="右ペイン"
                aria-pressed={right}
                onClick={() => (right ? closeInspector() : setRight(true))}
              >
                <PanelRightIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={maximized ? "最大化を解除" : "最大化"}
                onClick={() => setMaximized((value) => !value)}
              >
                <ScanIcon />
              </Button>
            </>
          )}
          {canCreate && (
            <>
              {view !== "output" && (
                <Button
                  ref={batchTrigger}
                  size="sm"
                  variant="outline"
                  disabled={Boolean(creation || batchCreate)}
                  onClick={() =>
                    setBatchCreate({
                      setId,
                      namespace,
                      group,
                      label:
                        selectedSet?.name ??
                        (kind === "api" ? "未所属のAPI" : "未所属のテーブル"),
                    })
                  }
                >
                  表から一括登録
                </Button>
              )}
              <Button
                ref={createTrigger}
                size="sm"
                disabled={Boolean(creation || batchCreate)}
                onClick={() => setCreation({})}
              >
                <PlusIcon />
                {createLabel}
              </Button>
            </>
          )}
        </div>
      </div>
      <FormApiError error={create.error ?? place.error} />
      {create.data?.partial && (
        <p role="status" className="text-sm">
          {create.data.partial}
        </p>
      )}
      {collectionEditor && (
        <CollectionEditor
          key={
            typeof collectionEditor === "string"
              ? collectionEditor
              : collectionEditor.id
          }
          projectId={projectId}
          editing={collectionEditor}
          groups={groups}
          onCancel={() => setCollectionEditor(null)}
          onSaved={async (item) => {
            setCollectionEditor(null);
            if (item.kind === "group") setGroup(item.id);
            else setSetId(item.id);
            await refresh();
          }}
        />
      )}
      {view === "output" ? (
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row">
          <DiagramWorkspacePane
            id={explorerId}
            aria-label="設計の探索"
            side="left"
            width={explorerSize.width}
            resizeLabel="設計の探索の幅"
            onWidthChange={explorerSize.setWidth}
            className={cn(
              "space-y-2 rounded-md border bg-muted/20 p-2 lg:max-w-[45%] lg:min-w-40",
              !left && "lg:hidden",
              !compactExplorerOpen && "max-lg:hidden",
            )}
          >
            {viewNavigation}
          </DiagramWorkspacePane>
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                className={selectClass}
                aria-label="対象セット・モデル"
                value={setId}
                onChange={(event) => setSetId(event.target.value)}
              >
                <option value="">
                  {kind === "api" ? "未所属のAPI" : "未所属のテーブル"}
                </option>
                {sets.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              {canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setCollectionEditor(
                      selectedSet ?? (kind === "api" ? "api_set" : "db_model"),
                    )
                  }
                >
                  {selectedSet ? "設定を編集" : "セット・モデルを追加"}
                </Button>
              )}
            </div>
            {kind === "api" && canEdit && !selectedSet && (
              <p className="text-sm text-muted-foreground">
                OpenAPIを取り込むには対象の仕様セットを選択してください。
              </p>
            )}
            {kind === "api" && canEdit && selectedSet && (
              <OpenApiImportPanel
                key={selectedSet.id}
                projectId={projectId}
                collection={selectedSet}
                onImported={() => void refresh()}
              />
            )}
            {
              <DesignFormats
                key={setId}
                projectId={projectId}
                kind={kind}
                collectionId={setId || undefined}
                collections={sets}
              />
            }
          </div>
        </div>
      ) : (
        <>
          {collections.error && <FormApiError error={collections.error} />}
          {graph.error ? (
            <div className="space-y-2">
              <DataLoadError
                resourceName="設計"
                isRetrying={graph.isFetching}
                onRetry={() => void graph.refetch()}
              />
              {Boolean(
                group || setId || namespace || q || state || page > 1,
              ) && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelected(new Set());
                    setBrowser(
                      {
                        group: "",
                        set: "",
                        namespace: "",
                        q: "",
                        state: "",
                        page: "",
                        table: "",
                      },
                      true,
                    );
                  }}
                >
                  条件を解除して一覧へ戻る
                </Button>
              )}
            </div>
          ) : (
            <div
              className={cn(
                "flex min-w-0 flex-col overflow-clip rounded-md border lg:flex-row",
                view === "list" && "lg:flex-wrap",
              )}
            >
              {view === "list" && (
                <div className="flex flex-wrap items-center gap-2 border-b p-2 lg:basis-full">
                  <div className="w-64 max-w-full">{searchInput}</div>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button size="sm" variant="outline">
                        フィルタ
                        {[group, setId, namespace, state].filter(Boolean).length
                          ? ` (${[group, setId, namespace, state].filter(Boolean).length})`
                          : ""}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="start"
                      className="space-y-2"
                      aria-label={
                        kind === "api"
                          ? "API一覧を絞り込む"
                          : "テーブル一覧を絞り込む"
                      }
                    >
                      <label className="grid gap-1 text-xs">
                        機能グループ
                        <select
                          className={selectClass}
                          value={group}
                          onChange={(event) => setGroup(event.target.value)}
                        >
                          <option value="">すべて</option>
                          {orderedGroups(groups).map(({ item, depth }) => (
                            <option key={item.id} value={item.id}>
                              {"　".repeat(depth)}
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-1 text-xs">
                        {kind === "api" ? "API仕様セット" : "DBモデル"}
                        <select
                          className={selectClass}
                          value={setId}
                          onChange={(event) => setSetId(event.target.value)}
                        >
                          <option value="">すべて</option>
                          {sets.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      {kind === "database" && (
                        <label className="grid gap-1 text-xs">
                          スキーマ
                          <Input
                            value={namespace}
                            maxLength={63}
                            placeholder="すべて"
                            onChange={(event) =>
                              setNamespace(event.target.value)
                            }
                          />
                        </label>
                      )}
                      {filterState}
                    </PopoverContent>
                  </Popover>
                  {kind === "api" ? (
                    <GridColumnSettings {...apiListLayout} />
                  ) : (
                    <GridColumnSettings {...dbListLayout} />
                  )}
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setCollectionEditor("group")}
                    >
                      グループを追加
                    </Button>
                  )}
                  {canEdit && group && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setCollectionEditor(
                          groups.find((item) => item.id === group) ?? null,
                        )
                      }
                    >
                      グループを編集
                    </Button>
                  )}
                </div>
              )}
              {hasExplorer && (
                <DiagramWorkspacePane
                  id={explorerId}
                  side="left"
                  width={explorerSize.width}
                  resizeLabel="設計の探索の幅"
                  onWidthChange={explorerSize.setWidth}
                  aria-label="設計の探索"
                  className={cn(
                    "min-w-0 space-y-3 border-b bg-muted/20 p-3 max-lg:max-h-[48dvh] max-lg:overflow-y-auto lg:max-w-[45%] lg:min-w-42 lg:shrink-0 lg:overflow-auto lg:border-r lg:border-b-0",
                    !compactExplorerOpen && "max-lg:hidden",
                    !left && view !== "dictionary" && "lg:hidden",
                  )}
                >
                  {viewNavigation}
                  {view === "list" ? (
                    <Input
                      aria-label="表示中の探索ツリーを検索"
                      placeholder="表示中のツリーを検索"
                      maxLength={200}
                      value={explorerQuery}
                      onChange={(event) => setExplorerQuery(event.target.value)}
                    />
                  ) : (
                    searchInput
                  )}
                  {
                    <label className="flex flex-col gap-1 text-xs font-medium">
                      機能グループ
                      <select
                        aria-label="機能グループ"
                        className={selectClass}
                        value={group}
                        onChange={(event) => {
                          setPage(1);
                          setGroup(event.target.value);
                        }}
                      >
                        <option value="">すべての機能</option>
                        {orderedGroups(groups).map(({ item, depth }) => (
                          <option
                            key={item.id}
                            value={item.id}
                          >{`${"　".repeat(depth)}${item.name}`}</option>
                        ))}
                      </select>
                    </label>
                  }
                  {kind === "database" && (
                    <label className="flex flex-col gap-1 text-xs font-medium">
                      スキーマで絞り込む
                      <Input
                        value={namespace}
                        maxLength={63}
                        placeholder="すべてのスキーマ"
                        onChange={(event) => {
                          setNamespace(event.target.value);
                          setPage(1);
                          setSelected(new Set());
                        }}
                      />
                    </label>
                  )}
                  {canEdit && (
                    <div className="flex flex-wrap gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setCollectionEditor("group")}
                      >
                        ＋ グループ
                      </Button>
                      {group && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setCollectionEditor(
                              groups.find((item) => item.id === group) ?? null,
                            )
                          }
                        >
                          編集
                        </Button>
                      )}
                    </div>
                  )}
                  {
                    <label className="flex flex-col gap-1 text-xs font-medium">
                      {kind === "api" ? "API仕様セット" : "DBモデル"}
                      <select
                        className={selectClass}
                        value={setId}
                        onChange={(event) => {
                          setSetId(event.target.value);
                          setPage(1);
                          setSelected(new Set());
                        }}
                      >
                        <option value="">すべて</option>
                        {sets.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  }
                  {kind === "api" && (
                    <label className="flex flex-col gap-1 text-xs font-medium">
                      分類
                      <select
                        className={selectClass}
                        value={apiSort}
                        onChange={(event) =>
                          setBrowser(
                            {
                              apiClassification:
                                event.target.value === "path"
                                  ? ""
                                  : event.target.value,
                            },
                            true,
                          )
                        }
                      >
                        <option value="path">パス</option>
                        <option value="tag">タグ</option>
                        <option value="group">機能グループ</option>
                      </select>
                    </label>
                  )}
                  <DesignNodeList
                    nodes={explorerNodes}
                    selected={
                      new Set(
                        (
                          kind === "api"
                            ? apiId
                            : view === "dictionary"
                              ? dictionaryNode?.id
                              : undefined
                        )
                          ? [(kind === "api" ? apiId : dictionaryNode?.id)!]
                          : selected,
                      )
                    }
                    onSelect={selectFromExplorer}
                    sort={apiSort}
                    groups={groups}
                    kind={kind}
                  />
                </DiagramWorkspacePane>
              )}
              <div
                className={cn(
                  "min-w-0 flex-1",
                  view === "list" && "lg:basis-1/2",
                )}
              >
                {view === "dictionary" && (
                  <div
                    className="flex flex-wrap items-center gap-2 border-b p-2"
                    aria-label="データ辞書の表示範囲"
                  >
                    <Button
                      size="sm"
                      variant={dictionaryAll ? "ghost" : "secondary"}
                      aria-pressed={!dictionaryAll}
                      onClick={() => {
                        if (dictionaryAll)
                          setBrowser({ dictionary: "", page: "" }, true);
                      }}
                    >
                      選択テーブル
                    </Button>
                    <Button
                      size="sm"
                      variant={dictionaryAll ? "secondary" : "ghost"}
                      aria-pressed={dictionaryAll}
                      onClick={() => {
                        if (!dictionaryAll)
                          setBrowser({ dictionary: "all", page: "" }, true);
                      }}
                    >
                      テーブル横断
                    </Button>
                    {dictionaryAll && graph.data && (
                      <span
                        className="text-xs text-muted-foreground"
                        role="status"
                      >
                        対象テーブル {graph.data.total}件 · {pageSize}
                        テーブルずつ表示
                      </span>
                    )}
                  </div>
                )}

                {graph.isPending ? (
                  <p className="p-4" role="status">
                    設計を読み込み中…
                  </p>
                ) : view === "diagram" && kind !== "api" ? (
                  <>
                    {kind === "database" && (
                      <div className="flex flex-wrap items-center gap-2 border-b p-2 text-xs">
                        <label className="flex items-center gap-1">
                          関係
                          <select
                            aria-label="関係"
                            className={selectClass}
                            value={logical ? "logical" : "foreign"}
                            disabled={connectionSaving}
                            onChange={(event) => {
                              setBrowser({
                                links:
                                  event.target.value === "logical"
                                    ? "logical"
                                    : "",
                              });
                              setEdge(undefined);
                              setNewConnection(undefined);
                            }}
                          >
                            <option value="foreign">物理外部キー</option>
                            <option value="logical">論理関連</option>
                          </select>
                        </label>
                        <label className="flex items-center gap-1">
                          範囲
                          <select
                            aria-label="関係の表示範囲"
                            className={selectClass}
                            value={neighborhood ? "nearby" : "all"}
                            onChange={(event) => {
                              setBrowser({
                                scope:
                                  event.target.value === "nearby"
                                    ? "nearby"
                                    : "",
                              });
                              setEdge(undefined);
                            }}
                          >
                            <option value="all">全体</option>
                            <option value="nearby">選択テーブル周辺</option>
                          </select>
                        </label>
                        {neighborhood && (
                          <>
                            <select
                              className={selectClass}
                              aria-label="参照方向"
                              value={direction}
                              onChange={(event) => {
                                setBrowser({
                                  direction:
                                    event.target.value === "both"
                                      ? ""
                                      : event.target.value,
                                });
                                setEdge(undefined);
                              }}
                            >
                              <option value="both">参照元と参照先</option>
                              <option value="incoming">参照元のみ</option>
                              <option value="outgoing">参照先のみ</option>
                            </select>
                            <select
                              className={selectClass}
                              aria-label="周辺の範囲"
                              value={hops}
                              onChange={(event) => {
                                setBrowser({
                                  hops: event.target.value === "2" ? "2" : "",
                                });
                                setEdge(undefined);
                              }}
                            >
                              <option value="1">1段の関係</option>
                              <option value="2">2段の関係</option>
                            </select>
                            {!rootId && (
                              <span>
                                図または一覧でテーブルを選択してください。
                              </span>
                            )}
                          </>
                        )}
                        <span role="status" className="text-muted-foreground">
                          {visibleEdges.length}/{edgeList.length}件を表示
                        </span>
                      </div>
                    )}
                    <DesignCanvas
                      key={`${group}:${setId}:${namespace}:${page}`}
                      projectId={projectId}
                      nodes={
                        useNearby
                          ? diagram.filter((node) => relatedIds.has(node.id))
                          : diagram
                      }
                      edges={visibleEdges}
                      databaseNeighborhood={useNearby}
                      databaseWorkspace
                      onCaptureWorkspaceViewport={registerErViewport}
                      getDatabaseDetailHref={detailHref}
                      viewScope={`er:${group}:${setId}:${namespace}:${page}`}
                      selected={selected}
                      onSelect={select}
                      onEdge={openEdge}
                      onClearSelection={
                        newConnection
                          ? undefined
                          : () => {
                              if (connectionSaving) return;
                              setSelected(new Set());
                              setEdge(undefined);
                              setBrowser({ table: "", scope: "" });
                            }
                      }
                      onConnect={
                        canEdit
                          ? (sourceId, targetId) => {
                              select(sourceId);
                              connectionRequest.current += 1;
                              setNewConnection({
                                targetId,
                                request: connectionRequest.current,
                              });
                            }
                          : undefined
                      }
                      onPlace={(positions) => place.mutateAsync(positions)}
                      saveNotice={diagramSaveNotice}
                      onAdd={(position) => setCreation(position ?? {})}
                      referenceIds={referenceIds}
                      logical={logical}
                      busy={
                        place.isPending ||
                        connectionSaving ||
                        routeSave.isPending
                      }
                      canEdit={canEdit}
                      selectedEdge={edge}
                    />
                    {graph.data?.has_more_references && (
                      <p
                        role="status"
                        className="p-2 text-sm text-muted-foreground"
                      >
                        参照先が200件を超えています。グループや検索条件を変更すると接続を絞り込めます。
                      </p>
                    )}
                  </>
                ) : kind === "api" && apiId ? (
                  <div className="min-w-0 p-2">
                    <SpecificationPage
                      projectId={projectId}
                      id={apiId}
                      inline
                      onGuard={setGuard}
                    />
                  </div>
                ) : view === "dictionary" ? (
                  <>
                    <div className="flex min-w-0 flex-wrap items-center gap-2 border-b p-2">
                      <Input
                        className="h-8 min-w-32 max-w-xs"
                        aria-label="表示中のカラムを検索"
                        placeholder="カラム名・型・説明"
                        value={dictionaryQuery}
                        onChange={(event) =>
                          setBrowser({ columnQuery: event.target.value }, true)
                        }
                      />
                      <GridColumnSettings {...dictionaryLayout} />
                    </div>
                    {dictionaryAll ? (
                      <div className="divide-y">
                        {matches.map((node) => (
                          <DatabaseDictionary
                            visibleColumns={dictionaryLayout.visible}
                            columnWidths={dictionaryLayout.widths}
                            query={dictionarySearch}
                            key={node.id}
                            projectId={projectId}
                            node={node}
                            href={(column) => dictionaryHref(node, column)}
                          />
                        ))}
                        {!matches.length && (
                          <p className="p-3 text-sm text-muted-foreground">
                            対象となるテーブルがありません。
                          </p>
                        )}
                      </div>
                    ) : dictionaryNode ? (
                      <DatabaseDictionary
                        visibleColumns={dictionaryLayout.visible}
                        columnWidths={dictionaryLayout.widths}
                        query={dictionarySearch}
                        projectId={projectId}
                        node={dictionaryNode}
                        tableTotal={graph.data?.total ?? 0}
                        href={(column) =>
                          dictionaryHref(dictionaryNode, column)
                        }
                      />
                    ) : (
                      <p className="p-3 text-sm text-muted-foreground">
                        対象となるテーブルがありません。
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <GridPastePreview
                      description="選択したAPI名・論理名を更新します。"
                      rows={paste.rows}
                      pending={paste.pending}
                      onClose={paste.close}
                      restoreFocus={listGrid.restorePasteFocus}
                      onApply={() => void paste.apply()}
                    />
                    {paste.status && (
                      <p role="status" className="text-sm wrap-anywhere">
                        {paste.status}
                      </p>
                    )}
                    {paste.unknown !== undefined && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          const result = await graph.refetch();
                          if (
                            !result.isError &&
                            window.confirm("対象の名称を一覧で照合しましたか？")
                          )
                            paste.finishReconciliation();
                        }}
                      >
                        一覧を再取得して照合
                      </Button>
                    )}
                    {kind === "api" && view !== "list" && (
                      <div className="flex justify-end">
                        <GridColumnSettings {...apiListLayout} />
                      </div>
                    )}
                    <GridBulkBar count={rowsSelected.selected.length}>
                      <TableCopyButton
                        count={rowsSelected.selected.length}
                        label="選択した行をコピー"
                        getRows={() => listCopyRows(rowsSelected.selected)}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={rowsSelected.clear}
                      >
                        選択解除
                      </Button>
                    </GridBulkBar>
                    <DesignResults
                      viewport={listGrid.viewport}
                      stretchColumn={2}
                      pinSelectionAndId
                      copy={{
                        count: sorted.length,
                        getRows: () => listCopyRows(listIds),
                      }}
                      label={
                        kind === "api" ? "API一覧の表" : "テーブル一覧の表"
                      }
                      widths={
                        kind === "api"
                          ? [
                              40,
                              ...apiListLayout.visible.map(
                                (key) => apiListLayout.widths[key],
                              ),
                            ]
                          : [
                              40,
                              ...visibleDbColumns.map(
                                (key) => dbListLayout.widths[key],
                              ),
                            ]
                      }
                      headers={[
                        <Checkbox
                          key="selected"
                          aria-label="表示行をまとめて選択"
                          disabled={!listIds.length}
                          checked={
                            rowsSelected.hasAll
                              ? true
                              : rowsSelected.selected.length
                                ? "indeterminate"
                                : false
                          }
                          onCheckedChange={(value) =>
                            rowsSelected.selectAll(value === true)
                          }
                        />,
                        ...(kind === "api"
                          ? apiListLayout.visible.map(
                              (key) => apiListColumnDefinitions[key].label,
                            )
                          : visibleDbColumns.map((key) =>
                              key === "title" ? (
                                <Button
                                  key={key}
                                  size="sm"
                                  variant="ghost"
                                  aria-label="論理名で並べ替え"
                                  onClick={() =>
                                    setOrder(
                                      order === "ascending"
                                        ? "descending"
                                        : "ascending",
                                    )
                                  }
                                >
                                  論理名 {order === "ascending" ? "↑" : "↓"}
                                </Button>
                              ) : (
                                databaseListColumns[key].label
                              ),
                            )),
                      ]}
                    >
                      {sorted.map((node) => {
                        const collectionName =
                          sets.find((item) => item.id === node.collection_id)
                            ?.name ?? "未所属";
                        if (kind === "api") {
                          const apiCells = {
                            id: (
                              <>
                                <Link
                                  prefetch={false}
                                  className="font-mono text-xs text-primary underline-offset-4 hover:underline"
                                  href={`?${new URLSearchParams({ ...Object.fromEntries(browserParams), api: String(node.id), tab: "content" })}`}
                                  onNavigate={(event) => {
                                    event.preventDefault();
                                    select(node.id);
                                  }}
                                  aria-label={`${specificationCode(node)}の詳細を開く`}
                                >
                                  {specificationCode(node)} ↗
                                </Link>
                              </>
                            ),
                            title: (
                              <>
                                {canEdit ? (
                                  <QuickTitle
                                    projectId={projectId}
                                    node={node}
                                    onSave={reflectSavedTitle}
                                    onTab={(backward) =>
                                      listGrid.moveFocusByTab(
                                        { id: node.id, column: "title" },
                                        backward,
                                      )
                                    }
                                  />
                                ) : (
                                  <ResultText value={node.title} wide />
                                )}
                              </>
                            ),
                            method: <>{node.subtype || "未確定"}</>,
                            path: (
                              <>
                                <ResultText value={node.identifier} wide />
                              </>
                            ),
                            collection: (
                              <>
                                <ResultText value={collectionName} />
                              </>
                            ),
                            status: <>{statusLabels[node.status]}</>,
                          };
                          return (
                            <tr key={node.id}>
                              {listCheckbox(node)}
                              {apiListLayout.visible.map((key) => (
                                <td
                                  key={key}
                                  {...listGrid.cell(node.id, key)}
                                  className={cn(
                                    "min-w-0",
                                    (key === "method" || key === "path") &&
                                      "font-mono text-xs",
                                  )}
                                >
                                  {apiCells[key]}
                                </td>
                              ))}
                            </tr>
                          );
                        }
                        const cells = {
                          id: (
                            <DesignResultLink
                              node={node}
                              href={detailHref(node.id)}
                            />
                          ),
                          title:
                            canEdit && view === "list" ? (
                              <QuickTitle
                                projectId={projectId}
                                node={node}
                                onSave={reflectSavedTitle}
                                onTab={(backward) =>
                                  listGrid.moveFocusByTab(
                                    { id: node.id, column: "title" },
                                    backward,
                                  )
                                }
                              />
                            ) : (
                              <ResultText value={node.title} wide />
                            ),
                          physical: (
                            <code className="text-xs">
                              <ResultText value={node.identifier} />
                            </code>
                          ),
                          schema: (
                            <code className="text-xs">
                              <ResultText value={node.subtype} />
                            </code>
                          ),
                          model: <ResultText value={collectionName} />,
                          columns: node.column_count ?? "—",
                          foreignKeys: node.foreign_key_count ?? "—",
                          logical: node.logical_relation_count ?? "—",
                          status: (
                            <span
                              className="block truncate"
                              title={statusLabels[node.status]}
                            >
                              {statusLabels[node.status]}
                            </span>
                          ),
                          updated: (
                            <time
                              className="block truncate text-xs text-muted-foreground"
                              dateTime={node.updated_at}
                              title={formatDateTime(node.updated_at)}
                            >
                              {formatDateTime(node.updated_at)}
                            </time>
                          ),
                        };
                        return (
                          <tr key={node.id}>
                            {listCheckbox(node)}
                            {visibleDbColumns.map((key) => (
                              <td key={key} {...listGrid.cell(node.id, key)}>
                                {cells[key]}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </DesignResults>
                    {!sorted.length && (
                      <p className="p-3 text-sm text-muted-foreground">
                        表示する設計はありません。
                      </p>
                    )}
                  </>
                )}
              </div>
              {view === "diagram" && right && kind === "database" && (
                <DiagramWorkspacePane
                  side="right"
                  width={inspectorSize.width}
                  resizeLabel="インスペクターの幅"
                  onWidthChange={inspectorSize.setWidth}
                  aria-label="インスペクター"
                  className="min-w-0 space-y-3 border-t p-3 lg:max-w-[45%] lg:min-w-56 lg:shrink-0 lg:overflow-auto lg:border-t-0 lg:border-l"
                >
                  <header className="flex min-w-0 items-center gap-1 border-b pb-2">
                    {(edge || newConnection) && (
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label="設計プロパティに戻る"
                        onClick={inspectorBack}
                        disabled={connectionSaving}
                      >
                        <ArrowLeftIcon />
                      </Button>
                    )}
                    <h2
                      ref={inspectorTitle}
                      tabIndex={-1}
                      className="flex-1 text-sm font-semibold"
                    >
                      {edge || newConnection
                        ? "接続プロパティ"
                        : "設計プロパティ"}
                    </h2>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label="インスペクターを閉じる"
                      onClick={closeInspector}
                      disabled={connectionSaving}
                    >
                      <XIcon />
                    </Button>
                  </header>
                  <details className="space-y-1" open>
                    <summary className="cursor-pointer text-sm font-medium">
                      関連一覧 {inspectorEdges.length}件
                    </summary>
                    <Input
                      aria-label="関連を検索"
                      placeholder="関連名・テーブル名"
                      value={relationSearch}
                      onChange={(event) =>
                        setRelationSearch(event.target.value)
                      }
                    />
                    <ul className="max-h-48 divide-y overflow-auto">
                      {inspectorEdges.map((item) => (
                        <li key={edgeKey(item)}>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-auto w-full justify-start px-1 py-1 text-left whitespace-normal"
                            aria-pressed={
                              edge && edgeKey(item) === edgeKey(edge)
                            }
                            onClick={() => openEdge(item)}
                          >
                            <span className="min-w-0 wrap-anywhere">
                              {item.name ||
                                (item.kind === "foreign_key"
                                  ? "外部キー"
                                  : "論理関連")}
                              <span className="block font-mono text-xs text-muted-foreground">
                                {names.get(item.source_id)} →{" "}
                                {names.get(item.target_id)}
                              </span>
                            </span>
                          </Button>
                        </li>
                      ))}
                    </ul>
                    {!inspectorEdges.length && (
                      <p className="text-xs text-muted-foreground">
                        該当する関連はありません。
                      </p>
                    )}
                  </details>
                  {active ? (
                    <NodeInspector
                      detailHref={detailHref(active.id)}
                      key={`${active.id}:${edge?.id ?? ""}:${active.version}:${newConnection?.request ?? ""}:${logical}`}
                      projectId={projectId}
                      node={active}
                      groups={groups}
                      nodes={nodes}
                      logical={logical}
                      canEdit={canEdit}
                      onSave={async () => {
                        await refresh();
                        setNewConnection((current) =>
                          current?.request === newConnection?.request
                            ? undefined
                            : current,
                        );
                      }}
                      onConnectionSaving={setConnectionSaving}
                      edge={edge}
                      newConnection={newConnection}
                      onPlacement={
                        referenceIds.has(active.id) || verifyDiagramSave
                          ? undefined
                          : () =>
                              place.mutate([
                                {
                                  specification_id: active.id,
                                  x: active.placement?.x ?? 38,
                                  y: active.placement?.y ?? 40,
                                  version: active.placement?.version ?? 0,
                                  hidden: !active.placement?.hidden,
                                },
                              ])
                      }
                      onReference={
                        referenceIds.has(active.id)
                          ? () => {
                              setPage(1);
                              setQ(active.title);
                              setGroup(active.group_ids?.[0] ?? "");
                              if (kind === "database") {
                                setSetId(active.collection_id ?? "");
                                setNamespace(active.subtype ?? "");
                              }
                            }
                          : undefined
                      }
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      図または一覧で設計を選択
                    </p>
                  )}
                </DiagramWorkspacePane>
              )}
            </div>
          )}
          {!!graph.data && graph.data.total > pageSize && (
            <DataPagination
              page={page}
              total={graph.data.total}
              pageSize={pageSize}
              currentCount={matches.length}
              onPageChange={(value) => {
                setSelected(new Set());
                setEdge(undefined);
                setPage(value);
              }}
            />
          )}
        </>
      )}
    </div>
  );
  const workspace = (
    <div className="flex min-w-0 gap-3">
      <div className="min-w-0 flex-1">{content}</div>
      {creation && canCreate && (
        <ScreenWorkPane
          title={createLabel}
          busy={create.isPending}
          close={closeCreate}
        >
          <form className="grid gap-3 p-4" onSubmit={saveName}>
            <p className="text-sm text-muted-foreground">
              名称で下書きを登録します。
            </p>
            <Input
              aria-label="新しい設計の名前"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={200}
              autoFocus
              required
              placeholder="名称"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={create.isPending}
                onClick={closeCreate}
              >
                取消
              </Button>
              <Button type="submit" disabled={create.isPending || !name.trim()}>
                {createLabel}
              </Button>
            </div>
            {create.isPending && <MutationFeedback state="pending" />}
            <FormApiError error={create.error} />
            {createUnconfirmed && (
              <div className="grid gap-2">
                <MutationFeedback state="unknown" />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const lookup = await graph.refetch();
                    if (
                      !lookup.isError &&
                      window.confirm("一覧で登録結果を照合しましたか？")
                    )
                      create.reset();
                  }}
                >
                  一覧を再取得して照合
                </Button>
              </div>
            )}
          </form>
        </ScreenWorkPane>
      )}
      {batchCreate && canCreate && (
        <DesignBatchCreate
          title={kind === "api" ? "APIを表から登録" : "テーブルを表から登録"}
          scope={batchCreate.label}
          guardRef={batchGuard}
          close={closeBatch}
          refresh={refresh}
          save={async (title) => {
            const row = await createDesignDraft(title, batchCreate);
            if (batchCreate.group) {
              try {
                await updateMemberships(projectId, row.id, {
                  version: row.version,
                  group_ids: [batchCreate.group],
                });
              } catch {
                return `${specificationCode(row)} · グループへの登録を確認してください。`;
              }
            }
            return specificationCode(row);
          }}
        />
      )}
    </div>
  );
  return maximized ? (
    <div
      role="dialog"
      aria-label="設計図の最大表示"
      className="fixed inset-0 z-50 overflow-auto bg-background p-4"
    >
      {workspace}
    </div>
  ) : (
    workspace
  );
}

function orderedGroups(
  groups: CollectionRead[],
  parent: string | null = null,
  depth = 0,
): { item: CollectionRead; depth: number }[] {
  return groups
    .filter((item) => (item.parent_id ?? null) === parent)
    .flatMap((item) => [
      { item, depth },
      ...orderedGroups(groups, item.id, depth + 1),
    ]);
}

function CollectionEditor({
  projectId,
  editing,
  groups,
  onSaved,
  onCancel,
}: {
  projectId: number;
  editing: CollectionRead | CollectionInput["kind"];
  groups: CollectionRead[];
  onSaved: (item: CollectionRead) => Promise<void>;
  onCancel: () => void;
}) {
  const field = useId();
  const form = `${field}-settings`;
  const existing = typeof editing === "string" ? null : editing;
  const kind = typeof editing === "string" ? editing : editing.kind;
  const [name, setName] = useState(existing?.name ?? "");
  const [parent, setParent] = useState(existing?.parent_id ?? "");
  const [settings, setSettings] = useState(
    JSON.stringify(
      existing?.configuration ??
        (kind === "db_model" ? { product: "PostgreSQL", version: "17" } : {}),
      null,
      2,
    ),
  );
  const dbConfiguration = (() => {
    if (kind !== "db_model") return null;
    try {
      return asObject(JSON.parse(settings));
    } catch {
      return null;
    }
  })();
  const setModelSetting = (key: string, value: unknown) =>
    setSettings(JSON.stringify({ ...dbConfiguration, [key]: value }, null, 2));
  const save = useMutation({
    mutationFn: () => {
      const value: unknown = kind === "group" ? {} : JSON.parse(settings);
      if (!value || typeof value !== "object" || Array.isArray(value))
        throw new Error("設定はJSONオブジェクトで指定してください。");
      const data: CollectionInput = {
        name,
        kind,
        parent_id: parent || null,
        version: existing?.version ?? 0,
        configuration: value as CollectionInputConfiguration,
      };
      return existing
        ? updateDesignCollection(projectId, existing.id, data)
        : createDesignCollection(projectId, data);
    },
    onSuccess: onSaved,
  });
  return (
    <div className="space-y-2 rounded-md border p-3">
      <form
        id={form}
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <label className="text-sm font-medium" htmlFor={field}>
          {kind === "group"
            ? "グループ名"
            : kind === "api_set"
              ? "仕様セット名"
              : "DBモデル名"}
        </label>
        <Input
          id={field}
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={200}
          required
        />
        {kind === "group" && (
          <label className="flex items-center gap-2 text-sm">
            親グループ
            <select
              className={selectClass}
              value={parent}
              onChange={(event) => setParent(event.target.value)}
            >
              <option value="">なし</option>
              {orderedGroups(groups)
                .filter(({ item }) => item.id !== existing?.id)
                .map(({ item, depth }) => (
                  <option
                    key={item.id}
                    value={item.id}
                  >{`${"　".repeat(depth)}${item.name}`}</option>
                ))}
            </select>
          </label>
        )}
      </form>
      {kind === "api_set" && (
        <ApiSetSettings
          projectId={projectId}
          collectionId={existing?.id}
          name={name}
          value={settings}
          onChange={setSettings}
        />
      )}
      {kind === "db_model" && (
        <>
          {dbConfiguration && (
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["product", "対象DB製品"],
                  ["version", "対象バージョン"],
                  ["description", "説明"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex flex-col gap-1 text-xs">
                  {label}
                  <Input
                    value={asString(dbConfiguration[key])}
                    maxLength={key === "description" ? 3000 : 100}
                    onChange={(event) =>
                      setModelSetting(key, event.target.value)
                    }
                  />
                </label>
              ))}
              <label className="flex flex-col gap-1 text-xs">
                スキーマ（カンマ区切り）
                <Input
                  key={JSON.stringify(dbConfiguration.schemas)}
                  defaultValue={
                    Array.isArray(dbConfiguration.schemas)
                      ? dbConfiguration.schemas.join(", ")
                      : ""
                  }
                  maxLength={3000}
                  onBlur={(event) =>
                    setModelSetting("schemas", [
                      ...new Set(
                        event.target.value
                          .split(",")
                          .map((name) => name.trim())
                          .filter(Boolean),
                      ),
                    ])
                  }
                />
              </label>
            </div>
          )}
          <details className="text-xs">
            <summary className="cursor-pointer">DBモデルの詳細設定</summary>
            <Textarea
              aria-label="セット・モデルの設定"
              className="mt-1 font-mono"
              rows={5}
              value={settings}
              onChange={(event) => setSettings(event.target.value)}
            />
          </details>
        </>
      )}
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={save.isPending || !name.trim()}
          type="submit"
          form={form}
        >
          保存
        </Button>
        <Button size="sm" variant="ghost" type="button" onClick={onCancel}>
          取消
        </Button>
      </div>
      <FormApiError error={save.error} />
    </div>
  );
}

async function saveDesignTitle(
  projectId: number,
  id: number,
  title: string,
  version: number,
) {
  const row = await readSpecification(projectId, id);
  if (row.version !== version)
    throw new ApiError({
      status: 409,
      message: "設計が更新されています。最新版を確認してください。",
      data: { current: row },
    });
  return updateSpecification(projectId, id, {
    title,
    summary: row.summary,
    content: row.content,
    version,
  });
}

function QuickTitle({
  projectId,
  node,
  onSave,
  onTab,
}: {
  projectId: number;
  node: DesignNode;
  onSave: (row: SpecificationRead) => Promise<void>;
  onTab: (backward: boolean) => void;
}) {
  const [value, setValue] = useState(node.title);
  const [editing, setEditing] = useState(false);
  const [checkedTitle, setCheckedTitle] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);
  const [showSuccess, setShowSuccess] = useState(false);
  useEffect(() => {
    if (!showSuccess) return;
    const timer = window.setTimeout(() => setShowSuccess(false), 1600);
    return () => window.clearTimeout(timer);
  }, [showSuccess]);
  const focusTrigger = () => trigger.current?.focus({ preventScroll: true });
  const close = (focus?: () => void) => {
    setEditing(false);
    setCheckedTitle(undefined);
    if (focus) requestAnimationFrame(focus);
  };
  const save = useMutation({
    mutationFn: async (returnFocus?: () => void) => {
      if (document.visibilityState === "visible") {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      }
      const saved = await saveDesignTitle(
        projectId,
        node.id,
        value.trim(),
        node.version,
      );
      return { returnFocus, saved };
    },
    onSuccess: async ({ returnFocus, saved }) => {
      await onSave(saved);
      setShowSuccess(true);
      close(returnFocus);
    },
    onSettled: () => {
      inFlight.current = false;
    },
  });
  const failure = save.error ? mutationFailure(save.error) : undefined;
  const submit = (returnFocus?: () => void) => {
    if (inFlight.current || failure === "unknown" || failure === "conflict")
      return;
    inFlight.current = true;
    save.mutate(returnFocus);
  };
  const check = useMutation({
    mutationFn: () => readSpecification(projectId, node.id),
    onSuccess: async (latest) => {
      await onSave(latest);
      if (latest.title === value.trim()) {
        setShowSuccess(true);
        close(focusTrigger);
      } else {
        setCheckedTitle(latest.title);
      }
      save.reset();
    },
  });
  if (!editing) {
    return (
      <div className="relative min-w-0">
        <Button
          ref={trigger}
          type="button"
          variant="ghost"
          size="sm"
          className="group h-8 w-full min-w-0 justify-between px-1"
          aria-label={`${node.title}の名前を編集`}
          onClick={() => {
            save.reset();
            setValue(node.title);
            setEditing(true);
          }}
        >
          <ResultText value={node.title} wide />
        </Button>
        {showSuccess && (
          <span className="sr-only">
            <MutationFeedback state="success" />
          </span>
        )}
      </div>
    );
  }
  return (
    <form
      className="relative py-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (save.isPending || check.isPending) return;
        if (value.trim() && value.trim() !== node.title) submit(focusTrigger);
        else if (value.trim()) close(focusTrigger);
      }}
    >
      <Input
        className="h-7"
        autoFocus
        value={value}
        required
        readOnly={save.isPending || check.isPending}
        aria-label={`${node.title}の名前`}
        maxLength={200}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) {
            if (event.key === "Enter" || event.key === "Tab")
              event.preventDefault();
            return;
          }
          if (
            event.key === "Tab" &&
            !save.isPending &&
            !check.isPending &&
            !failure
          ) {
            event.preventDefault();
            if (!value.trim()) {
              event.currentTarget.reportValidity();
              return;
            }
            const backward = event.shiftKey;
            const advance = () => onTab(backward);
            if (value.trim() !== node.title) submit(advance);
            else close(advance);
            return;
          }
          if (
            event.key === "Escape" &&
            !event.nativeEvent.isComposing &&
            !save.isPending &&
            !check.isPending
          ) {
            event.preventDefault();
            close(focusTrigger);
          }
        }}
        onBlur={() => {
          if (
            value.trim() &&
            value.trim() !== node.title &&
            !save.isPending &&
            !check.isPending &&
            !save.error
          )
            submit();
          else if (
            !save.isPending &&
            !check.isPending &&
            !save.error &&
            value === node.title
          ) {
            close();
          }
        }}
      />
      {checkedTitle !== undefined && !save.isPending && !failure && (
        <p role="status" className="text-xs break-words text-muted-foreground">
          最新の名前　{checkedTitle}
        </p>
      )}
      {save.isPending && (
        <span className="pointer-events-none absolute top-full right-0 z-20 rounded bg-background px-1 shadow">
          <MutationFeedback state="pending" />
        </span>
      )}
      {failure && (
        <div className="relative z-10">
          <MutationFeedback state={failure} />
          <FormApiError error={save.error} />
          {(failure === "unknown" || failure === "conflict") && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={check.isPending}
              onClick={() => check.mutate()}
            >
              最新の名前を確認する
            </Button>
          )}
          <FormApiError error={check.error} />
        </div>
      )}
    </form>
  );
}

function NodeInspector({
  detailHref,
  projectId,
  node,
  groups,
  nodes,
  logical,
  canEdit,
  onSave,
  onPlacement,
  onReference,
  onNewTarget,
  edge,
  newConnection,
  onConnectionSaving,
}: {
  detailHref: string;
  projectId: number;
  node: DesignNode;
  groups: CollectionRead[];
  nodes: DesignNode[];
  logical: boolean;
  canEdit: boolean;
  onSave: () => Promise<void>;
  onPlacement?: () => void;
  onReference?: () => void;
  onNewTarget?: () => void;
  edge?: DesignEdge;
  newConnection?: { targetId?: number };
  onConnectionSaving: (saving: boolean) => void;
}) {
  const [groupChoice, setGroupChoice] = useState(node.group_ids ?? []);
  const [target, setTarget] = useState(
    (edge?.target_id ?? newConnection?.targetId)?.toString() ?? "",
  );
  const [condition, setCondition] = useState(edge?.condition ?? "");
  const [name, setName] = useState(edge?.name ?? "");
  const nameInput = useRef<HTMLInputElement>(null);
  const targetInput = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    if (newConnection)
      (newConnection.targetId === undefined
        ? targetInput.current
        : nameInput.current
      )?.focus();
  }, [newConnection]);
  const [mode, setMode] = useState<
    "page" | "modal" | "drawer" | "new_tab" | "other" | undefined
  >();
  const [parameters, setParameters] = useState<string>();
  const [trigger, setTrigger] = useState<string>();
  const [eventId, setEventId] = useState<string>();
  const [connectionOpen, setConnectionOpen] = useState(
    Boolean(edge || newConnection),
  );
  const [targetSearch, setTargetSearch] = useState("");
  const [physical, setPhysical] = useState<DatabaseConstraint>();
  const [cardinality, setCardinality] =
    useState<DatabaseRelationship["cardinality"]>();
  const [optional, setOptional] = useState<boolean>();
  const [logicalDescription, setLogicalDescription] = useState<string>();
  const search = useDeferredValue(targetSearch.trim());
  const screen = useQuery({
    queryKey: specificationKeys.detail(projectId, node.id),
    queryFn: () => readSpecification(projectId, node.id),
    enabled:
      node.kind === "database"
        ? Boolean(canEdit || edge)
        : canEdit && node.kind === "screen" && connectionOpen,
  });
  const screenContent =
    screen.data?.content.type === "screen" ? screen.data.content : undefined;
  const transition = screenContent?.transitions?.find(
    (item) => item.id === edge?.id,
  );
  const db =
    screen.data?.content.type === "database" ? screen.data.content : undefined;
  const dbLogical =
    node.kind === "database" && (edge ? edge.kind === "logical" : logical);
  const existingForeignKey = db?.constraints?.find(
    (item) => item.id === edge?.id,
  );
  const existingRelation = db?.relationships?.find(
    (item) => item.id === edge?.id,
  );
  const linked = useQuery({
    queryKey: [...specificationKeys.detail(projectId, node.id), "links"],
    queryFn: () => listLinks(projectId, node.id),
    enabled: node.kind === "screen",
  });
  const dependencies =
    linked.data?.filter(
      (item) =>
        item.target_type === "requirement" ||
        item.target_type === "specification",
    ) ?? [];
  const foreignKey: DatabaseConstraint = {
    ...existingForeignKey,
    ...physical,
    kind: "foreign_key",
    target_id: Number(target) || null,
    target_column_ids:
      physical?.target_column_ids ??
      (existingForeignKey?.target_id === Number(target)
        ? existingForeignKey?.target_column_ids
        : []),
  };
  const relay = useQuery({
    queryKey: [
      ...designKey(projectId),
      "connection-targets",
      node.kind,
      search,
    ],
    queryFn: () =>
      readDesignDiagram(projectId, {
        kind: node.kind,
        q: search,
        page_size: 20,
      }),
    enabled: canEdit && connectionOpen && Boolean(search),
    retry: false,
  });
  const targets = new Map(
    [...nodes, ...(relay.data?.nodes ?? [])]
      .filter(
        (item) =>
          item.kind === node.kind &&
          (node.kind !== "database" ||
            dbLogical ||
            (item.collection_id ?? null) === (node.collection_id ?? null)),
      )
      .map((item) => [item.id, item]),
  );
  const memberships = useMutation({
    mutationFn: () =>
      updateMemberships(projectId, node.id, {
        version: node.version,
        group_ids: groupChoice,
      }),
    onSuccess: onSave,
  });
  const save = useMutation({
    onMutate: () => onConnectionSaving(true),
    mutationFn: async (remove: boolean) => {
      const row = await readSpecification(projectId, node.id);
      if (!target) throw new Error("接続先を選択してください。");
      const content = row.content;
      if (content.type === "screen") {
        const existing = (content.transitions ?? []).find(
          (item) => item.id === edge?.id,
        );
        const transitionId = existing?.id ?? crypto.randomUUID();
        const relatedEvent =
          eventId === undefined
            ? existing?.event_id
            : eventId === "new"
              ? crypto.randomUUID()
              : eventId || null;
        const invalidated = (content.actions ?? []).filter(
          (event) =>
            (remove || (relatedEvent && event.id !== relatedEvent)) &&
            event.steps?.some((step) => step.transition_id === transitionId),
        );
        if (
          invalidated.length &&
          !window.confirm(
            `遷移を参照するイベント ${invalidated.length}件から参照を解除します。処理ステップは残ります。続けますか？`,
          )
        )
          return row;
        const actions = (content.actions ?? []).map((event) =>
          invalidated.includes(event)
            ? {
                ...event,
                steps: event.steps?.map((step) =>
                  step.transition_id === transitionId
                    ? { ...step, transition_id: null }
                    : step,
                ),
              }
            : event,
        );
        if (!remove && eventId === "new" && relatedEvent) {
          actions.push({
            id: relatedEvent,
            name: name || "画面遷移",
            trigger: trigger || "クリック",
            steps: [
              {
                id: crypto.randomUUID(),
                name: name || "画面遷移",
                kind: "transition",
                transition_id: transitionId,
              },
            ],
          });
        }
        const transitions = (content.transitions ?? []).filter(
          (item) => item.id !== edge?.id,
        );
        if (!remove)
          transitions.push({
            ...existing,
            id: transitionId,
            name,
            condition,
            target_id: Number(target),
            mode: mode ?? existing?.mode ?? "page",
            parameters: parameters ?? existing?.parameters ?? "",
            trigger: trigger ?? existing?.trigger ?? "",
            event_id: relatedEvent,
          });
        return updateSpecification(projectId, node.id, {
          title: row.title,
          summary: row.summary,
          version: node.version,
          content: { ...content, transitions, actions },
        });
      }
      if (content.type === "database") {
        if (dbLogical) {
          const existing = (content.relationships ?? []).find(
            (item) => item.id === edge?.id,
          );
          const relationships = (content.relationships ?? []).filter(
            (item) => item.id !== edge?.id,
          );
          if (!remove)
            relationships.push({
              ...existing,
              id: existing?.id ?? crypto.randomUUID(),
              name,
              target_id: Number(target),
              optional: optional ?? existing?.optional ?? false,
              description: logicalDescription ?? existing?.description ?? "",
              cardinality:
                cardinality === undefined
                  ? (existing?.cardinality ?? null)
                  : cardinality,
              constraint_id:
                existing?.target_id === Number(target)
                  ? existing?.constraint_id
                  : null,
            });
          return updateSpecification(projectId, node.id, {
            title: row.title,
            summary: row.summary,
            version: node.version,
            content: { ...content, relationships },
          });
        }
        const existing = (content.constraints ?? []).find(
          (item) => item.id === edge?.id,
        );
        const constraints = (content.constraints ?? []).filter(
          (item) => item.id !== edge?.id,
        );
        if (!remove)
          constraints.push({
            ...existing,
            ...foreignKey,
            id: existing?.id ?? crypto.randomUUID(),
            kind: "foreign_key",
            name,
            target_id: Number(target),
          });
        return updateSpecification(projectId, node.id, {
          title: row.title,
          summary: row.summary,
          version: node.version,
          content: {
            ...content,
            constraints,
            relationships:
              existing && (remove || existing.target_id !== Number(target))
                ? content.relationships?.map((relationship) =>
                    relationship.constraint_id === existing.id
                      ? { ...relationship, constraint_id: null }
                      : relationship,
                  )
                : content.relationships,
          },
        });
      }
      throw new Error("接続を作成できる設計を選択してください。");
    },
    onSuccess: onSave,
    onSettled: () => onConnectionSaving(false),
  });
  return (
    <div className="space-y-3">
      <div>
        <p className="font-mono text-xs text-muted-foreground">
          {specificationCode(node)} · {statusLabels[node.status]}
        </p>
        <p className="font-semibold">{node.title}</p>
        <p className="font-mono text-xs text-muted-foreground">
          {node.identifier || "識別子未設定"}
        </p>
        {node.kind === "screen" && node.subtype && (
          <p className="text-xs">
            {screenKinds[node.subtype as keyof typeof screenKinds]}
          </p>
        )}
      </div>
      {edge && node.kind === "database" && (
        <section
          className="space-y-1 rounded-md border p-2 text-xs"
          aria-label="選択した関係"
        >
          <p className="font-semibold wrap-anywhere">
            {edge.kind === "foreign_key" ? "物理外部キー" : "論理関連"} ·{" "}
            {edge.name}
          </p>
          <p className="wrap-anywhere">
            参照元 {node.subtype}.{node.identifier || node.title}
          </p>
          {(() => {
            const targetNode = nodes.find((item) => item.id === edge.target_id);
            return (
              <p className="wrap-anywhere">
                参照先{" "}
                {targetNode
                  ? `${targetNode.subtype}.${targetNode.identifier || targetNode.title}`
                  : specificationCode({ kind: "database", id: edge.target_id })}
              </p>
            );
          })()}
          {existingForeignKey && db && !canEdit && (
            <ConstraintDetails
              projectId={projectId}
              id={node.id}
              value={existingForeignKey}
              columns={db.columns ?? []}
              readOnly
              hideTarget
              onChange={() => undefined}
            />
          )}
          {existingRelation?.description && (
            <p className="whitespace-pre-wrap">
              {existingRelation.description}
            </p>
          )}
        </section>
      )}
      <div className="flex flex-wrap gap-1">
        <Button asChild size="sm" variant="outline">
          <Link href={detailHref}>個別設計を開く</Link>
        </Button>
        {canEdit && node.kind !== "api" && (
          <Button asChild size="sm" variant="ghost">
            <Link
              href={{
                pathname: specificationHref(projectId, node.id),
                query: {
                  tab: "review",
                  review: edge
                    ? node.kind === "screen"
                      ? `content/transitions/${edge.id}`
                      : `content/${edge.kind === "logical" ? "relationships" : "constraints"}/${edge.id}/name`
                    : "title",
                },
              }}
            >
              {edge
                ? node.kind === "screen"
                  ? "遷移線に指摘"
                  : "関連線に指摘"
                : node.kind === "screen"
                  ? "画面に指摘"
                  : "テーブルに指摘"}
            </Link>
          </Button>
        )}
      </div>
      {canEdit && db && Boolean(db.columns?.length) && (
        <details className="space-y-1 rounded-md border p-2 text-xs">
          <summary className="cursor-pointer">カラムに指摘</summary>
          <ul className="max-h-48 space-y-1 overflow-auto">
            {db.columns?.map(
              (column) =>
                column.id && (
                  <li key={column.id}>
                    <Link
                      className="block rounded p-1 text-primary hover:bg-muted"
                      href={{
                        pathname: specificationHref(projectId, node.id),
                        query: {
                          tab: "review",
                          review: `content/columns/${column.id}/name`,
                        },
                      }}
                    >
                      {column.name ||
                        column.physical_name ||
                        "名称未設定のカラム"}
                    </Link>
                  </li>
                ),
            )}
          </ul>
        </details>
      )}
      {node.summary && <p className="line-clamp-3 text-sm">{node.summary}</p>}
      {node.kind === "screen" && dependencies.length > 0 && (
        <section className="space-y-1 text-xs">
          <h3 className="font-medium">関連要件・設計</h3>
          <ul className="max-h-40 space-y-1 overflow-auto">
            {dependencies.map((item) => (
              <li key={item.id}>
                <Link
                  className="text-primary hover:underline"
                  href={relatedHref(projectId, item)}
                >
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {onReference && (
        <Button variant="ghost" size="sm" onClick={onReference}>
          {node.group_ids?.length ? "所属グループへ移動" : "接続先の設計を表示"}
        </Button>
      )}
      {canEdit && groups.length > 0 && !edge && (
        <details className="rounded-md border p-2 text-sm">
          <summary className="cursor-pointer">機能グループ</summary>
          <fieldset className="space-y-1 pt-2">
            {orderedGroups(groups).map(({ item, depth }) => (
              <label
                key={item.id}
                className="flex items-center gap-2"
                style={{ paddingInlineStart: depth * 10 }}
              >
                <input
                  type="checkbox"
                  checked={groupChoice.includes(item.id)}
                  className="accent-primary"
                  onChange={(event) =>
                    setGroupChoice((value) =>
                      event.target.checked
                        ? [...value, item.id]
                        : value.filter((groupId) => groupId !== item.id),
                    )
                  }
                />
                {item.name}
              </label>
            ))}
            <Button
              variant="outline"
              size="sm"
              disabled={memberships.isPending}
              onClick={() => memberships.mutate()}
            >
              所属を保存
            </Button>
          </fieldset>
          <FormApiError error={memberships.error} />
        </details>
      )}
      {canEdit && node.kind !== "api" && (
        <details
          open={edge || newConnection ? true : undefined}
          onToggle={(event) => setConnectionOpen(event.currentTarget.open)}
          className="space-y-2 rounded-md border p-2 text-sm"
        >
          <summary className="cursor-pointer">
            {edge
              ? "接続を編集"
              : node.kind === "screen"
                ? "遷移先を接続"
                : dbLogical
                  ? "論理リレーションを追加"
                  : "外部キーを追加"}
          </summary>
          <Input
            ref={nameInput}
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label="接続名"
            placeholder="接続名"
            maxLength={200}
          />
          <Input
            aria-label="接続先を名前で検索"
            placeholder="接続先を名前で検索"
            value={targetSearch}
            onChange={(event) => setTargetSearch(event.target.value)}
            maxLength={200}
          />
          <select
            ref={targetInput}
            className={cn(selectClass, "w-full")}
            aria-label="既存の接続先"
            value={target}
            onChange={(event) => {
              if (
                node.kind === "database" &&
                foreignKey.target_column_ids?.length &&
                !window.confirm(
                  "参照先を変更すると参照先カラムの選択を解除します。変更しますか？",
                )
              )
                return;
              setTarget(event.target.value);
              if (node.kind === "database")
                setPhysical({ ...foreignKey, target_column_ids: [] });
            }}
          >
            <option value="">接続先を選択</option>
            {target && !targets.has(Number(target)) && (
              <option value={target}>設計 {target}</option>
            )}
            {[...targets.values()].map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
          {db && !dbLogical && (
            <ConstraintDetails
              projectId={projectId}
              id={node.id}
              value={foreignKey}
              columns={db.columns ?? []}
              readOnly={false}
              hideTarget
              onChange={setPhysical}
            />
          )}
          {dbLogical && (
            <>
              <select
                className={cn(selectClass, "w-full")}
                aria-label="多重度"
                value={
                  (cardinality === undefined
                    ? existingRelation?.cardinality
                    : cardinality) ?? ""
                }
                onChange={(event) =>
                  setCardinality(
                    (event.target.value ||
                      null) as DatabaseRelationship["cardinality"],
                  )
                }
              >
                <option value="">未設定</option>
                <option value="one_to_one">1 対 1</option>
                <option value="one_to_many">1 対 多</option>
                <option value="many_to_many">多 対 多</option>
              </select>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={optional ?? existingRelation?.optional ?? false}
                  onChange={(event) => setOptional(event.target.checked)}
                />
                関連先は任意
              </label>
              <Input
                aria-label="論理仕様"
                placeholder="論理仕様"
                maxLength={5000}
                value={
                  logicalDescription ?? existingRelation?.description ?? ""
                }
                onChange={(event) => setLogicalDescription(event.target.value)}
              />
            </>
          )}
          {node.kind === "screen" && (
            <Input
              value={condition}
              onChange={(event) => setCondition(event.target.value)}
              aria-label="遷移条件"
              placeholder="遷移条件"
              maxLength={3000}
            />
          )}
          {node.kind === "screen" && (
            <>
              <select
                aria-label="発火イベント"
                className={cn(selectClass, "w-full")}
                value={eventId ?? transition?.event_id ?? ""}
                onChange={(event) => setEventId(event.target.value)}
              >
                <option value="">イベント未指定</option>
                <option value="new">遷移イベントを新規作成</option>
                {screenContent?.actions?.map(
                  (event) =>
                    event.id && (
                      <option key={event.id} value={event.id}>
                        {event.name || "名称未設定"}
                      </option>
                    ),
                )}
              </select>
              <Input
                aria-label="発火条件"
                placeholder="発火条件"
                value={trigger ?? transition?.trigger ?? ""}
                onChange={(event) => setTrigger(event.target.value)}
                maxLength={200}
              />
              <select
                aria-label="遷移方式"
                className={cn(selectClass, "w-full")}
                value={mode ?? transition?.mode ?? "page"}
                onChange={(event) => setMode(event.target.value as typeof mode)}
              >
                <option value="page">ページ遷移</option>
                <option value="modal">モーダル</option>
                <option value="drawer">ドロワー</option>
                <option value="new_tab">別タブ</option>
                <option value="other">その他</option>
              </select>
              <Input
                value={parameters ?? transition?.parameters ?? ""}
                onChange={(event) => setParameters(event.target.value)}
                aria-label="引き渡しパラメータ"
                placeholder="パラメータ"
                maxLength={3000}
              />
            </>
          )}
          <div className="flex flex-wrap gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={!target || save.isPending}
              onClick={() => save.mutate(false)}
            >
              接続を保存
            </Button>
            {edge && (
              <Button
                variant="ghost"
                size="sm"
                disabled={save.isPending}
                onClick={() => save.mutate(true)}
              >
                接続を削除
              </Button>
            )}
            {onNewTarget && !edge && (
              <Button variant="ghost" size="sm" onClick={onNewTarget}>
                新規画面へ接続
              </Button>
            )}
          </div>
          <FormApiError error={save.error ?? relay.error ?? screen.error} />
        </details>
      )}
      {canEdit && onPlacement && (
        <Button variant="ghost" size="sm" onClick={onPlacement}>
          {node.placement?.hidden ? "図に再配置" : "図から配置解除"}
        </Button>
      )}
    </div>
  );
}

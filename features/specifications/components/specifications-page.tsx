"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  GridContextMenu,
  GridContextMenuItem,
} from "@/components/shared/grids/grid-context-menu";
import { GridColumnContextMenu } from "@/components/shared/grids/grid-column-context-menu";
import { useRegisterProjectView } from "@/features/projects/components/joined/project-view-navigation";
import { useProject } from "@/features/projects/hooks/use-project";
import { useGridViewportWidth } from "@/hooks/use-grid-viewport-width";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useRef,
  useState,
  Fragment,
  type FormEvent,
  type MouseEvent,
  type MutableRefObject,
  type ReactElement,
} from "react";
import {
  hashKey,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  PencilIcon,
  ArrowLeftIcon,
  XIcon,
  PanelLeftIcon,
  PanelRightIcon,
  ListFilterIcon,
  PlusIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EllipsisIcon } from "lucide-react";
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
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
  updateDesignCollection,
  updateMemberships,
} from "../lib/workspace";
import type { ManualRoute } from "../lib/orthogonal-route";
import { groupOverview, readDesignGraph } from "../lib/screen-graph";
import { asObject, asString } from "../lib/openapi-schema";
import { GridColumnSettings } from "@/components/shared/grids/grid-column-settings";
import { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";
import { OrderedGridColumnSettings } from "@/components/shared/grids/ordered-grid-column-settings";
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
import { toast } from "sonner";
import { DiagramMemberships } from "./workspace/diagram-groups";
import { DesignCanvas } from "./workspace/design-canvas";
import { ScreenDiagramEditor } from "./workspace/screen-diagram-editor";
import { ConstraintDetails } from "./workspace/design-details";
import { DesignCollectionTree } from "./workspace/design-collection-tree";
import {
  useScreenPaneWidth,
  useScreenViewPreference,
} from "../lib/screen-view-preference";
import { readScreenListPage } from "../lib/screen-list-location";
import {
  designListReturnKey,
  rememberDesignList,
  takeDesignListReturn,
} from "../lib/design-list-return";
import { DiagramWorkspacePane } from "./workspace/diagram-workspace-pane";
import {
  DesignExplorer,
  DesignWorkspaceHeader,
  DesignWorkspaceShell,
} from "./workspace/design-workspace-shell";
import {
  GridSelectionToolbar,
  GridToolbar,
} from "@/components/shared/grids/grid-toolbar";
import {
  GridDensityButton,
  useGridDensity,
} from "@/components/shared/grids/grid-density";
import {
  GridFilterChip,
  GridFilterPanel,
} from "@/components/shared/grids/grid-filter-panel";
import {
  DesignInspectorContent,
  DesignInspectorPane,
} from "./workspace/design-inspector-shell";
import {
  DatabaseInspectorReview,
  DatabaseInspectorReviewLabel,
} from "./workspace/database-inspector-review";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DesignOverview } from "./workspace/design-overview";
import { DesignReviewRequestDialog } from "./workspace/design-review-requests";
import { ScreenLayoutsView } from "./workspace/screen-layouts-view";
import { useTableGrid } from "@/components/shared/grids/use-table-grid";
import { ScreenListTable } from "./workspace/screen-list-table";
import { ScreenWorkPane } from "./workspace/screen-work-pane";
import { DesignQuickAddRow } from "./workspace/design-quick-add-row";
import { DesignBulkGroups } from "./workspace/design-bulk-groups";
import { DesignBatchCreate } from "./workspace/design-batch-create";
import { ScreenCreatePane } from "./workspace/screen-create-pane";
import { DesignStatusBadge } from "./workspace/design-status-badge";
import { DesignFormats, OpenApiImportPanel } from "./workspace/design-formats";

type View = "all" | Kind;
const designTabs = [
  ["all", "設計概要"],
  ["screen", kindLabels.screen],
  ["api", kindLabels.api],
  ["database", kindLabels.database],
] as const satisfies ReadonlyArray<readonly [View, string]>;
const selectClass = "h-8 min-w-0 rounded-md border bg-background px-2 text-sm";

const draftMethods = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
  "TRACE",
] as const;
type DraftMethod = (typeof draftMethods)[number];
const emptyCreateDetails = {
  method: "" as DraftMethod | "",
  path: "",
  physical: "",
  summary: "",
};
const databaseListColumns = {
  id: { label: "ID", width: 112, required: true },
  title: { label: "論理名", width: 226, required: true },
  physical: { label: "物理名", width: 230, required: false },
  schema: { label: "スキーマ", width: 110, required: false },
  model: { label: "DBモデル", width: 180, required: false },
  groups: { label: "機能グループ", width: 150 },
  columns: { label: "カラム", width: 82, required: false },
  foreignKeys: { label: "外部キー", width: 94, required: false },
  logical: { label: "論理関連", width: 94, required: false },
  status: { label: "状態", width: 100, required: false },
  updated: { label: "更新日時", width: 146, required: false },
} as const;
const apiListColumnDefinitions = {
  id: { label: "ID", width: 112, required: true },
  title: { label: "API名", width: 245, required: true },
  method: { label: "メソッド", width: 88 },
  path: { label: "パス", width: 260 },
  collection: { label: "仕様セット", width: 180 },
  groups: { label: "機能グループ", width: 150 },
  status: { label: "状態", width: 98 },
} as const;

function DesignListCopyMenu({
  count,
  onCopy,
  ref,
}: {
  count: number;
  onCopy: () => void;
  ref?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          ref={ref}
          size="icon-sm"
          variant="ghost"
          aria-label="一覧のその他の操作"
        >
          <EllipsisIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem disabled={!count} onSelect={onCopy}>
          表示中の{count}行をコピー
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SpecificationsPage({
  projectId,
  detail,
}: {
  projectId: number;
  detail?: { id: number; kind: Kind };
}) {
  const router = useRouter();
  const pagePath = usePathname();
  const pathname = detail ? specificationHref(projectId) : pagePath;
  const params = useSearchParams();
  const workspaceGuardRef = useRef<(() => boolean) | null>(null);
  const raw = params.get("kind");
  const { user } = useAuth();
  const kind: View =
    detail?.kind ??
    (raw === "screen" || raw === "api" || raw === "database" ? raw : "all");
  const navigate = (updates: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (detail) {
      next.set("kind", detail.kind);
      for (const key of ["from", "version", "tab", "focus"]) next.delete(key);
    }
    router.push(next.size ? `${pathname}?${next}` : pathname, {
      scroll: false,
    });
  };
  const { project } = useProject(projectId);
  const hiddenInSidebar = project?.navigation?.items.some(
    ({ key, placement }) => key === "design" && placement === "hidden",
  );
  useRegisterProjectView(projectId, "design", (view) => {
    if (
      view === kind ||
      !designTabs.some(([key]) => key === view) ||
      workspaceGuardRef.current?.() === false
    )
      return;
    router.push(view === "all" ? pathname : `${pathname}?kind=${view}`, {
      scroll: false,
    });
  });
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      {hiddenInSidebar && (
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
                  tab === kind && !detail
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
      )}
      {kind === "all" ? (
        <DesignOverview projectId={projectId} />
      ) : (
        <DesignBrowser
          key={`${user?.id ?? "unknown"}:${projectId}:${kind}`}
          projectId={projectId}
          kind={kind}
          initialGroup={params.get("group") ?? ""}
          initialView={
            detail ? (params.get("from") ?? "list") : (params.get("view") ?? "")
          }
          detailId={detail?.id}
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
  detailId,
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
  detailId?: number;
  onNavigate: (updates: Record<string, string>) => void;
  workspaceGuardRef: MutableRefObject<(() => boolean) | null>;
}) {
  const router = useRouter();
  const cache = useQueryClient();
  const { user } = useAuth();
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const [standardListDensity, setListDensity] = useGridDensity(
    projectId,
    `design-${kind}-list`,
  );
  const canCreate = canCreateDocument(currentProjectRole);
  const canEdit = canUpdateDocument(currentProjectRole);
  const browserParams = useSearchParams();
  const inlineGuard = useRef<(() => boolean) | null>(null);
  const listGuard = useRef<(() => boolean) | null>(null);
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
      if (kind === "screen") listGuard.current = guard;
      else if (detailId || kind === "api") workspaceGuardRef.current = guard;
    },
    [detailId, kind, workspaceGuardRef],
  );
  useEffect(() => {
    if (kind !== "screen")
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
    else setBrowser({ group, page: "", table: "" }, true);
  };
  const setId = browserParams.get("set") ?? "";
  const setSetId = (set: string) =>
    setBrowser({ set, page: "", table: "" }, true);
  const q = kind === "screen" ? "" : (browserParams.get("q") ?? "");
  const searching = useRef(false);
  const setQ = (q: string) => {
    setBrowser({ q, page: "", table: "" }, !searching.current);
    searching.current = true;
  };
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
    setBrowser({ page: value === 1 ? "" : String(value), table: "" }, true);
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
  const inspectorEnter = useRef<HTMLElement | SVGElement>(null);
  const inspectorTitle = useRef<HTMLHeadingElement>(null);
  const inspectorScroll = useRef<HTMLDivElement>(null);
  const relationList = useRef<HTMLUListElement>(null);
  const [inspectorTab, setInspectorTab] = useState<
    "overview" | "relations" | "review"
  >("overview");
  const [inspectorReviewDirty, setInspectorReviewDirty] = useState(false);
  const [connectionDirty, setConnectionDirty] = useState(false);
  function allowInspectorDeparture() {
    return (
      !connectionSaving &&
      (!inspectorReviewDirty ||
        window.confirm("入力中の指摘を破棄しますか？")) &&
      (!connectionDirty || window.confirm("編集中の接続を破棄しますか？"))
    );
  }
  const relationReturn = useRef<{
    focus: HTMLElement | SVGElement | null;
    focusKey?: string;
    restore?: () => void;
    scroll?: number;
    listScroll?: number;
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
  const [quickCreate, setQuickCreate] = useState(false);
  const quickTrigger = useRef<HTMLButtonElement>(null);
  const quickInput = useRef<HTMLInputElement>(null);
  const creating = useRef(false);
  const [createDetails, setCreateDetails] = useState(emptyCreateDetails);
  const [lastCreated, setLastCreated] = useState<SpecificationRead>();
  const createTrigger = useRef<HTMLButtonElement>(null);
  const batchTrigger = useRef<HTMLButtonElement>(null);
  const batchGuard = useRef<(() => boolean) | null>(null);
  const [left, setOtherLeft] = useScreenViewPreference<boolean>(
    projectId,
    `explorer-open:${kind}`,
    true,
  );
  const [detailNavMode, setDetailNavMode] = useState<"outline" | "tree">(
    "outline",
  );
  const [detailOutlineTarget, setDetailOutlineTarget] =
    useState<HTMLDivElement | null>(null);
  const [explorerView, setExplorerView] = useState<string>();
  const explorerId = useId();
  const compactExplorerToggle = useRef<HTMLButtonElement>(null);
  const explorerInput = useRef<HTMLInputElement>(null);
  const explorerScrollArea = useRef<HTMLDivElement>(null);
  const [explorerScroll, setExplorerScroll] = useScreenViewPreference<number>(
    projectId,
    `explorer-scroll:${kind}`,
    0,
  );
  const [maximized, setMaximized] = useState(false);
  const logical = browserParams.get("links") === "logical";
  const neighborhood = browserParams.get("scope") === "nearby";
  const direction = browserParams.get("direction") ?? "both";
  const hops = browserParams.get("hops") === "2" ? 2 : 1;
  const [relationSearch, setRelationSearch] = useState("");
  const [relationDirection, setRelationDirection] = useState("all");

  const [previewNodes] = useScreenViewPreference<boolean>(
    projectId,
    "preview",
    false,
  );
  const classification = browserParams.get("apiClassification");
  const apiSort =
    classification === "tag" ||
    classification === "group" ||
    classification === "set"
      ? classification
      : "path";
  const showEmptyGroups = browserParams.get("emptyDesignGroups") === "1";
  const databaseSort =
    browserParams.get("dbClassification") === "group" ? "group" : "schema";
  const order =
    browserParams.get("designSort") === "descending"
      ? "descending"
      : "ascending";
  const setOrder = (next: string) =>
    setBrowser({ designSort: next === "ascending" ? "" : next }, true);
  const dbListLayout = useOrderedGridColumns<keyof typeof databaseListColumns>(
    projectId,
    "db-table-columns",
    databaseListColumns,
    "id",
    "title",
  );
  const apiListLayout = useOrderedGridColumns<
    keyof typeof apiListColumnDefinitions
  >(projectId, "api-list-columns", apiListColumnDefinitions, "id", "title");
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
  const view =
    kind === "api" && (!initialView || initialView === "tree")
      ? "list"
      : initialView || "diagram";
  const [right, setRight] = useState(
    kind === "database" && view === "diagram" && !detailId && Boolean(tableId),
  );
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
  const [explorerQuery, setExplorerQuery] = useScreenViewPreference<string>(
    projectId,
    `explorer-query:${kind}`,
    "",
  );
  useEffect(() => {
    const panel = explorerScrollArea.current;
    const navigation = panel?.firstElementChild;
    if (!panel || !navigation || panel.scrollTop === explorerScroll) return;
    const restore = () => {
      if (panel.scrollHeight - panel.clientHeight < explorerScroll)
        return false;
      panel.scrollTop = explorerScroll;
      return true;
    };
    if (restore()) return;
    const waitForContent = new ResizeObserver(() => {
      if (restore()) waitForContent.disconnect();
    });
    waitForContent.observe(panel);
    waitForContent.observe(navigation);
    return () => waitForContent.disconnect();
  }, [detailId, explorerScroll, kind]);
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
  const screenView = detailId
    ? "list"
    : view === "list" || view === "layouts"
      ? view
      : "diagram";
  const screenGraph = isScreen && screenView === "diagram";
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
  const [listPagePreference, setListPage] = useScreenViewPreference<number>(
    projectId,
    "list-page",
    1,
  );
  const screenSearchLocation = browserParams.toString();
  const [screenSearchEdit, setScreenSearchEdit] = useState<{
    location: string;
    value: string;
  }>();
  if (screenSearchEdit && screenSearchEdit.location !== screenSearchLocation)
    setScreenSearchEdit(undefined);
  const activeScreenSearch =
    screenSearchEdit?.location === screenSearchLocation
      ? screenSearchEdit.value
      : undefined;
  const screenSearchInput =
    activeScreenSearch ??
    browserParams.get("q")?.slice(0, 200) ??
    searchPreference;
  const listPage =
    activeScreenSearch === undefined
      ? readScreenListPage(browserParams.get("page"), listPagePreference)
      : 1;
  const screenSearch = useDeferredValue(screenSearchInput);
  useEffect(() => {
    if (
      !isScreen ||
      detailId ||
      screenView !== "list" ||
      activeScreenSearch === undefined
    )
      return;
    const timer = window.setTimeout(() => {
      const url = new URL(window.location.href);
      if (
        url.searchParams.toString() !== screenSearchLocation ||
        (url.searchParams.get("q") === activeScreenSearch &&
          url.searchParams.get("page") === "1")
      )
        return;
      url.searchParams.set("q", activeScreenSearch);
      url.searchParams.set("page", "1");
      window.history.replaceState(null, "", url);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [
    activeScreenSearch,
    detailId,
    isScreen,
    screenSearchLocation,
    screenView,
  ]);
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
        group_id:
          group === "unclassified"
            ? undefined
            : screenId
              ? undefined
              : (isScreen ? diagramGroup : group) || undefined,
        unclassified: group === "unclassified" || undefined,
        screen_id: screenId,
        thumbnails: isScreen && !collapsed && previewNodes,
        collection_id: setId || undefined,
        include_references: isScreen || view === "diagram",
        q: isScreen ? undefined : search,
        namespace: kind === "database" ? schema : undefined,
        state:
          !isScreen && Object.hasOwn(statusLabels, state)
            ? (state as DesignNode["status"])
            : undefined,
        page: isScreen ? 1 : page,
        page_size: pageSize,
        dictionary_columns: dictionaryAll || undefined,
      };
      return isScreen || view === "diagram"
        ? readDesignGraph(projectId, params, signal)
        : readDesignDiagram(projectId, params, { signal });
    },
    retry: false,
    enabled: isScreen || (!detailId && view !== "output"),
  });
  const graphAccessDenied =
    graph.error instanceof ApiError && [401, 403].includes(graph.error.status);
  const id =
    kind === "api" ? apiId : selected.size === 1 ? [...selected][0] : undefined;
  const nodes = graph.data?.nodes ?? [];
  const outsidePage = new Set(graph.data?.reference_ids ?? []);
  const matches = nodes.filter(
    (node) =>
      !outsidePage.has(node.id) &&
      (!group ||
        (group === "unclassified"
          ? !node.group_ids?.length
          : node.group_ids?.includes(group))) &&
      (!setId || node.collection_id === setId),
  );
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
  const groupedEr =
    kind === "database" &&
    view === "diagram" &&
    !group &&
    !tableId &&
    !neighborhood &&
    browserParams.get("erView") !== "tables";
  const erSummary = groupedEr
    ? groupOverview(diagram, visibleEdges, groups, "database")
    : undefined;
  const openErGroup = (id: number) => {
    const selectedGroup = erSummary?.groups.get(id);
    if (selectedGroup === undefined) return;
    setSelected(new Set());
    setEdge(undefined);
    setBrowser(
      {
        group: selectedGroup || "unclassified",
        page: "",
        table: "",
        scope: "",
      },
      true,
    );
  };
  const [summaryRelation, setSummaryRelation] = useState<DesignEdge>();
  const names = new Map(
    nodes.map((node) => [
      node.id,
      [node.subtype, node.identifier].filter(Boolean).join(".") || node.title,
    ]),
  );
  const relationTerm = relationSearch.trim().toLocaleLowerCase();
  const relationEnd = (id: number, columns?: string[]) => {
    const table = names.get(id) ?? `DB-${id}`;
    return columns?.length ? `${table} (${columns.join(", ")})` : table;
  };
  const relationEnds = (item: DesignEdge) =>
    `${relationEnd(item.source_id, item.source_columns)} → ${relationEnd(item.target_id, item.target_columns)}`;
  const edgesForInspector = useNearby
    ? visibleEdges
    : rootId
      ? edgeList.filter(
          (item) => item.source_id === rootId || item.target_id === rootId,
        )
      : edgeList;
  const inspectorEdges = edgesForInspector.filter((item) => {
    if (rootId && relationDirection === "incoming" && item.target_id !== rootId)
      return false;
    if (rootId && relationDirection === "outgoing" && item.source_id !== rootId)
      return false;
    return [item.name, relationEnds(item)].some((name) =>
      name?.toLocaleLowerCase().includes(relationTerm),
    );
  });
  const openEdge = (item: DesignEdge) => {
    if (!allowInspectorDeparture()) return;
    const activeElement = document.activeElement;
    const focus =
      activeElement instanceof HTMLElement ||
      activeElement instanceof SVGElement
        ? activeElement
        : null;
    inspectorEnter.current = focus;
    if (!edge)
      relationReturn.current = {
        focus,
        focusKey: focus?.dataset.inspectorRelation,
        restore: erViewportCapture.current?.(),
        scroll: inspectorScroll.current?.scrollTop,
        listScroll: relationList.current?.scrollTop,
      };
    if (inspectorScroll.current) inspectorScroll.current.scrollTop = 0;
    setNewConnection(undefined);
    setEdge(item);
    setRight(true);
    requestAnimationFrame(() =>
      inspectorTitle.current?.focus({ preventScroll: true }),
    );
  };
  function focusDiagramOrigin(origin?: HTMLElement | SVGElement | null) {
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
  function restoreInspector(fallbackFocusKey?: string) {
    const previous = relationReturn.current;
    relationReturn.current = undefined;
    setEdge(undefined);
    setNewConnection(undefined);
    previous?.restore?.();
    requestAnimationFrame(() => {
      if (previous?.scroll !== undefined && inspectorScroll.current)
        inspectorScroll.current.scrollTop = previous.scroll;
      if (previous?.listScroll !== undefined && relationList.current)
        relationList.current.scrollTop = previous.listScroll;
      const focusKey = previous?.focusKey ?? fallbackFocusKey;
      const target = previous?.focus?.isConnected
        ? previous.focus
        : focusKey
          ? inspectorScroll.current?.querySelector<HTMLElement>(
              `[data-inspector-relation="${CSS.escape(focusKey)}"]`,
            )
          : undefined;
      (target ?? inspectorTitle.current)?.focus({ preventScroll: true });
    });
  }
  function beginDatabaseConnection(targetId?: number) {
    if (!allowInspectorDeparture()) return;
    const trigger =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    relationReturn.current = {
      focus: trigger,
      focusKey: trigger?.dataset.inspectorRelation,
      restore: erViewportCapture.current?.(),
      scroll: inspectorScroll.current?.scrollTop,
      listScroll: relationList.current?.scrollTop,
    };
    setEdge(undefined);
    setRight(true);
    connectionRequest.current += 1;
    setNewConnection({ targetId, request: connectionRequest.current });
  }
  function closeInspector() {
    if (!allowInspectorDeparture()) return;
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
    if (!allowInspectorDeparture()) return false;
    setInspectorTab("overview");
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
        group_id:
          group === "unclassified"
            ? undefined
            : screenId
              ? null
              : (isScreen ? diagramGroup : group) || null,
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
        group_id:
          group === "unclassified"
            ? undefined
            : screenId
              ? null
              : (isScreen ? diagramGroup : group) || null,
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
  function createDesignDraft(
    title: string,
    context = { setId, namespace },
    details = emptyCreateDetails,
  ) {
    const { content } = initialValues(kind);
    if (content.type === "api") {
      content.method = details.method || null;
      content.path = details.path.trim();
      content.provisional = !content.method || !content.path;
    }
    if (content.type === "screen" && screenView === "layouts")
      content.screen_kind = "layout";
    if (
      (content.type === "api" || content.type === "database") &&
      context.setId
    )
      content.collection_id = context.setId;
    if (content.type === "database") {
      if (context.namespace) content.namespace = context.namespace;
      if (details.physical.trim())
        content.physical_name = details.physical.trim();
    }
    return createSpecification(projectId, {
      title,
      summary: details.summary.trim(),
      content,
    });
  }
  const create = useMutation({
    mutationFn: async ({
      title,
      asGroup,
    }: {
      title: string;
      asGroup: string;
      openDetail?: boolean;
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
      const created = await createDesignDraft(
        title,
        { setId, namespace },
        quickCreate ? emptyCreateDetails : createDetails,
      );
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
            group_id: group && group !== "unclassified" ? group : null,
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
    onSuccess: async ({ row, partial }, variables) => {
      setName("");
      setCreation(null);
      setQuickCreate(false);
      setCreateDetails(emptyCreateDetails);
      if (!isScreen && "kind" in row) {
        setLastCreated(row);
        if (variables.openDetail && !partial) {
          router.push(designDetailHref(projectId, row.id, view, browserParams));
        } else if (view === "diagram" && !groupedEr) {
          select(row.id);
        } else if (quickCreate) {
          requestAnimationFrame(() =>
            quickTrigger.current?.focus({ preventScroll: true }),
          );
        }
      }
      await refresh();
    },
    onSettled: () => {
      creating.current = false;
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
    if (
      !name.trim() ||
      creating.current ||
      create.isPending ||
      createUnconfirmed
    )
      return;
    if (
      !quickCreate &&
      kind === "api" &&
      Boolean(createDetails.method) !== Boolean(createDetails.path.trim())
    )
      return;
    creating.current = true;
    create.mutate({
      title: name.trim(),
      asGroup: group === "unclassified" ? "" : group,
      openDetail:
        event.nativeEvent instanceof SubmitEvent &&
        (event.nativeEvent.submitter as HTMLButtonElement | null)?.value ===
          "detail",
    });
  };
  const groupedList = browserParams.get("grouped") === "1";
  const groupNames = new Map(groups.map((item) => [item.id, item.name]));
  const groupLabel = (node: DesignNode) =>
    (node.group_ids ?? [])
      .flatMap((id) => groupNames.get(id) ?? [])
      .join("、") || "未分類";
  const sorted = [...matches].sort((a, b) => {
    const grouped = groupedList
      ? groupLabel(a).localeCompare(groupLabel(b), "ja")
      : 0;
    return (
      grouped ||
      (order === "ascending"
        ? a.title.localeCompare(b.title, "ja")
        : b.title.localeCompare(a.title, "ja"))
    );
  });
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
      groups: groupLabel(node),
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
  const listScope = [
    groupedList,
    kind,
    view,
    group,
    setId,
    schema,
    state,
    page,
    search,
    order,
  ];
  const listReturnScope = JSON.stringify(listScope);
  const listSelectionKey = JSON.stringify([...listScope, listIds, listColumns]);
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
    titleLabel: kind === "api" ? "API名" : "論理名",
  });
  const {
    width: listViewportWidth,
    elementRef: listScrollRegion,
    measureRef: measureListViewport,
  } = useGridViewportWidth();
  const listGrid = useTableGrid({
    regionRef: listScrollRegion,
    rows: listIds,
    columns: listColumns,
    scope: listSelectionKey,
    onPasteCells: canEdit ? paste.prepare : undefined,
    value: ({ id, column }) => {
      const node = listNodes.get(id);
      return node ? valuesFor(node)[column] : undefined;
    },
  });
  const listLayout = kind === "api" ? apiListLayout : dbListLayout;
  const listSelectionWidth = 40;
  const listTitleOffset = listSelectionWidth + listLayout.widths.id;
  const listPinId = listTitleOffset <= listViewportWidth - 120;
  const listPinTitle =
    listLayout.titleFixed &&
    listPinId &&
    listTitleOffset + listLayout.widths.title <= listViewportWidth - 120;
  function withColumnMenu(table: ReactElement) {
    return kind === "api" ? (
      <GridColumnContextMenu {...apiListLayout}>{table}</GridColumnContextMenu>
    ) : (
      <GridColumnContextMenu {...dbListLayout}>{table}</GridColumnContextMenu>
    );
  }
  const listPinningLimited =
    listViewportWidth > 0 &&
    (!listPinId || (listLayout.titleFixed && !listPinTitle));
  const rowsSelected = useGridRowSelection({
    rows: listIds,
    scope: listSelectionKey,
  });
  const returnStateKey = designListReturnKey(user?.id, projectId, kind);
  const restoringGrid = useRef(false);
  useEffect(() => {
    const viewport = listGrid.viewport.ref.current;
    if (
      detailId ||
      apiId ||
      !graph.data ||
      !graph.isFetched ||
      graph.isFetching ||
      graph.isError ||
      !viewport ||
      !returnStateKey ||
      restoringGrid.current
    )
      return;
    restoringGrid.current = true;
    const previous = takeDesignListReturn(returnStateKey, listReturnScope);
    if (!previous) return;
    rowsSelected.restore(previous.selected);
    viewport.scrollTo(previous.left, previous.top);
    if (Number.isSafeInteger(previous.id))
      viewport
        .querySelector<HTMLElement>(
          `[data-grid-row="${previous.id}"][data-grid-column="id"] a`,
        )
        ?.focus({ preventScroll: true });
  }, [
    apiId,
    detailId,
    graph.data,
    graph.isError,
    graph.isFetched,
    graph.isFetching,
    listGrid.viewport.ref,
    listReturnScope,
    returnStateKey,
    rowsSelected,
  ]);
  function rememberGrid(event: { preventDefault: () => void }, id: number) {
    if (!allowCreateDeparture() || batchGuard.current?.() === false) {
      event.preventDefault();
      return;
    }
    const viewport = listGrid.viewport.ref.current;
    if (!viewport || !returnStateKey) return;
    rememberDesignList(returnStateKey, {
      scope: listReturnScope,
      top: viewport.scrollTop,
      left: viewport.scrollLeft,
      selected: rowsSelected.selected,
      id,
    });
    restoringGrid.current = true;
  }
  function resetListSelection() {
    if (rowsSelected.selected.length) {
      toast.info(`${rowsSelected.selected.length}件の行選択を解除しました。`);
    }
    rowsSelected.clear();
    listGrid.clear();
  }
  const sortTitle = (label: string) => (
    <Button
      size="sm"
      variant="ghost"
      aria-label={`${label}で並べ替え`}
      onClick={() => {
        resetListSelection();
        setOrder(order === "ascending" ? "descending" : "ascending");
      }}
    >
      {label} {order === "ascending" ? "↑" : "↓"}
    </Button>
  );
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
  const appliedCatalogFilters = [
    { key: "q", label: q ? `検索：${q}` : "" },
    {
      key: "group",
      label:
        group === "unclassified" ? "未分類" : (groupNames.get(group) ?? ""),
    },
    { key: "set", label: selectedSet?.name ?? "" },
    { key: "namespace", label: namespace ? `スキーマ：${namespace}` : "" },
    { key: "state", label: statusLabels[state as DesignNode["status"]] ?? "" },
  ].filter((filter) => filter.label);
  const listBulkActions = (
    <GridBulkBar
      count={rowsSelected.selected.length}
      hideIdle
      persistentAction={
        canEdit ? (
          <DesignBulkGroups
            projectId={projectId}
            rows={rowsSelected.selected.flatMap(
              (id) => listNodes.get(id) ?? [],
            )}
            groups={groups}
            refresh={refresh}
          />
        ) : undefined
      }
    >
      <TableCopyButton
        count={rowsSelected.selected.length}
        label="選択した行をコピー"
        getRows={() => listCopyRows(rowsSelected.selected)}
      />
      <Button size="sm" variant="ghost" onClick={rowsSelected.clear}>
        選択解除
      </Button>
    </GridBulkBar>
  );
  const searchInput = (
    <Input
      aria-label={
        kind === "api"
          ? "API一覧を検索"
          : kind === "database"
            ? "テーブル一覧を検索"
            : "設計を検索"
      }
      placeholder={
        kind === "api"
          ? "ID・API名・パスを検索"
          : "コード・設計名・識別子を検索"
      }
      value={q}
      maxLength={200}
      onBlur={() => {
        searching.current = false;
      }}
      onChange={(event) => {
        resetListSelection();
        setQ(event.target.value);
      }}
    />
  );
  if (isScreen) {
    const screenListParams = new URLSearchParams(browserParams);
    screenListParams.set("q", screenSearchInput);
    screenListParams.set("page", String(listPage));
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
        userId={user?.id}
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
                          undefined,
                          screenListParams,
                        )
                      : specificationHref(projectId, row.id),
                  );
              }}
            />
          )
        }
        renderAlternate={(diagramReturn) =>
          detailId ? (
            <div className="min-h-0 min-w-0 flex-1 overflow-auto px-3">
              <SpecificationPage
                projectId={projectId}
                id={detailId}
                workspaceActions={diagramReturn}
                onGuard={setGuard}
              />
            </div>
          ) : (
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
                    search={screenSearch}
                    searchValue={screenSearchInput}
                    onSearch={(value) => {
                      setScreenSearchEdit({
                        location: screenSearchLocation,
                        value,
                      });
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
                  onGuard={setGuard}
                  createdId={
                    create.data?.createdKind === "layout"
                      ? create.data.row.id
                      : undefined
                  }
                />
              )}
            </>
          )
        }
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
              ? screenListDetailHref(
                  projectId,
                  id,
                  listGroup,
                  listUnclassified,
                  undefined,
                  screenListParams,
                )
              : designDetailHref(projectId, id, "diagram", browserParams),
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
            ["list", "API一覧"],
            ["output", "OpenAPI 取込・出力"],
          ]
        : [
            ["diagram", "ER図"],
            ["list", "テーブル一覧"],
            ["dictionary", "データ辞書"],
            ["output", "DDL"],
          ]
      ).map(([key, label]) => {
        const current = view === key;
        return (
          <Button
            key={key}
            size="sm"
            className="justify-start"
            variant={current ? "secondary" : "ghost"}
            aria-pressed={current}
            onClick={() => {
              if (
                (current && !detailId && !apiId) ||
                !allowInspectorDeparture() ||
                inlineGuard.current?.() === false ||
                batchGuard.current?.() === false ||
                !allowCreateDeparture()
              )
                return;
              setBatchCreate(null);
              setCreation(null);
              setQuickCreate(false);
              setCreateDetails(emptyCreateDetails);
              setName("");
              setExplorerView(undefined);
              setSelected(new Set());
              setEdge(undefined);
              setNewConnection(undefined);
              if (detailId) {
                onNavigate({ view: key, page: "", api: "", table: "" });
                return;
              }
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
  const createUnconfirmed = Boolean(
    create.error && mutationFailure(create.error) === "unknown",
  );
  function allowCreateDeparture() {
    return (
      !create.isPending &&
      (!(creation || quickCreate) ||
        (!name.trim() &&
          Object.values(createDetails).every((field) => !field.trim())) ||
        window.confirm("登録フォームの入力内容を破棄しますか？"))
    );
  }
  function closeCreate() {
    if (!allowCreateDeparture()) return;
    setCreation(null);
    setCreateDetails(emptyCreateDetails);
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
  const title =
    kind === "api"
      ? view === "output"
        ? "OpenAPI 取込・出力"
        : "API一覧"
      : ({
          diagram: "全体ER図",
          list: "テーブル一覧",
          dictionary: "データ辞書",
          output: "DDL",
        }[view] ?? "DB設計");
  function closeCompactExplorer() {
    setExplorerView(undefined);
    compactExplorerToggle.current?.focus({ preventScroll: true });
  }
  const inDesignDetail = !!(detailId || apiId);
  const hasDetailPane = inDesignDetail && hasExplorer && !graphAccessDenied;
  const showOutlinePane = hasDetailPane && detailNavMode === "outline";
  const detailOutlinePane = hasDetailPane
    ? {
        target: detailOutlineTarget,
        onSelect: () => {
          if (compactExplorerOpen) closeCompactExplorer();
        },
      }
    : undefined;
  const explorerActions = (
    <>
      {hasExplorer && !graphAccessDenied && (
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
          size="icon-sm"
          variant="ghost"
          className="lg:hidden"
          aria-label="設計を探す"
          aria-controls={explorerId}
          aria-expanded={compactExplorerOpen}
          onClick={() => {
            setExplorerView(compactExplorerOpen ? undefined : view);
            if (!compactExplorerOpen)
              requestAnimationFrame(() =>
                (
                  detailOutlineTarget?.querySelector("input") ??
                  explorerInput.current
                )?.focus({ preventScroll: true }),
              );
          }}
        >
          <PanelLeftIcon />
        </Button>
      )}
    </>
  );
  const focusMode = maximized && view === "diagram" && !detailId;
  const header = (
    <DesignWorkspaceHeader
      title={title}
      summary={
        view === "list" && graph.data && !graphAccessDenied
          ? `${graph.data.total}件`
          : view === "dictionary"
            ? "読み取り専用"
            : undefined
      }
      actions={
        <>
          {canEdit && reviewTargets.length > 0 && (
            <DesignReviewRequestDialog
              projectId={projectId}
              defaults={reviewTargets}
            />
          )}
          {explorerActions}
          {canCreate && !apiId && !graphAccessDenied && view !== "diagram" && (
            <>
              {view === "list" && (
                <Button
                  ref={batchTrigger}
                  size="sm"
                  variant="outline"
                  disabled={Boolean(creation || batchCreate || quickCreate)}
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
                  一括登録
                </Button>
              )}
              <Button
                ref={createTrigger}
                size="sm"
                aria-label={createLabel}
                disabled={Boolean(creation || batchCreate || quickCreate)}
                onClick={() => {
                  create.reset();
                  setCreation({});
                }}
              >
                <PlusIcon />
                <span className="hidden sm:inline">{createLabel}</span>
                <span className="sm:hidden">追加</span>
              </Button>
            </>
          )}
        </>
      }
    />
  );
  const explorer = hasExplorer && !graphAccessDenied && (
    <DiagramWorkspacePane
      id={explorerId}
      side="left"
      width={explorerSize.width}
      resizeLabel="設計の探索の幅"
      onWidthChange={explorerSize.setWidth}
      aria-label="設計の探索"
      className={cn(
        "min-w-40 max-w-[min(45%,25rem)] shrink-0 overflow-hidden border-r bg-muted/25",
        !left && "lg:hidden",
        compactExplorerOpen
          ? "max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-30 max-lg:max-w-[calc(100%-32px)] max-lg:bg-background max-lg:shadow-lg"
          : "max-lg:hidden",
      )}
    >
      <div
        ref={explorerScrollArea}
        className="h-full overflow-auto overscroll-contain p-2"
        onScroll={(event) => {
          const top = event.currentTarget.scrollTop;
          if (top !== explorerScroll) setExplorerScroll(top);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !compactExplorerOpen) return;
          event.stopPropagation();
          closeCompactExplorer();
        }}
      >
        {hasDetailPane && (
          <div
            role="group"
            aria-label="設計ナビの表示切替"
            className="mb-2 flex flex-wrap gap-1"
          >
            <Button
              type="button"
              size="sm"
              variant={detailNavMode === "outline" ? "secondary" : "ghost"}
              aria-pressed={detailNavMode === "outline"}
              onClick={() => setDetailNavMode("outline")}
            >
              アウトライン
            </Button>
            <Button
              type="button"
              size="sm"
              variant={detailNavMode === "tree" ? "secondary" : "ghost"}
              aria-pressed={detailNavMode === "tree"}
              onClick={() => setDetailNavMode("tree")}
            >
              構成ツリー
            </Button>
            {showOutlinePane && (
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                className="ml-auto lg:hidden"
                aria-label="設計の探索を閉じる"
                onClick={closeCompactExplorer}
              >
                <XIcon />
              </Button>
            )}
          </div>
        )}
        {showOutlinePane && <div ref={setDetailOutlineTarget} />}
        <DesignExplorer
          hidden={showOutlinePane}
          title={kind === "api" ? "API構成" : "DB構成"}
          actions={
            <>
              {canCreate && (
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="機能グループを追加"
                  onClick={() => {
                    if (
                      inlineGuard.current?.() !== false &&
                      allowCreateDeparture()
                    )
                      setCollectionEditor("group");
                  }}
                >
                  <PlusIcon />
                </Button>
              )}
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                className="lg:hidden"
                aria-label="設計の探索を閉じる"
                onClick={() => {
                  setExplorerView(undefined);
                  compactExplorerToggle.current?.focus({
                    preventScroll: true,
                  });
                }}
              >
                <XIcon />
              </Button>
            </>
          }
          search={
            <Input
              ref={explorerInput}
              aria-label={kind === "api" ? "API構成を検索" : "DB構成を検索"}
              placeholder={
                kind === "api"
                  ? "API名・ID・パスを探す"
                  : "DB名・物理名・IDを探す"
              }
              maxLength={200}
              value={explorerQuery}
              className="h-8"
              onChange={(event) => setExplorerQuery(event.target.value)}
            />
          }
          views={viewNavigation}
        >
          {view !== "output" && (
            <>
              {group && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPage(1);
                    setGroup("");
                  }}
                >
                  機能グループの絞り込みを解除
                </Button>
              )}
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
              {canEdit && group && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setCollectionEditor(
                      groups.find((item) => item.id === group) ?? null,
                    )
                  }
                >
                  グループを編集
                </Button>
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
                    <option value="set">仕様セット</option>
                  </select>
                </label>
              )}
              {kind === "database" && (
                <label className="flex flex-col gap-1 text-xs font-medium">
                  分類
                  <select
                    className={selectClass}
                    value={databaseSort}
                    onChange={(event) => {
                      setBrowser(
                        {
                          dbClassification:
                            event.target.value === "group" ? "group" : "",
                        },
                        true,
                      );
                    }}
                  >
                    <option value="schema">スキーマ</option>
                    <option value="group">機能グループ</option>
                  </select>
                </label>
              )}
              {(kind === "api" ? apiSort : databaseSort) === "group" &&
                canEdit && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-pressed={showEmptyGroups}
                    onClick={() =>
                      setBrowser(
                        { emptyDesignGroups: showEmptyGroups ? "" : "1" },
                        true,
                      )
                    }
                  >
                    空のグループを表示
                  </Button>
                )}
              <DesignCollectionTree
                projectId={projectId}
                kind={kind}
                groups={groups}
                collections={sets}
                showEmptyGroups={showEmptyGroups}
                scope={group}
                set={setId}
                schema={schema}
                term={explorerQuery}
                sort={kind === "api" ? apiSort : databaseSort}
                selected={
                  detailId
                    ? new Set([detailId])
                    : view === "dictionary" && dictionaryNode
                      ? new Set([dictionaryNode.id])
                      : selected
                }
                onSelect={(value) => {
                  if (detailId || view === "list") {
                    if (
                      inlineGuard.current?.() === false ||
                      !allowCreateDeparture()
                    )
                      return;
                    router.push(
                      designDetailHref(projectId, value, view, browserParams),
                    );
                    return;
                  }
                  selectFromExplorer(value);
                }}
                onScope={(id) => {
                  if (detailId) {
                    if (inlineGuard.current?.() === false) return;
                    onNavigate({
                      view,
                      group: id,
                      page: "",
                      api: "",
                      table: "",
                    });
                  } else setGroup(id);
                }}
                onEdit={canEdit ? setCollectionEditor : undefined}
              />
            </>
          )}
        </DesignExplorer>
      </div>
    </DiagramWorkspacePane>
  );
  const visibleErNodes =
    erSummary?.nodes ??
    (useNearby ? diagram.filter((node) => relatedIds.has(node.id)) : diagram);
  const erControls = {
    context: (
      <span role="status" className="min-w-0 text-xs text-muted-foreground">
        {erSummary
          ? `${erSummary.nodes.length}グループ · ${graph.data?.total ?? nodes.length}テーブル · ${erSummary.edges.length} グループ間関係`
          : `${visibleErNodes.length}/${graph.data?.total ?? nodes.length}テーブル · ${visibleEdges.length}/${edgeList.length}接続`}
        {groupedEr &&
          summaryRelation &&
          ` · 選択した関係 ${summaryRelation.name}`}
      </span>
    ),
    filters: (
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="ER図の表示条件"
            title="ER図の表示条件"
          >
            <ListFilterIcon />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="grid w-60 gap-2">
          <label className="grid gap-1 text-xs">
            関係
            <select
              aria-label="関係"
              className={selectClass}
              value={logical ? "logical" : "foreign"}
              disabled={connectionSaving}
              onChange={(event) => {
                if (!allowInspectorDeparture()) return;
                setBrowser({
                  links: event.target.value === "logical" ? "logical" : "",
                });
                setEdge(undefined);
                setNewConnection(undefined);
              }}
            >
              <option value="foreign">物理外部キー</option>
              <option value="logical">論理関連</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs">
            範囲
            <select
              aria-label="関係の表示範囲"
              className={selectClass}
              value={neighborhood ? "nearby" : "all"}
              onChange={(event) => {
                if (!allowInspectorDeparture()) return;
                setBrowser({
                  scope: event.target.value === "nearby" ? "nearby" : "",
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
                  if (!allowInspectorDeparture()) return;
                  setBrowser({
                    direction:
                      event.target.value === "both" ? "" : event.target.value,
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
                  if (!allowInspectorDeparture()) return;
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
                <span>図または一覧でテーブルを選択してください。</span>
              )}
            </>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (!allowInspectorDeparture()) return;
              setSummaryRelation(undefined);
              setSelected(new Set());
              setEdge(undefined);
              setNewConnection(undefined);
              setBrowser(
                {
                  group: "",
                  table: "",
                  scope: "",
                  erView: groupedEr ? "tables" : "",
                },
                true,
              );
            }}
          >
            {groupedEr ? "全テーブル表示" : "全体構成に戻る"}
          </Button>
        </PopoverContent>
      </Popover>
    ),
    inspector: !groupedEr && (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="右ペイン"
        aria-pressed={right}
        onClick={() => (right ? closeInspector() : setRight(true))}
      >
        <PanelRightIcon />
      </Button>
    ),
  };
  const inspector = !graphAccessDenied &&
    view === "diagram" &&
    right &&
    !groupedEr &&
    kind === "database" && (
      <DesignInspectorPane
        width={inspectorSize.width}
        resizeLabel="インスペクターの幅"
        onWidthChange={inspectorSize.setWidth}
        aria-label="インスペクター"
      >
        <DesignInspectorContent
          titleRef={inspectorTitle}
          title={
            edge || newConnection
              ? "関係仕様"
              : active
                ? "テーブルの情報"
                : "関連一覧"
          }
          scrollRef={inspectorScroll}
          back={
            (edge || newConnection) && (
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="設計プロパティに戻る"
                onClick={() => {
                  if (allowInspectorDeparture()) restoreInspector();
                }}
                disabled={connectionSaving}
              >
                <ArrowLeftIcon />
              </Button>
            )
          }
          close={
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
          }
        >
          {active && !edge && !newConnection && (
            <>
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">
                  {specificationCode(active)} · 第{active.version}版 ·{" "}
                  {statusLabels[active.status]}
                </p>
                <h3
                  className="truncate text-sm font-semibold"
                  title={active.title}
                >
                  {active.title}
                </h3>
                <p
                  className="truncate font-mono text-xs"
                  title={active.identifier}
                >
                  {active.identifier}
                </p>
                <Button asChild size="sm" variant="outline">
                  <Link
                    href={detailHref(active.id)}
                    onNavigate={(event) => {
                      if (!allowInspectorDeparture()) event.preventDefault();
                    }}
                  >
                    テーブル詳細へ
                  </Link>
                </Button>
              </div>
              <Tabs
                value={inspectorTab}
                onValueChange={(value) => {
                  if (!allowInspectorDeparture()) return;
                  if (
                    value === "overview" ||
                    value === "relations" ||
                    value === "review"
                  )
                    setInspectorTab(value);
                }}
                className="min-w-0"
              >
                <TabsList variant="line" aria-label="テーブル情報の表示">
                  <TabsTrigger value="overview">概要</TabsTrigger>
                  <TabsTrigger value="relations">
                    関連 ({edgesForInspector.length})
                  </TabsTrigger>
                  <TabsTrigger value="review">
                    <DatabaseInspectorReviewLabel
                      projectId={projectId}
                      id={active.id}
                    />
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </>
          )}
          {(!active ||
            (inspectorTab === "relations" && !edge && !newConnection)) && (
            <section className="space-y-2" aria-label="関連の一覧">
              <Input
                aria-label="関連を検索"
                placeholder="関連名・テーブル名・カラム名"
                value={relationSearch}
                onChange={(event) => setRelationSearch(event.target.value)}
              />
              {active && (
                <select
                  className={selectClass}
                  aria-label="関連の方向"
                  value={relationDirection}
                  onChange={(event) => setRelationDirection(event.target.value)}
                >
                  <option value="all">参照元・参照先</option>
                  <option value="incoming">このテーブルを参照する</option>
                  <option value="outgoing">このテーブルが参照する</option>
                </select>
              )}
              <ul
                ref={relationList}
                className="max-h-48 divide-y overflow-auto"
              >
                {inspectorEdges.map((item) => (
                  <li key={edgeKey(item)}>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-auto w-full min-w-0 justify-start px-1 py-1 text-left"
                      aria-pressed={edge && edgeKey(item) === edgeKey(edge)}
                      data-inspector-relation={edgeKey(item)}
                      onClick={() => openEdge(item)}
                    >
                      <span
                        className="min-w-0 truncate"
                        title={`${item.name} ${relationEnds(item)}`}
                      >
                        {item.name ||
                          (item.kind === "foreign_key"
                            ? "外部キー"
                            : "論理関連")}
                        <span className="block truncate font-mono text-xs text-muted-foreground">
                          {relationEnds(item)}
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
            </section>
          )}
          {active && !edge && !newConnection && inspectorTab === "review" && (
            <DatabaseInspectorReview
              key={active.id}
              projectId={projectId}
              id={active.id}
              detailHref={detailHref(active.id)}
              canEdit={canEdit}
              onDirty={setInspectorReviewDirty}
              allowNavigate={allowInspectorDeparture}
            />
          )}
          {(edge ||
            newConnection ||
            (active && inspectorTab === "overview")) && (
            <>
              {active ? (
                <NodeInspector
                  detailHref={detailHref(active.id)}
                  key={`${active.id}:${edge?.id ?? ""}:${active.version}:${newConnection?.request ?? ""}:${logical}`}
                  projectId={projectId}
                  node={active}
                  model={
                    sets.find((item) => item.id === active.collection_id)?.name
                  }
                  groups={groups}
                  nodes={nodes}
                  logical={logical}
                  canEdit={canEdit}
                  onSave={async () => {
                    await refresh();
                    restoreInspector();
                  }}
                  onMembershipSaved={async () => {
                    await refresh();
                    restoreInspector("edit-membership");
                  }}
                  onConnectionSaving={setConnectionSaving}
                  onConnectionDirty={setConnectionDirty}
                  onStartConnection={beginDatabaseConnection}
                  edge={edge}
                  newConnection={newConnection}
                  onPlacement={
                    referenceIds.has(active.id) || verifyDiagramSave
                      ? undefined
                      : () => {
                          if (
                            !active.placement?.hidden &&
                            !window.confirm(
                              "このテーブルを図の配置から解除しますか？",
                            )
                          )
                            return;
                          place.mutate([
                            {
                              specification_id: active.id,
                              x: active.placement?.x ?? 38,
                              y: active.placement?.y ?? 40,
                              version: active.placement?.version ?? 0,
                              hidden: !active.placement?.hidden,
                            },
                          ]);
                        }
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
            </>
          )}
        </DesignInspectorContent>
      </DesignInspectorPane>
    );
  const overlay = (
    <>
      {creation && canCreate && (
        <ScreenWorkPane
          title={createLabel}
          busy={create.isPending}
          close={closeCreate}
        >
          <form
            className="flex min-h-0 min-w-0 flex-1 flex-col"
            onSubmit={saveName}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                (event.nativeEvent.isComposing || event.keyCode === 229)
              )
                event.preventDefault();
            }}
          >
            <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">
              <fieldset
                disabled={create.isPending}
                className="grid min-w-0 gap-3"
              >
                <p className="text-sm text-muted-foreground">
                  下書きを作成します。{" "}
                  {group && group !== "unclassified"
                    ? groups.find((item) => item.id === group)?.name
                    : "未分類"}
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
                {kind === "api" && (
                  <>
                    <label className="grid gap-1 text-sm">
                      HTTPメソッド
                      <select
                        className={selectClass}
                        value={createDetails.method}
                        onChange={(event) =>
                          setCreateDetails({
                            ...createDetails,
                            method: event.target.value as DraftMethod | "",
                          })
                        }
                      >
                        <option value="">未定</option>
                        {draftMethods.map((method) => (
                          <option key={method} value={method}>
                            {method}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-1 text-sm">
                      APIパス
                      <Input
                        value={createDetails.path}
                        maxLength={512}
                        placeholder="/items"
                        required={Boolean(createDetails.method)}
                        onChange={(event) =>
                          setCreateDetails({
                            ...createDetails,
                            path: event.target.value,
                          })
                        }
                      />
                    </label>
                    {createDetails.path.trim() && !createDetails.method && (
                      <p role="status" className="text-xs">
                        パスとメソッドを一緒に入力してください。
                      </p>
                    )}
                  </>
                )}
                {kind === "database" && (
                  <label className="grid gap-1 text-sm">
                    物理名
                    <Input
                      value={createDetails.physical}
                      maxLength={63}
                      onChange={(event) =>
                        setCreateDetails({
                          ...createDetails,
                          physical: event.target.value,
                        })
                      }
                    />
                  </label>
                )}
                <label className="grid gap-1 text-sm">
                  目的
                  <Textarea
                    value={createDetails.summary}
                    maxLength={5000}
                    onChange={(event) =>
                      setCreateDetails({
                        ...createDetails,
                        summary: event.target.value,
                      })
                    }
                  />
                </label>
              </fieldset>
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
            </div>
            <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t p-3">
              <Button
                type="button"
                variant="outline"
                disabled={create.isPending}
                onClick={closeCreate}
              >
                取消
              </Button>
              <Button
                type="submit"
                variant="outline"
                disabled={create.isPending || !name.trim() || createUnconfirmed}
              >
                下書きを作成
              </Button>
              <Button
                type="submit"
                value="detail"
                disabled={create.isPending || !name.trim() || createUnconfirmed}
              >
                作成して詳細へ
              </Button>
            </footer>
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
    </>
  );
  const footer = (view === "list" || dictionaryAll) &&
    !apiId &&
    !detailId &&
    !graphAccessDenied && (
      <div className="px-3 pb-2">
        {!!graph.data && graph.data.total > pageSize && (
          <DataPagination
            page={page}
            total={graph.data.total}
            pageSize={pageSize}
            currentCount={matches.length}
            onPageChange={(value) => {
              resetListSelection();
              setSelected(new Set());
              setEdge(undefined);
              setPage(value);
            }}
          />
        )}
      </div>
    );
  const workspace = (
    <DesignWorkspaceShell
      label={kind === "api" ? "API設計ワークスペース" : "DB設計ワークスペース"}
      explorer={explorer}
      header={apiId || detailId ? undefined : header}
      inspector={inspector}
      overlay={graphAccessDenied ? undefined : overlay}
      footer={footer}
      expanded={focusMode}
    >
      <div
        className={cn(
          "flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-auto px-3 py-2",
          view === "list" && !detailId && !apiId && "pt-4",
        )}
      >
        {lastCreated && !graphAccessDenied && (
          <p role="status" className="text-xs text-muted-foreground">
            <Link
              className="text-primary underline"
              href={designDetailHref(
                projectId,
                lastCreated.id,
                view,
                browserParams,
              )}
            >
              {specificationCode(lastCreated)}
            </Link>
            を登録済み
            {view === "list" &&
              !graph.isFetching &&
              !matches.some((node) => node.id === lastCreated.id) &&
              " · 現在の表示条件またはページの範囲外"}
          </p>
        )}
        <FormApiError
          error={
            creation || quickCreate
              ? place.error
              : (create.error ?? place.error)
          }
        />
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

        {detailId ? (
          <SpecificationPage
            projectId={projectId}
            id={detailId}
            workspaceActions={explorerActions}
            outlinePane={detailOutlinePane}
            onGuard={setGuard}
          />
        ) : view === "output" ? (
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
                key={`openapi-import:${selectedSet.id}`}
                projectId={projectId}
                collection={selectedSet}
                onImported={() => void refresh()}
              />
            )}
            {
              <DesignFormats
                key={`format-output:${setId}`}
                projectId={projectId}
                kind={kind}
                collectionId={setId || undefined}
                collections={sets}
              />
            }
          </div>
        ) : (
          <>
            {collections.error && <FormApiError error={collections.error} />}
            {graph.error ? (
              <div className="space-y-2">
                <DataLoadError
                  resourceName={view === "dictionary" ? "データ辞書" : "設計"}
                  error={graph.error}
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
              <>
                {view === "list" && !apiId && (
                  <GridSelectionToolbar
                    selected={rowsSelected.selected.length > 0}
                    search={
                      <>
                        <div className="min-w-0 flex-1">{searchInput}</div>
                        <GridFilterPanel
                          count={
                            [group, setId, namespace, state].filter(Boolean)
                              .length
                          }
                          value={{ group, set: setId, namespace, state }}
                          initial={{
                            group: "",
                            set: "",
                            namespace: "",
                            state: "",
                          }}
                          onChange={(filter) => {
                            resetListSelection();
                            setBrowser(
                              { ...filter, page: "", table: "" },
                              filter.namespace === namespace,
                            );
                          }}
                          render={(current, update) => (
                            <>
                              <label className="grid gap-1 text-xs">
                                機能グループ
                                <select
                                  className={selectClass}
                                  value={current.group}
                                  onChange={(event) =>
                                    update({
                                      ...current,
                                      group: event.target.value,
                                    })
                                  }
                                >
                                  <option value="">すべて</option>
                                  {orderedGroups(groups).map(
                                    ({ item, depth }) => (
                                      <option key={item.id} value={item.id}>
                                        {`　`.repeat(depth)}
                                        {item.name}
                                      </option>
                                    ),
                                  )}
                                  <option value="unclassified">未分類</option>
                                </select>
                              </label>
                              <label className="grid gap-1 text-xs">
                                {kind === "api" ? "API仕様セット" : "DBモデル"}
                                <select
                                  className={selectClass}
                                  value={current.set}
                                  onChange={(event) =>
                                    update({
                                      ...current,
                                      set: event.target.value,
                                    })
                                  }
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
                                    value={current.namespace}
                                    maxLength={63}
                                    placeholder="すべてのスキーマ"
                                    onChange={(event) =>
                                      update({
                                        ...current,
                                        namespace: event.target.value,
                                      })
                                    }
                                  />
                                </label>
                              )}
                              <label className="grid gap-1 text-xs">
                                レビュー・承認状態
                                <select
                                  className={selectClass}
                                  value={current.state}
                                  onChange={(event) =>
                                    update({
                                      ...current,
                                      state: event.target.value,
                                    })
                                  }
                                >
                                  <option value="">すべて</option>
                                  {Object.entries(statusLabels).map(
                                    ([id, label]) => (
                                      <option key={id} value={id}>
                                        {label}
                                      </option>
                                    ),
                                  )}
                                </select>
                              </label>
                            </>
                          )}
                        />
                      </>
                    }
                    selection={listBulkActions}
                  >
                    <Button
                      size="sm"
                      variant={groupedList ? "secondary" : "outline"}
                      aria-pressed={groupedList}
                      onClick={() => {
                        resetListSelection();
                        setBrowser({ grouped: groupedList ? "" : "1" }, true);
                      }}
                    >
                      グループ化
                    </Button>
                    {kind === "api" ? (
                      <OrderedGridColumnSettings
                        {...apiListLayout}
                        widthLimited={listPinningLimited}
                      />
                    ) : (
                      <OrderedGridColumnSettings
                        {...dbListLayout}
                        widthLimited={listPinningLimited}
                      />
                    )}
                    <GridDensityButton
                      standard={standardListDensity}
                      onChange={setListDensity}
                    />
                    <TableCopyButton
                      count={listIds.length}
                      getRows={() => listCopyRows(listIds)}
                      trigger={DesignListCopyMenu}
                    />
                  </GridSelectionToolbar>
                )}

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
                    <DesignCanvas
                      key={`${group}:${setId}:${namespace}:${page}:${groupedEr ? "groups" : "tables"}`}
                      projectId={projectId}
                      nodes={visibleErNodes}
                      edges={erSummary?.edges ?? visibleEdges}
                      databaseNeighborhood={useNearby}
                      databaseWorkspace
                      inspectorOpen={Boolean(inspector)}
                      databaseControls={erControls}
                      focusMode={{
                        active: focusMode,
                        onToggle: () => setMaximized((value) => !value),
                      }}
                      onCaptureWorkspaceViewport={registerErViewport}
                      getDatabaseDetailHref={detailHref}
                      viewScope={`er:${group}:${setId}:${namespace}:${page}${groupedEr ? ":groups" : ""}`}
                      selected={groupedEr ? new Set<number>() : selected}
                      onSelect={groupedEr ? openErGroup : select}
                      onOpen={groupedEr ? openErGroup : undefined}
                      onEdge={groupedEr ? setSummaryRelation : openEdge}
                      onClearSelection={
                        groupedEr
                          ? () => setSummaryRelation(undefined)
                          : newConnection
                            ? undefined
                            : () => {
                                if (!allowInspectorDeparture()) return;
                                setSelected(new Set());
                                setEdge(undefined);
                                setBrowser({ table: "", scope: "" });
                              }
                      }
                      onConnect={
                        canEdit && !groupedEr
                          ? (sourceId, targetId) => {
                              if (select(sourceId))
                                beginDatabaseConnection(targetId);
                            }
                          : undefined
                      }
                      onPlace={(positions) => place.mutateAsync(positions)}
                      saveNotice={diagramSaveNotice}
                      onAdd={
                        canCreate
                          ? (position) => setCreation(position ?? {})
                          : undefined
                      }
                      referenceIds={
                        groupedEr ? new Set<number>() : referenceIds
                      }
                      logical={logical}
                      busy={
                        place.isPending ||
                        connectionSaving ||
                        routeSave.isPending
                      }
                      canEdit={canEdit && !groupedEr}
                      selectedEdge={groupedEr ? summaryRelation : edge}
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
                      workspaceActions={explorerActions}
                      outlinePane={detailOutlinePane}
                      inline
                      onGuard={setGuard}
                    />
                  </div>
                ) : view === "dictionary" ? (
                  <>
                    <GridToolbar label="データ辞書の操作">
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
                    </GridToolbar>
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
                      description="選択範囲の名称を更新します。空欄は変更しません。"
                      rows={paste.rows}
                      pending={paste.pending}
                      onClose={paste.close}
                      restoreFocus={listGrid.restorePasteFocus}
                      onApply={() => void paste.apply()}
                      partialSave={
                        paste.rows && paste.rows.length > 1
                          ? {
                              unit: "行",
                              accepted: paste.allowPartial,
                              onChange: paste.setAllowPartial,
                            }
                          : undefined
                      }
                    />
                    {paste.status && (
                      <p role="status" className="text-sm wrap-anywhere">
                        {paste.status}
                        {paste.protectedItem !== undefined && (
                          <Link
                            className="ms-2 text-primary underline"
                            href={detailHref(paste.protectedItem)}
                          >
                            この設計の詳細を開く
                          </Link>
                        )}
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
                        <OrderedGridColumnSettings {...apiListLayout} />
                      </div>
                    )}
                    {(view !== "list" || Boolean(apiId)) && listBulkActions}
                    <GridBulkBar
                      count={0}
                      hideIdle
                      afterActions={
                        view === "list" && appliedCatalogFilters.length > 0
                          ? appliedCatalogFilters.map(({ key, label }) => (
                              <GridFilterChip
                                key={key}
                                label={label}
                                onClear={() => {
                                  resetListSelection();
                                  setBrowser(
                                    { [key]: "", page: "", table: "" },
                                    true,
                                  );
                                }}
                              />
                            ))
                          : undefined
                      }
                    />
                    <GridContextMenu
                      wrapGrid={withColumnMenu}
                      targetFrom={(element) => {
                        if (
                          element.closest(
                            "input,textarea,select,[role=dialog],[contenteditable]",
                          )
                        )
                          return;
                        const address = listGrid.getAddress(element);
                        if (address)
                          return {
                            address,
                            cell: element.closest<HTMLElement>(
                              "[data-grid-row]",
                            ),
                          };
                      }}
                      actions={({ address, cell }) => (
                        <>
                          <GridContextMenuItem
                            onSelect={() => {
                              const anchor = cell
                                ?.closest("tr")
                                ?.querySelector<HTMLAnchorElement>("a");
                              anchor?.click();
                            }}
                          >
                            詳細を開く
                          </GridContextMenuItem>
                          <GridContextMenuItem
                            onSelect={() => {
                              const text = listGrid.clipboardText(
                                address,
                                cell?.dataset.gridSelected === "true",
                              );
                              void navigator.clipboard
                                .writeText(text)
                                .catch(() =>
                                  toast.error("コピーできませんでした"),
                                );
                            }}
                          >
                            {cell?.dataset.gridSelected === "true"
                              ? "選択範囲をコピー"
                              : "セルをコピー"}
                          </GridContextMenuItem>
                          {canEdit && address.column === "title" && (
                            <GridContextMenuItem
                              afterClose
                              onSelect={() =>
                                cell
                                  ?.querySelector<HTMLButtonElement>(
                                    "[data-grid-edit]",
                                  )
                                  ?.click()
                              }
                            >
                              名称を変更
                            </GridContextMenuItem>
                          )}
                        </>
                      )}
                    >
                      <DesignResults
                        columnIds={["selection", ...listColumns]}
                        standardDensity={
                          view === "list" ? standardListDensity : undefined
                        }
                        footer={
                          canCreate &&
                          view === "list" && (
                            <DesignQuickAddRow
                              open={quickCreate}
                              columns={listColumns.length + 1}
                              label={createLabel}
                              triggerRef={quickTrigger}
                              onOpen={() => {
                                if (creation || batchCreate) return;
                                create.reset();
                                setQuickCreate(true);
                                requestAnimationFrame(() =>
                                  quickInput.current?.focus({
                                    preventScroll: true,
                                  }),
                                );
                              }}
                              onKeyDown={(event) => {
                                if (
                                  event.key !== "Escape" ||
                                  event.defaultPrevented ||
                                  creating.current ||
                                  create.isPending ||
                                  event.nativeEvent.isComposing
                                )
                                  return;
                                event.preventDefault();
                                if (
                                  name.trim() &&
                                  !window.confirm(
                                    "クイック登録の入力を破棄しますか？",
                                  )
                                )
                                  return;
                                setQuickCreate(false);
                                setName("");
                                requestAnimationFrame(() =>
                                  quickTrigger.current?.focus({
                                    preventScroll: true,
                                  }),
                                );
                              }}
                            >
                              <tr className="h-11">
                                <td
                                  colSpan={listColumns.length + 1}
                                  className="border-t px-1"
                                >
                                  <form
                                    className="sticky left-0 flex max-w-[min(26rem,70vw)] items-center gap-2"
                                    onSubmit={saveName}
                                  >
                                    <Input
                                      ref={quickInput}
                                      aria-label="クイック登録の名称"
                                      placeholder="名称"
                                      value={name}
                                      readOnly={create.isPending}
                                      required
                                      maxLength={200}
                                      onChange={(event) =>
                                        setName(event.target.value)
                                      }
                                      onKeyDown={(event) => {
                                        if (
                                          event.key === "Enter" &&
                                          (event.nativeEvent.isComposing ||
                                            event.keyCode === 229)
                                        )
                                          event.preventDefault();
                                      }}
                                    />
                                    <Button
                                      type="submit"
                                      size="sm"
                                      disabled={
                                        !name.trim() ||
                                        create.isPending ||
                                        Boolean(createUnconfirmed)
                                      }
                                    >
                                      追加
                                    </Button>
                                  </form>
                                  <div className="sticky left-0 max-w-[min(26rem,70vw)]">
                                    {create.isPending && (
                                      <MutationFeedback state="pending" />
                                    )}
                                    <FormApiError error={create.error} />
                                  </div>
                                  {createUnconfirmed && (
                                    <p role="status" className="text-xs">
                                      登録結果を一覧で確認してください。
                                    </p>
                                  )}
                                </td>
                              </tr>
                            </DesignQuickAddRow>
                          )
                        }
                        onMoveColumn={(from, to) => {
                          if (kind === "api") {
                            const first = apiListLayout.visible[from - 1];
                            const next = apiListLayout.visible[to - 1];
                            if (first && next)
                              apiListLayout.moveColumn(first, next);
                          } else {
                            const first = visibleDbColumns[from - 1];
                            const next = visibleDbColumns[to - 1];
                            if (first && next)
                              dbListLayout.moveColumn(first, next);
                          }
                        }}
                        canMoveColumn={(index) =>
                          kind === "api"
                            ? !!apiListLayout.columns.find(
                                ({ id }) =>
                                  id === apiListLayout.visible[index - 1],
                              )?.canMove
                            : !!dbListLayout.columns.find(
                                ({ id }) => id === visibleDbColumns[index - 1],
                              )?.canMove
                        }
                        resize={(index) => {
                          if (kind === "api") {
                            const column = apiListLayout.visible[index - 1];
                            if (!column) return;
                            return {
                              label: apiListColumnDefinitions[column].label,
                              onResize: (width) =>
                                apiListLayout.onWidth(column, width),
                              onPreview: (width) =>
                                apiListLayout.previewWidth(column, width),
                            };
                          }
                          const column = visibleDbColumns[index - 1];
                          if (!column) return;
                          return {
                            label: databaseListColumns[column].label,
                            onResize: (width) =>
                              dbListLayout.onWidth(column, width),
                            onPreview: (width) =>
                              dbListLayout.previewWidth(column, width),
                          };
                        }}
                        viewport={{
                          ...listGrid.viewport,
                          ref: measureListViewport,
                        }}
                        stretchColumn={
                          kind === "api"
                            ? 1 +
                              apiListLayout.visible.indexOf(
                                apiListLayout.visible.includes("path")
                                  ? "path"
                                  : "title",
                              )
                            : 1 + dbListLayout.visible.indexOf("title")
                        }
                        pinSelection
                        pinId={listPinId}
                        pinTitle={listPinTitle}
                        label={
                          kind === "api" ? "API一覧の表" : "テーブル一覧の表"
                        }
                        widths={
                          kind === "api"
                            ? [
                                listSelectionWidth,
                                ...apiListLayout.visible.map(
                                  (key) => apiListLayout.widths[key],
                                ),
                              ]
                            : [
                                listSelectionWidth,
                                ...visibleDbColumns.map(
                                  (key) => dbListLayout.widths[key],
                                ),
                              ]
                        }
                        sortedColumn={{
                          index: 1 + listColumns.indexOf("title"),
                          order: groupedList
                            ? "other"
                            : order === "ascending"
                              ? "ascending"
                              : "descending",
                        }}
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
                            ? apiListLayout.visible.map((key) =>
                                key === "title"
                                  ? sortTitle(
                                      apiListColumnDefinitions.title.label,
                                    )
                                  : apiListColumnDefinitions[key].label,
                              )
                            : visibleDbColumns.map((key) =>
                                key === "title"
                                  ? sortTitle(databaseListColumns.title.label)
                                  : databaseListColumns[key].label,
                              )),
                        ]}
                      >
                        {sorted.map((node, index) => {
                          const heading =
                            groupedList &&
                            (index === 0 ||
                              groupLabel(sorted[index - 1]) !==
                                groupLabel(node)) ? (
                              <tr className="bg-muted/60">
                                <th
                                  colSpan={listColumns.length + 1}
                                  className="border-b px-2 py-1 text-xs font-medium"
                                >
                                  {groupLabel(node)}
                                </th>
                              </tr>
                            ) : null;
                          const collectionName =
                            sets.find((item) => item.id === node.collection_id)
                              ?.name ?? "未所属";
                          const editableTitle =
                            canEdit && (kind === "api" || view === "list");
                          const pastedTitle =
                            editableTitle && paste.single?.id === node.id
                              ? paste.single
                              : undefined;
                          const titleCell = (
                            <div className="flex min-w-0 flex-wrap items-start gap-1">
                              {!pastedTitle && (
                                <Link
                                  href={detailHref(node.id)}
                                  prefetch={false}
                                  onNavigate={(event) =>
                                    rememberGrid(event, node.id)
                                  }
                                  className="min-w-0 flex-1 rounded-sm font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                                >
                                  <ResultText value={node.title} wide />
                                </Link>
                              )}
                              {editableTitle && (
                                <QuickTitle
                                  projectId={projectId}
                                  node={node}
                                  pasteEdit={pastedTitle}
                                  onPasteClose={paste.closeSingle}
                                  onSave={reflectSavedTitle}
                                  onTab={(backward) =>
                                    listGrid.moveFocusByTab(
                                      { id: node.id, column: "title" },
                                      backward,
                                    )
                                  }
                                />
                              )}
                            </div>
                          );
                          if (kind === "api") {
                            const apiCells = {
                              id: (
                                <DesignResultLink
                                  node={node}
                                  href={detailHref(node.id)}
                                  onNavigate={(event) =>
                                    rememberGrid(event, node.id)
                                  }
                                />
                              ),
                              title: titleCell,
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
                              groups: <ResultText value={groupLabel(node)} />,
                              status: (
                                <DesignStatusBadge status={node.status} />
                              ),
                            };
                            return (
                              <Fragment key={node.id}>
                                {heading}
                                <tr>
                                  {listCheckbox(node)}
                                  {apiListLayout.visible.map((key) => (
                                    <td
                                      key={key}
                                      {...listGrid.cell(
                                        node.id,
                                        key,
                                        key === "title"
                                          ? {
                                              editControl: "[data-grid-edit]",
                                              activateControl: "a",
                                            }
                                          : undefined,
                                      )}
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
                              </Fragment>
                            );
                          }
                          const cells = {
                            id: (
                              <DesignResultLink
                                node={node}
                                href={detailHref(node.id)}
                                onNavigate={(event) =>
                                  rememberGrid(event, node.id)
                                }
                              />
                            ),
                            title: titleCell,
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
                            groups: <ResultText value={groupLabel(node)} />,
                            columns: node.column_count ?? "—",
                            foreignKeys: node.foreign_key_count ?? "—",
                            logical: node.logical_relation_count ?? "—",
                            status: <DesignStatusBadge status={node.status} />,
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
                            <Fragment key={node.id}>
                              {heading}
                              <tr>
                                {listCheckbox(node)}
                                {visibleDbColumns.map((key) => (
                                  <td
                                    key={key}
                                    {...listGrid.cell(
                                      node.id,
                                      key,
                                      key === "title"
                                        ? {
                                            editControl: "[data-grid-edit]",
                                            activateControl: "a",
                                          }
                                        : undefined,
                                    )}
                                  >
                                    {cells[key]}
                                  </td>
                                ))}
                              </tr>
                            </Fragment>
                          );
                        })}
                      </DesignResults>
                    </GridContextMenu>
                    {!sorted.length && (
                      <p className="p-3 text-sm text-muted-foreground">
                        表示する設計はありません。
                      </p>
                    )}
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
    </DesignWorkspaceShell>
  );
  return (
    <div
      className={cn(
        "min-w-0",
        focusMode &&
          "fixed inset-0 z-40 flex min-h-0 flex-col bg-background p-2",
      )}
      onKeyDown={(event) => {
        if (
          focusMode &&
          !event.defaultPrevented &&
          !event.nativeEvent.isComposing &&
          event.key === "Escape" &&
          !newConnection &&
          event.target instanceof Element &&
          !event.target.closest(
            "input, textarea, select, [contenteditable], [role=dialog]",
          )
        ) {
          event.preventDefault();
          setMaximized(false);
        }
      }}
    >
      {workspace}
    </div>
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
  pasteEdit,
  onPasteClose,
  onSave,
  onTab,
}: {
  projectId: number;
  node: DesignNode;
  pasteEdit?: { after: string; version: number };
  onPasteClose: () => void;
  onSave: (row: SpecificationRead) => Promise<void>;
  onTab: (backward: boolean) => void;
}) {
  const [draft, setDraft] = useState<{ value: string; version: number }>();
  const edit =
    draft ??
    (pasteEdit && { value: pasteEdit.after, version: pasteEdit.version });
  const value = edit?.value ?? node.title;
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
    setDraft(undefined);
    if (pasteEdit) onPasteClose();
    setCheckedTitle(undefined);
    if (focus) requestAnimationFrame(focus);
  };
  const save = useMutation({
    mutationFn: async (returnFocus?: () => void) => {
      if (!edit) throw new Error("編集中の名称を取得できませんでした。");
      if (document.visibilityState === "visible") {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      }
      const saved = await saveDesignTitle(
        projectId,
        node.id,
        value.trim(),
        edit.version,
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
        setDraft({ value, version: latest.version });
      }
      save.reset();
    },
  });
  if (!edit) {
    return (
      <div className="relative min-w-0">
        <Button
          ref={trigger}
          type="button"
          variant="ghost"
          size="icon-sm"
          className="shrink-0"
          data-grid-edit=""
          aria-label={`${node.title}の名前を編集`}
          onClick={() => {
            save.reset();
            setDraft({ value: node.title, version: node.version });
          }}
        >
          <PencilIcon className="size-3.5 text-muted-foreground" aria-hidden />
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
      className={cn("relative py-1", pasteEdit && "w-full")}
      style={
        pasteEdit
          ? {
              maxInlineSize:
                "min(13rem, max(7rem, calc(100dvi - var(--design-list-fixed-offset, 0px) - 4rem)))",
            }
          : undefined
      }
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
        onChange={(event) =>
          setDraft({ value: event.target.value, version: edit.version })
        }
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
          if (pasteEdit) return;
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
      {pasteEdit && (
        <div className="mt-1 flex flex-wrap gap-1">
          <Button
            type="submit"
            size="sm"
            disabled={
              save.isPending ||
              check.isPending ||
              failure === "unknown" ||
              failure === "conflict"
            }
          >
            保存
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={save.isPending || check.isPending}
            onClick={() => close(focusTrigger)}
          >
            取消
          </Button>
        </div>
      )}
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
  model,
  groups,
  nodes,
  logical,
  canEdit,
  onSave,
  onMembershipSaved,
  onPlacement,
  onReference,
  onNewTarget,
  onStartConnection,
  edge,
  newConnection,
  onConnectionSaving,
  onConnectionDirty,
}: {
  detailHref: string;
  projectId: number;
  node: DesignNode;
  model?: string;
  groups: CollectionRead[];
  nodes: DesignNode[];
  logical: boolean;
  canEdit: boolean;
  onSave: () => Promise<void>;
  onMembershipSaved: () => Promise<void>;
  onPlacement?: () => void;
  onReference?: () => void;
  onNewTarget?: () => void;
  onStartConnection?: () => void;
  edge?: DesignEdge;
  newConnection?: { targetId?: number };
  onConnectionSaving: (saving: boolean) => void;
  onConnectionDirty: (dirty: boolean) => void;
}) {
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
  const connectionDirty =
    target !==
      ((edge?.target_id ?? newConnection?.targetId)?.toString() ?? "") ||
    name !== (edge?.name ?? "") ||
    physical !== undefined ||
    cardinality !== undefined ||
    optional !== undefined ||
    logicalDescription !== undefined;
  useEffect(() => {
    onConnectionDirty(connectionDirty);
    return () => onConnectionDirty(false);
  }, [connectionDirty, onConnectionDirty]);
  const search = useDeferredValue(targetSearch.trim());
  const screen = useQuery({
    queryKey: specificationKeys.detail(projectId, node.id),
    queryFn: () => readSpecification(projectId, node.id),
    enabled:
      node.kind === "database"
        ? Boolean(edge || connectionOpen)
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
      {(edge || newConnection) && (
        <p className="truncate font-mono text-xs" title={node.title}>
          {specificationCode(node)} · {node.title}
        </p>
      )}
      {node.kind === "database" && !edge && !newConnection && (
        <dl className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <dt className="text-muted-foreground">スキーマ</dt>
            <dd className="truncate font-mono" title={node.subtype}>
              {node.subtype || "未設定"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">DBモデル</dt>
            <dd className="truncate" title={model}>
              {model || "既定"}
            </dd>
          </div>
        </dl>
      )}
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
        {edge && (
          <Button asChild size="sm" variant="outline">
            <Link href={detailHref}>個別設計を開く</Link>
          </Button>
        )}
        {!edge && !newConnection && node.kind === "database" && (
          <p className="text-xs text-muted-foreground">
            カラム {node.column_count ?? 0}件 · 外部キー{" "}
            {node.foreign_key_count ?? 0}件 · 論理関連{" "}
            {node.logical_relation_count ?? 0}件
          </p>
        )}
        {canEdit && node.kind !== "api" && (edge || node.kind === "screen") && (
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
      {!edge && !newConnection && (
        <DiagramMemberships
          node={node}
          projectId={projectId}
          groups={groups}
          canEdit={canEdit}
          onSaved={onMembershipSaved}
        />
      )}
      {canEdit &&
        node.kind === "database" &&
        !edge &&
        !newConnection &&
        onStartConnection && (
          <Button
            size="sm"
            variant="outline"
            data-inspector-relation="add-connection"
            onClick={onStartConnection}
          >
            <PlusIcon />{" "}
            {dbLogical ? "論理リレーションを追加" : "外部キーを追加"}
          </Button>
        )}
      {canEdit &&
        node.kind !== "api" &&
        (node.kind === "screen" || edge || newConnection) && (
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
                  onChange={(event) =>
                    setLogicalDescription(event.target.value)
                  }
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
                  onChange={(event) =>
                    setMode(event.target.value as typeof mode)
                  }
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

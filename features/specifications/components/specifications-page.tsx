"use client";
import { selectClass, orderedGroups } from "./browser/browser-controls";
import {
  useDesignCreation,
  renderDesignCreationDialogsView,
} from "./browser/design-creation";
import { useCatalogGrid } from "./browser/catalog-grid";
import {
  renderCatalogActionsView,
  renderCatalogResultsView,
} from "./browser/catalog-results";
import {
  type DesignDetail,
  useDesignLocation,
  type DesignBrowserProps,
  useScreenHistory,
} from "./browser/design-location";
import { useDesignCatalog, useDiagramSave } from "./browser/design-catalog";
import {
  useDiagramSelection,
  renderDiagramToolbarView,
} from "./browser/diagram-inspector";
import { renderScreenPanelView } from "./browser/screen-panel";
import { renderDesignDictionaryView } from "./browser/catalog-views";

import {
  useDesignDeparture,
  useWorkspaceDeparture,
} from "./browser/use-design-departure";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRegisterProjectView } from "@/features/projects/components/joined/project-view-navigation";
import { useProject } from "@/features/projects/hooks/use-project";
import { useDeferredValue, useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon, XIcon, PanelLeftIcon, PlusIcon } from "lucide-react";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { cn } from "@/lib/utils";
import type {
  CollectionRead,
  CollectionInput,
  CollectionInputConfiguration,
  DatabaseConstraint,
  DatabaseRelationship,
  DesignEdge,
  DesignNode,
} from "@/lib/api/generated/model";
import { listLinks, readSpecification, updateSpecification } from "../lib/api";
import {
  kindLabels,
  relatedHref,
  specificationCode,
  specificationHref,
  specificationKeys,
  type Kind,
} from "../lib/specification";
import {
  createDesignCollection,
  designKey,
  readDesignDiagram,
  updateDesignCollection,
} from "../lib/workspace";
import { asObject, asString } from "../lib/openapi-schema";
import { designDetailHref } from "../lib/design-navigation";
import { SpecificationPage } from "./specification-page";
import { ApiSetSettings } from "./workspace/api-set-settings";
import { DiagramMemberships } from "./workspace/diagram-groups";
import { DesignCanvas } from "./workspace/design-canvas";
import { ConstraintDetails } from "./workspace/design-details";
import { DesignCollectionTree } from "./workspace/design-collection-tree";
import {
  useScreenPaneWidth,
  useScreenViewPreference,
} from "../lib/screen-view-preference";
import { DiagramWorkspacePane } from "./workspace/diagram-workspace-pane";
import {
  DesignExplorer,
  DesignWorkspaceHeader,
  DesignWorkspaceShell,
} from "./workspace/design-workspace-shell";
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
import { DesignStatusBadge } from "./workspace/design-status-badge";
import { DesignFormats, OpenApiImportPanel } from "./workspace/design-formats";

type View = "all" | Kind;

const designTabs = [
  ["all", "設計概要"],
  ["screen", kindLabels.screen],
  ["api", kindLabels.api],
  ["database", kindLabels.database],
] as const satisfies ReadonlyArray<readonly [View, string]>;

export function SpecificationsPage({ projectId }: { projectId: number }) {
  const { project } = useProject(projectId);
  return <SpecificationsWorkspace projectId={projectId} project={project} />;
}

export function SpecificationsWorkspace({
  projectId,
  project,
  detail,
}: {
  projectId: number;
  project: ReturnType<typeof useProject>["project"];
  detail?: DesignDetail;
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
          detail={detail}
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

function renderRelationshipInspectorView(
  catalog: ReturnType<typeof useDesignCatalog>,
  location: ReturnType<typeof useDesignLocation>,
  selection: ReturnType<typeof useDiagramSelection>,
  departure: ReturnType<typeof useDesignDeparture>,
  props: DesignBrowserProps,
  diagramSave: ReturnType<typeof useDiagramSave>,
) {
  const { graphAccessDenied, sets, groups, nodes, refresh, referenceIds } =
    catalog;
  const {
    view,
    detailHref,
    canEdit,
    logical,
    setPage,
    setQ,
    setSetId,
    setNamespace,
  } = location;
  const {
    tableInspectorEnabled,
    inspectorSize,
    inspectorTitle,
    edge,
    newConnection,
    active,
    inspectorScroll,
    restoreInspector,
    closeInspector,
    rememberTable,
    inspectorTab,
    setInspectorTab,
    edgesForInspector,
    relationSearch,
    setRelationSearch,
    relationDirection,
    setRelationDirection,
    relationList,
    inspectorEdges,
    edgeKey,
    openEdge,
    relationEnds,
    beginDatabaseConnection,
    setGroup,
  } = selection;
  const { projectId, kind } = props;
  const { verifyDiagramSave, place } = diagramSave;
  const inspector = !graphAccessDenied &&
    view === "diagram" &&
    tableInspectorEnabled && (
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
                  if (departure.allowInspector()) restoreInspector();
                }}
                disabled={departure.saving}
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
              disabled={departure.saving}
            >
              <XIcon />
            </Button>
          }
        >
          {active && !edge && !newConnection && (
            <>
              <div className="space-y-1">
                <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                  {specificationCode(active)} · 第{active.version}版 ·{" "}
                  <DesignStatusBadge status={active.status} />
                </p>
                <h3
                  className="text-sm font-semibold wrap-anywhere"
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
                    data-list-return={String(active.id)}
                    onNavigate={(event) => {
                      if (!departure.allowInspector()) {
                        event.preventDefault();
                        return;
                      }
                      rememberTable(String(active.id));
                    }}
                  >
                    テーブル詳細へ
                  </Link>
                </Button>
              </div>
              <Tabs
                value={inspectorTab}
                onValueChange={(value) => {
                  if (!departure.allowInspector()) return;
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
              onDirty={departure.reportReview}
              allowNavigate={departure.allowInspector}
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
                  onConnectionSaving={departure.reportSaving}
                  onConnectionDirty={departure.reportConnection}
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

  return { inspector } as const;
}

function useDesignExplorer(
  props: DesignBrowserProps,
  location: ReturnType<typeof useDesignLocation>,
  selection: ReturnType<typeof useDiagramSelection>,
  departure: ReturnType<typeof useDesignDeparture>,
  creationFlow: ReturnType<typeof useDesignCreation>,
  catalog: ReturnType<typeof useDesignCatalog>,
) {
  const { projectId, kind, workspaceGuardRef, onNavigate } = props;
  const {
    view,
    detailId,
    isScreen,
    apiId,
    setBrowser,
    tableId,
    canEdit,
    setSetId,
  } = location;
  const { select, clearNodes, clearRelation, reviewTargets, setGroup } =
    selection;
  const { allowCreateDeparture, cancelCreation, createButtons } = creationFlow;
  const { graphAccessDenied, graph, groups, refresh } = catalog;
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

  const [collectionEditor, setCollectionEditor] = useState<
    CollectionRead | "group" | "api_set" | "db_model" | null
  >(null);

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

  const compactExplorerOpen = explorerView === view;

  const selectFromExplorer = (value: number, multiple = false) => {
    if (!select(value, multiple) || multiple) return;
    const toggle = compactExplorerToggle.current;
    if (toggle?.getClientRects().length) {
      setExplorerView(undefined);
      toggle.focus();
    }
  };

  const allowWorkspaceDeparture = useWorkspaceDeparture(
    isScreen,
    workspaceGuardRef,
    departure.allowWorkspace,
    allowCreateDeparture,
  );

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
                !departure.allowInspector() ||
                !allowWorkspaceDeparture()
              )
                return;
              cancelCreation();

              setExplorerView(undefined);
              clearNodes();
              clearRelation();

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
                  explorerInput.current ??
                  explorerScrollArea.current?.querySelector<HTMLButtonElement>(
                    'button[aria-pressed="true"]',
                  )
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
          {createButtons}
        </>
      }
    />
  );

  function leaveFocusMode() {
    setMaximized(false);
  }
  function renderCollectionEditor() {
    return (
      <>
        {" "}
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
      </>
    );
  }
  function toggleFocusMode() {
    setMaximized((value) => !value);
  }
  return {
    hasExplorer,
    explorerId,
    explorerSize,
    left,
    compactExplorerOpen,
    explorerScrollArea,
    explorerScroll,
    setExplorerScroll,
    closeCompactExplorer,
    hasDetailPane,
    detailNavMode,
    setDetailNavMode,
    showOutlinePane,
    setDetailOutlineTarget,
    setCollectionEditor,
    setExplorerView,
    compactExplorerToggle,
    explorerInput,
    explorerQuery,
    setExplorerQuery,
    viewNavigation,
    allowWorkspaceDeparture,
    selectFromExplorer,
    focusMode,
    toggleFocusMode,
    header,
    renderCollectionEditor,
    explorerActions,
    detailOutlinePane,
    leaveFocusMode,
  } as const;
}

function buildExplorerTree(
  props: DesignBrowserProps,
  explorer: ReturnType<typeof useDesignExplorer>,
  catalog: ReturnType<typeof useDesignCatalog>,
  location: ReturnType<typeof useDesignLocation>,
  departure: ReturnType<typeof useDesignDeparture>,
  creationFlow: ReturnType<typeof useDesignCreation>,
  selection: ReturnType<typeof useDiagramSelection>,
  grid: ReturnType<typeof useCatalogGrid>,
) {
  const { kind, projectId, onNavigate } = props;
  const {
    hasExplorer,
    explorerId,
    explorerSize,
    left,
    compactExplorerOpen,
    explorerScrollArea,
    explorerScroll,
    setExplorerScroll,
    closeCompactExplorer,
    hasDetailPane,
    detailNavMode,
    setDetailNavMode,
    showOutlinePane,
    setDetailOutlineTarget,
    setCollectionEditor,
    setExplorerView,
    compactExplorerToggle,
    explorerInput,
    explorerQuery,
    setExplorerQuery,
    viewNavigation,
    allowWorkspaceDeparture,
    selectFromExplorer,
  } = explorer;
  const { graphAccessDenied, groups, sets, groupStatus } = catalog;
  const {
    canCreate,
    view,
    group,
    setPage,
    namespace,
    setNamespace,
    canEdit,
    setId,
    setSetId,
    apiSort,
    setBrowser,
    databaseSort,
    showEmptyGroups,
    schema,
    detailId,
    detailHref,
  } = location;
  const { allowCreateDeparture, router } = creationFlow;
  const { setGroup, clearNodes, selected } = selection;
  const { dictionaryNode } = grid;
  function renderTree() {
    if (kind === "screen") return null;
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
                      if (departure.allowInline() && allowCreateDeparture())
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
              view !== "output" && (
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
              )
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
                        clearNodes();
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
                        clearNodes();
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
                {groupStatus ?? (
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
                    detailHref={
                      detailId || view === "list" ? detailHref : undefined
                    }
                    onSelect={(value) => {
                      if (detailId || view === "list") {
                        if (!allowWorkspaceDeparture()) return;
                        router.push(detailHref(value));
                        return;
                      }
                      selectFromExplorer(value);
                    }}
                    onScope={(id) => {
                      if (detailId) {
                        if (!departure.allowInline()) return;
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
                )}
              </>
            )}
          </DesignExplorer>
        </div>
      </DiagramWorkspacePane>
    );
    return explorer;
  }
  return { renderTree } as const;
}

function renderDatabaseDiagramView(
  location: ReturnType<typeof useDesignLocation>,
  selection: ReturnType<typeof useDiagramSelection>,
  props: DesignBrowserProps,
  diagramToolbar: ReturnType<typeof renderDiagramToolbarView>,
  inspectorView: ReturnType<typeof renderRelationshipInspectorView>,
  explorer: ReturnType<typeof useDesignExplorer>,
  departure: ReturnType<typeof useDesignDeparture>,
  diagramSave: ReturnType<typeof useDiagramSave>,
  creationFlow: ReturnType<typeof useDesignCreation>,
  catalog: ReturnType<typeof useDesignCatalog>,
) {
  const {
    group,
    setId,
    namespace,
    page,
    detailHref,
    setBrowser,
    canEdit,
    canCreate,
    logical,
  } = location;
  const {
    groupedEr,
    erSummary,
    visibleEdges,
    useNearby,
    registerErViewport,
    selected,
    openErGroup,
    select,
    setSummaryRelation,
    openEdge,
    newConnection,
    clearNodes,
    clearEdge,
    beginDatabaseConnection,
    summaryRelation,
    edge,
  } = selection;
  const { projectId } = props;
  const { visibleErNodes, erControls } = diagramToolbar;
  const { inspector } = inspectorView;
  const { focusMode, toggleFocusMode } = explorer;
  const { place, diagramSaveNotice, routeSave } = diagramSave;
  const { startAt } = creationFlow;
  const { referenceIds, graph } = catalog;
  function renderDiagram() {
    return (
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
            onToggle: () => toggleFocusMode(),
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
                    if (!departure.allowInspector()) return;
                    clearNodes();
                    clearEdge();
                    setBrowser({ table: "", scope: "" });
                  }
          }
          onConnect={
            canEdit && !groupedEr
              ? (sourceId, targetId) => {
                  if (select(sourceId)) beginDatabaseConnection(targetId);
                }
              : undefined
          }
          onPlace={(positions) => place.mutateAsync(positions)}
          saveNotice={diagramSaveNotice}
          onAdd={canCreate ? startAt : undefined}
          referenceIds={groupedEr ? new Set<number>() : referenceIds}
          logical={logical}
          busy={place.isPending || departure.saving || routeSave.isPending}
          canEdit={canEdit && !groupedEr}
          selectedEdge={groupedEr ? summaryRelation : edge}
        />
        {graph.data?.has_more_references && (
          <p role="status" className="p-2 text-sm text-muted-foreground">
            参照先が200件を超えています。グループや検索条件を変更すると接続を絞り込めます。
          </p>
        )}
      </>
    );
  }
  return { renderDiagram } as const;
}

function renderDesignOutputView(
  props: DesignBrowserProps,
  location: ReturnType<typeof useDesignLocation>,
  catalog: ReturnType<typeof useDesignCatalog>,
  explorer: ReturnType<typeof useDesignExplorer>,
) {
  const { kind, projectId } = props;
  const { setId, setSetId, canEdit } = location;
  const { sets, selectedSet, refresh } = catalog;
  const { setCollectionEditor } = explorer;
  function renderOutput() {
    if (kind === "screen") return null;
    return (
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
            onRefresh={refresh}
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
    );
  }
  return { renderOutput } as const;
}

function DesignBrowser(props: DesignBrowserProps) {
  const location = useDesignLocation(props);
  const historyView = useScreenHistory(location, props);
  const catalog = useDesignCatalog(props, location, historyView);
  const diagramSave = useDiagramSave(props, location, historyView, catalog);
  const departure = useDesignDeparture(props.kind === "screen");
  const selection = useDiagramSelection(props, location, catalog, departure);
  const inspectorView = renderRelationshipInspectorView(
    catalog,
    location,
    selection,
    departure,
    props,
    diagramSave,
  );
  const diagramToolbar = renderDiagramToolbarView(
    selection,
    catalog,
    location,
    departure,
  );
  const creationFlow = useDesignCreation(
    location,
    props,
    selection,
    catalog,
    departure,
  );
  const creationDialogs = renderDesignCreationDialogsView(
    props,
    creationFlow,
    location,
    catalog,
    departure,
  );
  const screenPanel = renderScreenPanelView(
    location,
    historyView,
    props,
    departure,
    creationFlow,
    catalog,
    diagramSave,
  );
  const grid = useCatalogGrid(
    props,
    location,
    catalog,
    creationFlow,
    departure,
  );
  const listActions = renderCatalogActionsView(grid, location, props, catalog);
  const results = renderCatalogResultsView(
    props,
    grid,
    location,
    catalog,
    listActions,
    creationFlow,
  );
  const explorer = useDesignExplorer(
    props,
    location,
    selection,
    departure,
    creationFlow,
    catalog,
  );
  const tree = buildExplorerTree(
    props,
    explorer,
    catalog,
    location,
    departure,
    creationFlow,
    selection,
    grid,
  );
  const diagramBody = renderDatabaseDiagramView(
    location,
    selection,
    props,
    diagramToolbar,
    inspectorView,
    explorer,
    departure,
    diagramSave,
    creationFlow,
    catalog,
  );
  const dictionary = renderDesignDictionaryView(location, grid, catalog, props);
  const formatPanel = renderDesignOutputView(
    props,
    location,
    catalog,
    explorer,
  );
  const { kind, projectId, detail } = props;
  const { renderScreen } = screenPanel;
  const {
    view,
    dictionaryAll,
    apiId,
    detailId,
    pageSize,
    page,
    setPage,
    browserParams,
    group,
    setId,
    namespace,
    q,
    state,
    setBrowser,
  } = location;
  const { graphAccessDenied, graph, matches, collections } = catalog;
  const { resetListSelection } = grid;
  const { clearNodes, clearEdge, newConnection } = selection;
  const { renderTree } = tree;
  const {
    header,
    focusMode,
    renderCollectionEditor,
    explorerActions,
    detailOutlinePane,
    leaveFocusMode,
  } = explorer;
  const { inspector } = inspectorView;
  const { overlay } = creationDialogs;
  const { lastCreated, creation, quickCreate, create } = creationFlow;
  const { place } = diagramSave;
  const { renderOutput } = formatPanel;
  const { renderListActions } = listActions;
  const { dictionaryScope, renderDictionary } = dictionary;
  const { renderDiagram } = diagramBody;
  const { renderResults } = results;

  if (kind === "screen") {
    return renderScreen();
  }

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
              clearNodes();
              clearEdge();
              setPage(value);
            }}
          />
        )}
      </div>
    );
  const workspace = (
    <DesignWorkspaceShell
      label={kind === "api" ? "API設計ワークスペース" : "DB設計ワークスペース"}
      explorer={renderTree()}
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
        {renderCollectionEditor()}

        {detail?.id ? (
          <SpecificationPage
            projectId={projectId}
            id={detail?.id}
            routeRole={detail.role}
            workspaceActions={explorerActions}
            outlinePane={detailOutlinePane}
            onGuard={departure.registerInline}
          />
        ) : view === "output" ? (
          renderOutput()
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
                      clearNodes();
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
                {renderListActions()}

                {dictionaryScope()}

                {graph.isPending ? (
                  <p className="p-4" role="status">
                    設計を読み込み中…
                  </p>
                ) : view === "diagram" && kind !== "api" ? (
                  renderDiagram()
                ) : kind === "api" && apiId ? (
                  <div className="min-w-0 p-2">
                    <SpecificationPage
                      projectId={projectId}
                      id={apiId}
                      workspaceActions={explorerActions}
                      outlinePane={detailOutlinePane}
                      inline
                      onGuard={departure.registerInline}
                    />
                  </div>
                ) : view === "dictionary" ? (
                  renderDictionary()
                ) : (
                  renderResults()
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
          leaveFocusMode();
        }
      }}
    >
      {workspace}
    </div>
  );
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

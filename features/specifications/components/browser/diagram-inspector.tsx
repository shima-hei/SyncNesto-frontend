import { selectClass } from "./browser-controls";

import {
  type DesignBrowserProps,
  type useDesignLocation,
} from "./design-location";
import { type useDesignCatalog } from "./design-catalog";

import { useDesignDeparture } from "./use-design-departure";
import { useListReturnFocus } from "@/hooks/use-list-return-focus";
import { useCallback, useRef, useState } from "react";
import { PanelRightIcon, ListFilterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { DesignEdge } from "@/lib/api/generated/model";
import { groupOverview } from "../../lib/screen-graph";
import { useScreenPaneWidth } from "../../lib/screen-view-preference";

export function useDiagramSelection(
  props: DesignBrowserProps,
  location: ReturnType<typeof useDesignLocation>,
  catalog: ReturnType<typeof useDesignCatalog>,
  departure: ReturnType<typeof useDesignDeparture>,
) {
  const { kind, projectId, onNavigate } = props;
  const {
    tableId,
    view,
    detailId,
    apiId,
    hops,
    direction,
    neighborhood,
    group,
    browserParams,
    setBrowser,
  } = location;
  const {
    nodes,
    edgeList,
    diagram,
    groups,
    graphAccessDenied,
    graph,
    matches,
  } = catalog;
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

  const [relationSearch, setRelationSearch] = useState("");
  const [relationDirection, setRelationDirection] = useState("all");

  const [right, setRight] = useState(
    kind === "database" && view === "diagram" && !detailId && Boolean(tableId),
  );

  const inspectorSize = useScreenPaneWidth(
    projectId,
    `inspector-width:${kind}`,
    300,
  );

  const id =
    kind === "api" ? apiId : selected.size === 1 ? [...selected][0] : undefined;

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
    if (!departure.allowInspector()) return;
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
    if (!departure.allowInspector()) return;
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
    if (!departure.allowInspector()) return;
    setNewConnection(undefined);
    setRight(false);
    focusDiagramOrigin(inspectorEnter.current);
  }

  const select = (value: number, multiple = false) => {
    if (kind === "api") {
      if (apiId !== value) {
        if (!departure.allowInline()) return false;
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
    if (!departure.allowInspector()) return false;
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

  const tableInspectorEnabled = right && !groupedEr && kind === "database";
  const rememberTable = useListReturnFocus(
    inspectorScroll,
    `table-inspector:${projectId}`,
    view === "diagram" &&
      tableInspectorEnabled &&
      !graphAccessDenied &&
      !!active &&
      !edge &&
      !newConnection &&
      !graph.isFetching,
  );

  const reviewTargets = matches.filter(
    (design) => selected.has(design.id) && design.status !== "approved",
  );

  function clearNodes() {
    setSelected(new Set());
  }
  function clearEdge() {
    setEdge(undefined);
  }
  function clearRelation() {
    setEdge(undefined);
    setNewConnection(undefined);
  }
  function toggleInspector() {
    if (right) closeInspector();
    else setRight(true);
  }
  return {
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
    erSummary,
    useNearby,
    relatedIds,
    visibleEdges,
    groupedEr,
    summaryRelation,
    clearRelation,
    clearEdge,
    rootId,
    setSummaryRelation,
    clearNodes,
    right,
    toggleInspector,
    select,
    reviewTargets,
    selected,
    registerErViewport,
    openErGroup,
  } as const;
}

export function renderDiagramToolbarView(
  selection: ReturnType<typeof useDiagramSelection>,
  catalog: ReturnType<typeof useDesignCatalog>,
  location: ReturnType<typeof useDesignLocation>,
  departure: ReturnType<typeof useDesignDeparture>,
) {
  const {
    erSummary,
    useNearby,
    relatedIds,
    visibleEdges,
    groupedEr,
    summaryRelation,
    clearRelation,
    clearEdge,
    rootId,
    setSummaryRelation,
    clearNodes,
    right,
    toggleInspector,
  } = selection;
  const { diagram, graph, nodes, edgeList } = catalog;
  const { logical, setBrowser, neighborhood, direction, hops } = location;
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
              disabled={departure.saving}
              onChange={(event) => {
                if (!departure.allowInspector()) return;
                setBrowser({
                  links: event.target.value === "logical" ? "logical" : "",
                });
                clearRelation();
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
                if (!departure.allowInspector()) return;
                setBrowser({
                  scope: event.target.value === "nearby" ? "nearby" : "",
                });
                clearEdge();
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
                  if (!departure.allowInspector()) return;
                  setBrowser({
                    direction:
                      event.target.value === "both" ? "" : event.target.value,
                  });
                  clearEdge();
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
                  if (!departure.allowInspector()) return;
                  setBrowser({
                    hops: event.target.value === "2" ? "2" : "",
                  });
                  clearEdge();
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
              if (!departure.allowInspector()) return;
              setSummaryRelation(undefined);
              clearNodes();
              clearRelation();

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
        onClick={() => toggleInspector()}
      >
        <PanelRightIcon />
      </Button>
    ),
  };

  return { visibleErNodes, erControls } as const;
}

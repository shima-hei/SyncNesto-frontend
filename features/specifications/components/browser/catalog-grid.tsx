import { type useDesignCreation } from "./design-creation";

import {
  type DesignBrowserProps,
  type useDesignLocation,
} from "./design-location";
import { type useDesignCatalog } from "./design-catalog";

import { saveDesignTitle } from "./catalog-title";
import { useDesignDeparture } from "./use-design-departure";
import { GridColumnContextMenu } from "@/components/shared/grids/grid-column-context-menu";
import { useGridViewportWidth } from "@/hooks/use-grid-viewport-width";
import { useEffect, useRef, type ReactElement } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { useGridTitlePaste } from "@/components/shared/grids/use-grid-title-paste";
import { useGridRowSelection } from "@/components/shared/grids/use-grid-row-selection";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format/date";
import type { DesignNode, SpecificationRead } from "@/lib/api/generated/model";
import {
  specificationCode,
  specificationKeys,
  statusLabels,
} from "../../lib/specification";
import {
  implementationFilterLabels,
  implementationLabel,
} from "../../lib/implementation-status";
import { designKey } from "../../lib/workspace";
import { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";
import { dictionaryColumnDefinitions } from "../workspace/design-results";
import { toast } from "sonner";
import {
  useDesignListReturnKey,
  rememberDesignList,
  takeDesignListReturn,
} from "../../lib/design-list-return";
import { useGridDensity } from "@/components/shared/grids/grid-density";
import { useTableGrid } from "@/components/shared/grids/use-table-grid";

export const databaseListColumns = {
  id: { label: "ID", width: 112, required: true },
  title: { label: "論理名", width: 226, required: true },
  implementation: { label: "実装状態", width: 104, required: false },
  physical: { label: "物理名", width: 230, required: false },
  schema: { label: "スキーマ", width: 110, required: false },
  model: { label: "DBモデル", width: 180, required: false },
  groups: { label: "機能グループ", width: 150 },
  columns: { label: "カラム", width: 82, required: false },
  foreignKeys: { label: "外部キー", width: 94, required: false },
  logical: { label: "論理関連", width: 94, required: false },
  status: { label: "レビュー状態", width: 112, required: false },
  updated: { label: "更新日時", width: 146, required: false },
} as const;

export const apiListColumnDefinitions = {
  id: { label: "ID", width: 112, required: true },
  title: { label: "API名", width: 245, required: true },
  implementation: { label: "実装状態", width: 104 },
  method: { label: "メソッド", width: 88 },
  path: { label: "パス", width: 260 },
  collection: { label: "仕様セット", width: 180 },
  groups: { label: "機能グループ", width: 150 },
  status: { label: "レビュー状態", width: 112 },
} as const;

export function useCatalogGrid(
  props: DesignBrowserProps,
  location: ReturnType<typeof useDesignLocation>,
  catalog: ReturnType<typeof useDesignCatalog>,
  creationFlow: ReturnType<typeof useDesignCreation>,
  departure: ReturnType<typeof useDesignDeparture>,
) {
  const { projectId, kind } = props;
  const {
    view,
    search,
    state,
    implementation,
    browserParams,
    order,
    group,
    setId,
    schema,
    page,
    canEdit,
    detailId,
    apiId,
    setOrder,
    tableId,
    q,
    namespace,
  } = location;
  const { cache, graphKey, graph, groups, matches, sets, selectedSet } =
    catalog;
  const { allowCreateDeparture } = creationFlow;
  const {
    width: listViewportWidth,
    elementRef: listScrollRegion,
    measureRef: measureListViewport,
  } = useGridViewportWidth();
  const listSelectionWidth = 40;
  const available = listViewportWidth - listSelectionWidth;
  const dbListLayout = useOrderedGridColumns<keyof typeof databaseListColumns>(
    projectId,
    "db-table-columns",
    databaseListColumns,
    "id",
    "title",
    { fill: { available, candidates: ["title"] } },
  );
  const apiListLayout = useOrderedGridColumns<
    keyof typeof apiListColumnDefinitions
  >(projectId, "api-list-columns", apiListColumnDefinitions, "id", "title", {
    fill: { available, candidates: ["path", "title"] },
  });
  const { width: dictionaryWidth, measureRef: measureDictionary } =
    useGridViewportWidth();
  const dictionaryLayout = useOrderedGridColumns<
    keyof typeof dictionaryColumnDefinitions
  >(
    projectId,
    "db-dictionary-columns",
    dictionaryColumnDefinitions,
    null,
    "physical",
    { fill: { available: dictionaryWidth, candidates: ["description"] } },
  );

  const visibleDbColumns = dbListLayout.visible;

  const [standardDensity, setDensity] = useGridDensity(
    projectId,
    view === "dictionary" ? "db-dictionary" : `design-${kind}-list`,
  );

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
      implementation: implementationLabel(node.implementation_status),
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
    implementation,
    page,
    search,
    order,
  ];
  const listReturnScope = JSON.stringify(listScope);
  const listSelectionKey = JSON.stringify([
    projectId,
    ...listScope,
    listIds,
    listColumns,
  ]);
  const paste = useGridTitlePaste({
    projectId,
    rows: listIds,
    columns: listColumns,
    scope: listSelectionKey,
    comparisonScope: listReturnScope,
    canUpdate: canEdit && !graph.isError && !graph.isPlaceholderData,
    getItem: (id) => (canEdit ? listNodes.get(id) : undefined),
    maxLength: 200,
    save: ({ id, after, version }) =>
      saveDesignTitle(projectId, id, after, version),
    reconcile: reflectSavedTitles,
    label: (id) => specificationCode({ id, kind }),
    titleLabel: kind === "api" ? "API名" : "論理名",
  });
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

  const returnStateKey = useDesignListReturnKey(projectId, kind);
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
    if (!allowCreateDeparture() || !departure.allowBatch()) {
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
      className="px-0"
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
    {
      key: "implementation",
      label: implementation ? implementationFilterLabels[implementation] : "",
    },
  ].filter((filter) => filter.label);

  return {
    rowsSelected,
    listNodes,
    listCopyRows,
    resetListSelection,
    groupedList,
    apiListLayout,
    listPinningLimited,
    dbListLayout,
    standardDensity,
    setDensity,
    listIds,
    paste,
    listGrid,
    appliedCatalogFilters,
    withColumnMenu,
    columnLabels,
    listColumns,
    visibleDbColumns,
    measureListViewport,
    listPinId,
    listPinTitle,
    listSelectionWidth,
    sortTitle,
    sorted,
    groupLabel,
    rememberGrid,
    reflectSavedTitle,
    listCheckbox,
    dictionaryNode,
    dictionaryLayout,
    measureDictionary,
  } as const;
}

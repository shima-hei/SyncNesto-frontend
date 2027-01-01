import { selectClass, orderedGroups } from "./browser-controls";
import { type useDesignCreation } from "./design-creation";
import {
  type useCatalogGrid,
  apiListColumnDefinitions,
  databaseListColumns,
} from "./catalog-grid";
import {
  type useDesignLocation,
  type DesignBrowserProps,
} from "./design-location";
import { type useDesignCatalog } from "./design-catalog";

import { saveDesignTitle } from "./catalog-title";
import Link from "next/link";
import { GridContextMenuItem } from "@/components/shared/grids/grid-context-menu";
import { GridCellContextMenu } from "@/components/shared/grids/grid-cell-context-menu";
import { Fragment } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EllipsisIcon } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { GridTitleEditor } from "@/components/shared/grids/grid-title-editor";
import { GridChangeComparison } from "@/components/shared/grids/grid-change-comparison";
import { GridPastePreview } from "@/components/shared/grids/grid-paste-preview";
import { GridBulkBar } from "@/components/shared/grids/grid-bulk-bar";
import { TableCopyButton } from "@/components/shared/tables/table-copy-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateTime } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { readSpecification } from "../../lib/api";
import { statusLabels } from "../../lib/specification";
import { OrderedGridColumnSettings } from "@/components/shared/grids/ordered-grid-column-settings";
import {
  DesignResultLink,
  DesignResults,
  ResultText,
} from "../workspace/design-results";
import { GridSelectionToolbar } from "@/components/shared/grids/grid-toolbar";
import { GridDensityButton } from "@/components/shared/grids/grid-density";
import {
  GridFilterChip,
  GridFilterPanel,
} from "@/components/shared/grids/grid-filter-panel";
import { DesignBulkGroups } from "../workspace/design-bulk-groups";
import { DesignStatusBadge } from "../workspace/design-status-badge";
import {
  DesignImplementationBadge,
  DesignImplementationMenu,
} from "../workspace/design-implementation-status";
import { implementationFilterLabels } from "../../lib/implementation-status";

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

export function renderCatalogActionsView(
  grid: ReturnType<typeof useCatalogGrid>,
  location: ReturnType<typeof useDesignLocation>,
  props: DesignBrowserProps,
  catalog: ReturnType<typeof useDesignCatalog>,
) {
  const {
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
  } = grid;
  const {
    canEdit,
    q,
    finishSearch,
    setQ,
    view,
    apiId,
    group,
    setId,
    namespace,
    state,
    implementation,
    setBrowser,
  } = location;
  const { projectId, kind } = props;
  const { groups, refresh, sets } = catalog;
  const listBulkActions = (
    <GridBulkBar
      count={rowsSelected.selected.length}
      hideIdle
      persistentAction={
        canEdit ? (
          <>
            <DesignBulkGroups
              projectId={projectId}
              rows={rowsSelected.selected.flatMap(
                (id) => listNodes.get(id) ?? [],
              )}
              groups={groups}
              refresh={refresh}
            />
            {rowsSelected.selected.length > 0 && (
              <DesignImplementationMenu
                bulk="outline"
                projectId={projectId}
                ids={rowsSelected.selected}
              />
            )}
          </>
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
      onBlur={finishSearch}

      onChange={(event) => {
        resetListSelection();
        setQ(event.target.value);
      }}
    />
  );

  function renderListActions() {
    return (
      <>
        {" "}
        {view === "list" && !apiId && (
          <GridSelectionToolbar
            selected={rowsSelected.selected.length > 0}
            search={
              <>
                <div className="min-w-0 flex-1">{searchInput}</div>
                <GridFilterPanel
                  count={
                    [group, setId, namespace, state, implementation].filter(
                      Boolean,
                    ).length
                  }
                  value={{
                    group,
                    set: setId,
                    namespace,
                    state,
                    implementation: implementation as string,
                  }}
                  initial={{
                    group: "",
                    set: "",
                    namespace: "",
                    state: "",
                    implementation: "",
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
                          {orderedGroups(groups).map(({ item, depth }) => (
                            <option key={item.id} value={item.id}>
                              {`　`.repeat(depth)}
                              {item.name}
                            </option>
                          ))}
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
                          {Object.entries(statusLabels).map(([id, label]) => (
                            <option key={id} value={id}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-1 text-xs">
                        実装状態
                        <select
                          className={selectClass}
                          value={current.implementation}
                          onChange={(event) =>
                            update({
                              ...current,
                              implementation: event.target.value,
                            })
                          }
                        >
                          <option value="">すべて</option>
                          {Object.entries(implementationFilterLabels).map(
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
              standard={standardDensity}
              onChange={setDensity}
            />
            <TableCopyButton
              count={listIds.length}
              getRows={() => listCopyRows(listIds)}
              trigger={DesignListCopyMenu}
            />
          </GridSelectionToolbar>
        )}
      </>
    );
  }
  return { listBulkActions, renderListActions } as const;
}

export function renderCatalogResultsView(
  props: DesignBrowserProps,
  grid: ReturnType<typeof useCatalogGrid>,
  location: ReturnType<typeof useDesignLocation>,
  catalog: ReturnType<typeof useDesignCatalog>,
  listActions: ReturnType<typeof renderCatalogActionsView>,
  creationFlow: ReturnType<typeof useDesignCreation>,
) {
  const { kind, projectId } = props;
  const {
    paste,
    listGrid,
    apiListLayout,
    appliedCatalogFilters,
    resetListSelection,
    withColumnMenu,
    columnLabels,
    listColumns,
    standardDensity,
    visibleDbColumns,
    dbListLayout,
    measureListViewport,
    listPinId,
    listPinTitle,
    listSelectionWidth,
    groupedList,
    listIds,
    rowsSelected,
    sortTitle,
    sorted,
    groupLabel,
    rememberGrid,
    reflectSavedTitle,
    listCheckbox,
  } = grid;
  const { detailHref, view, apiId, setBrowser, canEdit, order } = location;
  const { graph, sets } = catalog;
  const { listBulkActions } = listActions;
  const { quickAddRow } = creationFlow;
  function renderResults() {
    if (kind === "screen") return null;
    return (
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
        {paste.comparison && (
          <GridChangeComparison comparison={paste.comparison} />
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
                      setBrowser({ [key]: "", page: "", table: "" }, true);
                    }}
                  />
                ))
              : undefined
          }
        />
        <GridCellContextMenu
          wrapGrid={withColumnMenu}
          grid={listGrid}
          columnLabel={(_, index) => columnLabels[index]}
          beforeCopy={({ cell }) => (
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
            </>
          )}
          afterCopy={({ address, cell }) => (
            <>
              {canEdit && address.column === "title" && (
                <GridContextMenuItem
                  afterClose
                  onSelect={() =>
                    cell
                      ?.querySelector<HTMLButtonElement>("[data-grid-edit]")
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
            standardDensity={view === "list" ? standardDensity : undefined}
            footer={quickAddRow(listColumns.length)}
            onMoveColumn={(from, to) => {
              if (kind === "api") {
                const first = apiListLayout.visible[from - 1];
                const next = apiListLayout.visible[to - 1];
                if (first && next) apiListLayout.moveColumn(first, next);
              } else {
                const first = visibleDbColumns[from - 1];
                const next = visibleDbColumns[to - 1];
                if (first && next) dbListLayout.moveColumn(first, next);
              }
            }}
            canMoveColumn={(index) =>
              kind === "api"
                ? !!apiListLayout.columns.find(
                    ({ id }) => id === apiListLayout.visible[index - 1],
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
                  onResize: (width) => apiListLayout.onWidth(column, width),
                  onPreview: (width) =>
                    apiListLayout.previewWidth(column, width),
                };
              }
              const column = visibleDbColumns[index - 1];
              if (!column) return;
              return {
                label: databaseListColumns[column].label,
                onResize: (width) => dbListLayout.onWidth(column, width),
                onPreview: (width) => dbListLayout.previewWidth(column, width),
              };
            }}
            viewport={{
              ...listGrid.viewport,
              ref: measureListViewport,
            }}
            pinSelection
            pinId={listPinId}
            pinTitle={listPinTitle}
            label={kind === "api" ? "API一覧の表" : "テーブル一覧の表"}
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
                    ...visibleDbColumns.map((key) => dbListLayout.widths[key]),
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
                      ? sortTitle(apiListColumnDefinitions.title.label)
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
                  groupLabel(sorted[index - 1]) !== groupLabel(node)) ? (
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
                sets.find((item) => item.id === node.collection_id)?.name ??
                "未所属";
              const editableTitle =
                canEdit && (kind === "api" || view === "list");
              const pastedTitle =
                editableTitle && paste.single?.id === node.id
                  ? paste.single
                  : undefined;
              const titleCell = (
                <div className="flex min-w-0 flex-wrap items-center gap-1">
                  {!pastedTitle && (
                    <Link
                      href={detailHref(node.id)}
                      prefetch={false}
                      onNavigate={(event) => rememberGrid(event, node.id)}
                      className="min-w-0 flex-1 rounded-sm font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <ResultText value={node.title} wide />
                    </Link>
                  )}
                  {editableTitle && (
                    <GridTitleEditor
                      maxLength={200}
                      saveTitle={(title, version) =>
                        saveDesignTitle(projectId, node.id, title, version)
                      }
                      readTitle={() => readSpecification(projectId, node.id)}
                      node={{ ...node, project_id: projectId }}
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
                      onNavigate={(event) => rememberGrid(event, node.id)}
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
                  status: <DesignStatusBadge status={node.status} />,
                  implementation: (
                    <DesignImplementationBadge
                      status={node.implementation_status}
                    />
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
                    onNavigate={(event) => rememberGrid(event, node.id)}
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
                implementation: (
                  <DesignImplementationBadge
                    status={node.implementation_status}
                  />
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
        </GridCellContextMenu>
        {!sorted.length && (
          <p className="p-3 text-sm text-muted-foreground">
            表示する設計はありません。
          </p>
        )}
      </>
    );
  }
  return renderResults;
}

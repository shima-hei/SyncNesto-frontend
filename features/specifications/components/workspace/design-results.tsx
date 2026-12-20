import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRightIcon, GripVerticalIcon } from "lucide-react";
import { GridCellContextMenu } from "@/components/shared/grids/grid-cell-context-menu";
import { GridColumnContextMenu } from "@/components/shared/grids/grid-column-context-menu";
import { useGridViewportWidth } from "@/hooks/use-grid-viewport-width";
import { useListReturnFocus } from "@/hooks/use-list-return-focus";
import type { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";
import { useGridColumnDrag } from "@/components/shared/grids/use-grid-column-drag";
import {
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useTableGrid } from "@/components/shared/grids/use-table-grid";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { TableCopyButton } from "@/components/shared/tables/table-copy-button";
import type { DatabaseColumn, DesignNode } from "@/lib/api/generated/model";
import { formatDateTime } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";
import { DesignListGrid } from "./design-list-grid";
import {
  databaseColumnKeys,
  databaseColumnType,
} from "../../lib/database-definition";
import { readSpecification } from "../../lib/api";
import {
  specificationCode,
  specificationKeys,
  statusLabels,
} from "../../lib/specification";

export function DesignResults({
  label,
  headers,
  columnIds,
  sortedColumn,
  widths,
  stretchColumn,
  resize,
  canMoveColumn,
  onMoveColumn,
  pinSelection = false,
  pinId = false,
  pinTitle = false,
  standardDensity = true,
  copy,
  viewport,
  footer,
  children,
}: {
  label: string;
  headers: ReactNode[];
  columnIds?: readonly string[];
  sortedColumn?: { index: number; order: "ascending" | "descending" | "other" };
  widths?: number[];
  stretchColumn?: number;
  resize?: (index: number) =>
    | {
        label: string;
        onResize: (width: number) => void;
        onPreview: (width?: number) => void;
      }
    | undefined;
  canMoveColumn?: (index: number) => boolean;
  onMoveColumn?: (from: number, to: number) => void;
  pinSelection?: boolean;
  pinId?: boolean;
  pinTitle?: boolean;
  standardDensity?: boolean;
  copy?: ComponentProps<typeof TableCopyButton>;
  viewport?: ComponentProps<"div">;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const orderDrag = useGridColumnDrag<number>((from, to) =>
    onMoveColumn?.(from, to),
  );
  const selectionWidth = pinSelection ? (widths?.[0] ?? 0) : 0;
  const titleOffset = selectionWidth + (pinId ? (widths?.[1] ?? 0) : 0);
  const fixedOffset = titleOffset + (pinTitle ? (widths?.[2] ?? 0) : 0);
  const tableWidth = widths?.reduce((sum, width) => sum + width, 0);
  return (
    <>
      {copy && (
        <div className="flex justify-end border-b px-2 py-1">
          <TableCopyButton {...copy} />
        </div>
      )}
      <DesignListGrid
        label={label}
        viewport={{
          ...viewport,
          style: {
            ...viewport?.style,
            scrollPaddingInlineStart:
              fixedOffset || viewport?.style?.scrollPaddingInlineStart,
            "--design-list-fixed-offset": `${fixedOffset}px`,
          } as CSSProperties,
          className: cn(
            viewport?.className,
            "max-h-[65dvh] [&_[data-grid-selected=true]]:bg-accent",
          ),
        }}
        table={{
          className: cn(
            widths ? "w-full table-fixed" : "w-full min-w-max",
            pinSelection &&
              "[&_tr>*:first-child]:sticky [&_tr>*:first-child]:start-0 [&_thead_tr>*:first-child]:z-10 [&_thead_tr>*:first-child]:bg-muted [&_tbody_tr>*:first-child]:z-1 [&_tbody_tr>*:first-child:not([data-grid-selected=true])]:bg-background",
            pinId &&
              "[&_tr>*:nth-child(2)]:sticky [&_tr>*:nth-child(2)]:start-(--design-selection-width) [&_thead_tr>*:nth-child(2)]:z-10 [&_thead_tr>*:nth-child(2)]:bg-muted [&_tbody_tr>*:nth-child(2)]:z-1 [&_tbody_tr>*:nth-child(2):not([data-grid-selected=true])]:bg-background",
            pinTitle &&
              "[&_tr>*:nth-child(3)]:sticky [&_tr>*:nth-child(3)]:start-(--design-title-offset) [&_thead_tr>*:nth-child(3)]:z-10 [&_thead_tr>*:nth-child(3)]:bg-muted [&_tbody_tr>*:nth-child(3)]:z-1 [&_tbody_tr>*:nth-child(3):not([data-grid-selected=true])]:bg-background",
          ),
          style: widths
            ? ({
                minWidth: tableWidth,
                width: stretchColumn === undefined ? tableWidth : undefined,
                "--design-selection-width": `${selectionWidth}px`,
                "--design-title-offset": `${titleOffset}px`,
              } as CSSProperties)
            : undefined,
        }}
      >
        {widths && (
          <colgroup>
            {widths.map((width, index) => (
              <col
                key={index}
                style={index === stretchColumn ? undefined : { width }}
              />
            ))}
          </colgroup>
        )}
        <thead className="sticky top-0 z-10 bg-muted text-xs text-foreground">
          <tr>
            {headers.map((header, index) => {
              const handle = resize?.(index);
              const movable = handle && canMoveColumn?.(index);
              return (
                <th
                  scope="col"
                  data-grid-column-header={columnIds?.[index]}
                  aria-sort={
                    sortedColumn?.index === index
                      ? sortedColumn.order
                      : undefined
                  }
                  key={columnIds?.[index] ?? index}
                  className="group/column relative h-9 px-2 text-nowrap"
                  {...(movable ? orderDrag.target(index) : {})}
                >
                  <div className="flex min-w-0 items-center gap-0.5">
                    {movable && (
                      <span
                        aria-hidden
                        className="cursor-grab opacity-40 hover:opacity-100"
                        {...orderDrag.handle(index, handle.label)}
                      >
                        <GripVerticalIcon className="size-3" />
                      </span>
                    )}
                    {header}
                  </div>
                  {handle && widths && (
                    <GridColumnResizeHandle
                      {...handle}
                      width={widths[index]}
                      autoSize
                      clamp={clampGridColumnWidth}
                    />
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody
          className={cn(
            "[&_tr:hover]:bg-muted/40 [&>tr>td]:border-b [&>tr>td]:px-2",
            standardDensity
              ? "[&>tr>td]:h-11 [&>tr>td]:py-1"
              : "[&>tr>td]:h-8 [&>tr>td]:py-0.5",
          )}
        >
          {children}
        </tbody>
        {footer}
      </DesignListGrid>
    </>
  );
}

export function ResultText({
  value,
  wide = false,
}: {
  value?: string | null;
  wide?: boolean;
}) {
  return (
    <span
      className={wide ? "block max-w-80 truncate" : "block max-w-48 truncate"}
      title={value ?? undefined}
    >
      {value || "—"}
    </span>
  );
}

export function DesignResultLink({
  node,
  href,
  onNavigate,
  returnKey,
}: {
  node: DesignNode;
  href: string;
  onNavigate?: ComponentProps<typeof Link>["onNavigate"];
  returnKey?: string;
}) {
  return (
    <Link
      prefetch={false}
      href={href}
      onNavigate={onNavigate}
      data-list-return={returnKey}
      aria-label={`${specificationCode(node)}の詳細を開く`}
      className="inline-flex items-center gap-1 font-mono text-xs text-primary underline-offset-4 hover:underline focus-visible:underline"
    >
      {specificationCode(node)}{" "}
      <ArrowUpRightIcon className="size-3" aria-hidden />
    </Link>
  );
}

export const dictionaryColumnDefinitions = {
  order: { label: "順序", width: 74 },
  name: { label: "論理名", width: 170 },
  physical: { label: "物理名", width: 166, required: true },
  type: { label: "型", width: 136 },
  nullable: { label: "NULL", width: 78 },
  default: { label: "既定値", width: 178 },
  keys: { label: "キー", width: 118 },
  description: { label: "説明", width: 240 },
  status: { label: "状態", width: 96 },
  updated: { label: "更新日時", width: 156 },
} as const;

type DictionaryColumnId = keyof typeof dictionaryColumnDefinitions;
type DictionaryOptions = {
  layout: ReturnType<typeof useOrderedGridColumns<DictionaryColumnId>>;
  standardDensity: boolean;
  query: string;
};

export function DatabaseDictionary({
  projectId,
  node,
  tableTotal,
  href,
  ...options
}: {
  projectId: number;
  node: DesignNode;
  tableTotal?: number;
  href: (columnId?: string) => string;
} & DictionaryOptions) {
  const query = useQuery({
    queryKey: specificationKeys.detail(projectId, node.id),
    queryFn: () => readSpecification(projectId, node.id),
    retry: false,
    enabled: !node.dictionary_columns,
  });
  const dictionary = node.dictionary_columns;
  if (dictionary) {
    const keys = new Map<string, Set<string>>();
    for (const [marker, ids] of [
      ["PK", dictionary.primary_keys],
      ["FK", dictionary.foreign_keys],
    ] as const) {
      for (const id of ids) {
        if (!keys.has(id)) keys.set(id, new Set());
        keys.get(id)?.add(marker);
      }
    }
    return (
      <DatabaseDictionaryTable
        {...options}
        projectId={projectId}
        node={node}
        columns={dictionary.columns}
        keys={keys}
        notNull={new Set(dictionary.not_null)}
        href={href}
      />
    );
  }
  if (query.isPending)
    return (
      <p role="status" className="p-3">
        カラムを読み込み中…
      </p>
    );
  if (query.isError || query.data.content.type !== "database")
    return (
      <DataLoadError
        resourceName="カラム"
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  const table = query.data.content;
  const columns = table.columns ?? [];
  const keys = databaseColumnKeys(table);
  const notNull = new Set(
    table.constraints
      ?.filter((item) => item.kind === "not_null")
      .flatMap((item) => item.column_ids ?? []),
  );
  return (
    <DatabaseDictionaryTable
      {...options}
      projectId={projectId}
      node={node}
      tableTotal={tableTotal}
      columns={columns}
      keys={keys}
      notNull={notNull}
      href={href}
    />
  );
}

function DatabaseDictionaryTable({
  projectId,
  node,
  columns,
  keys,
  notNull,
  href,
  tableTotal,
  layout,
  standardDensity,
  query,
}: {
  projectId: number;
  node: DesignNode;
  columns: DatabaseColumn[];
  keys: Map<string, Set<string>>;
  notNull: Set<string>;
  href: (columnId?: string) => string;
  tableTotal?: number;
} & DictionaryOptions) {
  const section = useRef<HTMLElement>(null);
  const remember = useListReturnFocus(
    section,
    `db-dictionary:${projectId}:${node.id}`,
    true,
  );
  const returnTo = (key: string) => ({
    "data-list-return": key,
    onNavigate: () => remember(key),
  });
  const { visible: visibleColumns, widths, titleFixed } = layout;
  const { width, elementRef, measureRef } = useGridViewportWidth();
  const pinPhysical = titleFixed && widths.physical <= width - 120;
  const headers = visibleColumns.map(
    (id) => dictionaryColumnDefinitions[id].label,
  );
  const nullStatus = (column: DatabaseColumn) =>
    column.nullable === false ||
    (column.id && (notNull.has(column.id) || keys.get(column.id)?.has("PK")))
      ? "不可"
      : "可";
  const search = query.trim().toLowerCase();
  const rows = columns
    .map((column, index) => ({
      id: column.id ?? index,
      column,
      values: {
        order: index + 1,
        name: column.name,
        physical: column.physical_name,
        type: databaseColumnType(column),
        nullable: nullStatus(column),
        default: column.default_value,
        keys: [...(keys.get(column.id ?? "") ?? [])].join(" / "),
        description: column.description,
        status: statusLabels[node.status],
        updated: formatDateTime(node.updated_at),
      },
    }))
    .filter(
      (row) =>
        !search ||
        [
          row.values.name,
          row.values.physical,
          row.values.description,
          row.values.type,
        ].some((value) => value?.toLowerCase().includes(search)),
    );
  const orderedIds = rows.map((row) => row.id);
  const values = new Map(rows.map((row) => [row.id, row.values]));
  const grid = useTableGrid({
    regionRef: elementRef,
    rows: orderedIds,
    columns: visibleColumns,
    scope: JSON.stringify([node.id, orderedIds, visibleColumns, search]),
    value: ({ id, column }) => values.get(id)?.[column],
  });
  return (
    <section
      ref={section}
      className="min-w-0 [&_a[data-list-return]]:scroll-m-2"
    >
      <header className="flex flex-wrap items-center gap-2 border-b p-2">
        <DesignResultLink
          node={node}
          href={href()}
          returnKey="id"
          onNavigate={() => remember("id")}
        />
        <h2 className="min-w-0 font-medium wrap-anywhere">
          <Link
            href={href()}
            prefetch={false}
            {...returnTo("title")}
            className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {node.title}
          </Link>
        </h2>
        <span className="font-mono text-xs wrap-anywhere">
          {[node.subtype, node.identifier].filter(Boolean).join(".")}
        </span>
        <span className="text-xs text-muted-foreground">
          {search ? `${rows.length} / ` : ""}
          {columns.length}カラム{" "}
          {tableTotal !== undefined && `· 対象テーブル ${tableTotal}件`}
        </span>
        {rows.length > 0 && titleFixed && width > 0 && !pinPhysical && (
          <span className="text-xs text-muted-foreground">
            表示幅に合わせて物理名の固定を一時解除しています。
          </span>
        )}
      </header>
      {rows.length ? (
        <GridCellContextMenu
          className="contents"
          grid={grid}
          columnLabel={(key) => dictionaryColumnDefinitions[key].label}
        >
          <GridColumnContextMenu {...layout}>
            <DesignResults
              standardDensity={standardDensity}
              label={
                tableTotal === undefined
                  ? `${node.title}のカラム定義`
                  : "データ辞書のカラム"
              }
              headers={headers.map((label) => (
                <span className="truncate" key={label} title={label}>
                  {label}
                </span>
              ))}
              columnIds={visibleColumns}
              widths={visibleColumns.map((id) => widths[id])}
              pinSelection={pinPhysical}
              canMoveColumn={(index) =>
                !!layout.columns.find(
                  (column) => column.id === visibleColumns[index],
                )?.canMove
              }
              onMoveColumn={(from, to) =>
                layout.moveColumn(visibleColumns[from], visibleColumns[to])
              }
              resize={(index) => {
                const id = visibleColumns[index];
                return {
                  label: headers[index],
                  onResize: (width) => layout.onWidth(id, width),
                  onPreview: (width) => layout.previewWidth(id, width),
                };
              }}
              viewport={{ ...grid.viewport, ref: measureRef }}
              copy={{
                count: rows.length,
                label: "このテーブルのカラムをコピー",
                getRows: () => [
                  headers,
                  ...rows.map((row) =>
                    visibleColumns.map((id) => row.values[id]),
                  ),
                ],
              }}
            >
              {rows.map(({ id, column, values }) => (
                <tr key={id}>
                  {visibleColumns.map((key) => (
                    <td key={key} {...grid.cell(id, key)}>
                      {key === "name" && column.id && values.name ? (
                        <Link
                          data-grid-native-selection=""
                          className="block rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                          prefetch={false}
                          href={href(column.id)}
                          {...returnTo(`name:${column.id}`)}
                        >
                          <ResultText value={values.name} />
                        </Link>
                      ) : key === "physical" && column.id ? (
                        <Link
                          data-grid-native-selection=""
                          className="rounded-sm wrap-anywhere text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                          prefetch={false}
                          href={href(column.id)}
                          {...returnTo(`physical:${column.id}`)}
                        >
                          {values.physical || "未確定"}{" "}
                          <span aria-hidden>↗</span>
                        </Link>
                      ) : key === "order" ? (
                        values.order
                      ) : (
                        <ResultText
                          value={values[key]}
                          wide={key === "description"}
                        />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </DesignResults>
          </GridColumnContextMenu>
        </GridCellContextMenu>
      ) : (
        <p className="p-3 text-sm text-muted-foreground">
          {columns.length
            ? "表示中のテーブルに条件と一致するカラムはありません。"
            : "このテーブルにカラムは登録されていません。"}
        </p>
      )}
    </section>
  );
}

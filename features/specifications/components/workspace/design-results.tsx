import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { TableCopyButton } from "@/components/shared/tables/table-copy-button";
import type { DatabaseColumn, DesignNode } from "@/lib/api/generated/model";
import { formatDateTime } from "@/lib/format/date";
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
  widths,
  copy,
  children,
}: {
  label: string;
  headers: ReactNode[];
  widths?: number[];
  copy?: React.ComponentProps<typeof TableCopyButton>;
  children: ReactNode;
}) {
  return (
    <>
      {copy && (
        <div className="flex justify-end border-b px-2 py-1">
          <TableCopyButton {...copy} />
        </div>
      )}
      <div
        className="max-h-[65dvh] overflow-auto focus-visible:outline-2 focus-visible:outline-ring"
        role="region"
        aria-label={label}
        tabIndex={0}
      >
        <table
          className={
            widths
              ? "w-full table-fixed text-left text-sm"
              : "w-full min-w-max text-left text-sm"
          }
          style={
            widths
              ? { minWidth: widths.reduce((sum, width) => sum + width, 0) }
              : undefined
          }
        >
          {widths && (
            <colgroup>
              {widths.map((width, index) => (
                <col key={index} style={{ width }} />
              ))}
            </colgroup>
          )}
          <thead className="sticky top-0 z-10 bg-muted text-xs text-muted-foreground">
            <tr>
              {headers.map((header, index) => (
                <th scope="col" key={index} className="h-9 px-2 text-nowrap">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y [&>tr>td]:h-9 [&>tr>td]:px-2 [&>tr>td]:py-1">
            {children}
          </tbody>
        </table>
      </div>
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
}: {
  node: DesignNode;
  href: string;
}) {
  return (
    <Link
      prefetch={false}
      href={href}
      aria-label={`${specificationCode(node)}の詳細を開く`}
      className="inline-flex items-center gap-1 font-mono text-xs text-primary underline-offset-4 hover:underline focus-visible:underline"
    >
      {specificationCode(node)}{" "}
      <ArrowUpRightIcon className="size-3" aria-hidden />
    </Link>
  );
}

export function DatabaseDictionary({
  projectId,
  node,
  tableTotal,
  href,
}: {
  projectId: number;
  node: DesignNode;
  tableTotal?: number;
  href: (columnId?: string) => string;
}) {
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
  node,
  columns,
  keys,
  notNull,
  href,
  tableTotal,
}: {
  node: DesignNode;
  columns: DatabaseColumn[];
  keys: Map<string, Set<string>>;
  notNull: Set<string>;
  href: (columnId?: string) => string;
  tableTotal?: number;
}) {
  const headers = [
    "順序",
    "論理名",
    "物理名",
    "型",
    "NULL",
    "既定値",
    "キー",
    "説明",
    "状態",
    "更新日時",
  ];
  const nullStatus = (column: DatabaseColumn) =>
    column.nullable === false ||
    (column.id && (notNull.has(column.id) || keys.get(column.id)?.has("PK")))
      ? "不可"
      : "可";
  const keyNames = (column: DatabaseColumn) =>
    [...(keys.get(column.id ?? "") ?? [])].join(" / ");
  return (
    <section className="min-w-0">
      <header className="flex flex-wrap items-center gap-2 border-b p-2">
        <DesignResultLink node={node} href={href()} />
        <h2 className="min-w-0 font-medium wrap-anywhere">{node.title}</h2>
        <span className="font-mono text-xs wrap-anywhere">
          {[node.subtype, node.identifier].filter(Boolean).join(".")}
        </span>
        <span className="text-xs text-muted-foreground">
          {columns.length}カラム{" "}
          {tableTotal !== undefined && `· 対象テーブル ${tableTotal}件`}
        </span>
      </header>
      {columns.length ? (
        <DesignResults
          label={
            tableTotal === undefined
              ? `${node.title}のカラム定義`
              : "データ辞書のカラム"
          }
          headers={headers}
          copy={{
            count: columns.length,
            label: "このテーブルのカラムをコピー",
            getRows: () => [
              headers,
              ...columns.map((column, index) => [
                index + 1,
                column.name,
                column.physical_name,
                databaseColumnType(column),
                nullStatus(column),
                column.default_value,
                keyNames(column),
                column.description,
                statusLabels[node.status],
                formatDateTime(node.updated_at),
              ]),
            ],
          }}
        >
          {columns.map((column, index) => (
            <tr key={column.id ?? index}>
              <td>{index + 1}</td>
              <td>{column.name ?? "—"}</td>
              <td className="font-mono text-xs">
                {column.id ? (
                  <Link
                    className="text-primary hover:underline"
                    prefetch={false}
                    href={href(column.id)}
                  >
                    {column.physical_name || "未確定"}{" "}
                    <span aria-hidden>↗</span>
                  </Link>
                ) : (
                  column.physical_name
                )}
              </td>
              <td className="font-mono text-xs">
                {databaseColumnType(column)}
              </td>
              <td>{nullStatus(column)}</td>
              <td className="font-mono text-xs">
                <ResultText value={column.default_value} />
              </td>
              <td>{keyNames(column) || "—"}</td>
              <td>
                <ResultText value={column.description} wide />
              </td>
              <td className="min-w-24 text-nowrap">
                {statusLabels[node.status]}
              </td>
              <td className="min-w-36 text-xs text-nowrap text-muted-foreground">
                {formatDateTime(node.updated_at)}
              </td>
            </tr>
          ))}
        </DesignResults>
      ) : (
        <p className="p-3 text-sm text-muted-foreground">
          このテーブルにカラムは登録されていません。
        </p>
      )}
    </section>
  );
}

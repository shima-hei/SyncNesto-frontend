import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import type { DesignNode } from "@/lib/api/generated/model";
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
  children,
}: {
  label: string;
  headers: ReactNode[];
  children: ReactNode;
}) {
  return (
    <div
      className="overflow-x-auto"
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <table className="w-full min-w-max text-left text-sm">
        <thead className="bg-muted/50 text-xs text-muted-foreground">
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
  tableTotal: number;
  href: (columnId?: string) => string;
}) {
  const query = useQuery({
    queryKey: specificationKeys.detail(projectId, node.id),
    queryFn: () => readSpecification(projectId, node.id),
    retry: false,
  });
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
    <section className="min-w-0">
      <header className="flex flex-wrap items-center gap-2 border-b p-2">
        <DesignResultLink node={node} href={href()} />
        <h2 className="min-w-0 font-medium wrap-anywhere">{node.title}</h2>
        <span className="font-mono text-xs wrap-anywhere">
          {[table.namespace, table.physical_name].filter(Boolean).join(".")}
        </span>
        <span className="text-xs text-muted-foreground">
          {columns.length}カラム · 対象テーブル {tableTotal}件
        </span>
      </header>
      {columns.length ? (
        <DesignResults
          label="データ辞書のカラム"
          headers={[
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
          ]}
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
              <td>
                {column.nullable === false ||
                (column.id &&
                  (notNull.has(column.id) || keys.get(column.id)?.has("PK")))
                  ? "不可"
                  : "可"}
              </td>
              <td className="font-mono text-xs">
                <ResultText value={column.default_value} />
              </td>
              <td>
                {[...(keys.get(column.id ?? "") ?? [])].join(" / ") || "—"}
              </td>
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

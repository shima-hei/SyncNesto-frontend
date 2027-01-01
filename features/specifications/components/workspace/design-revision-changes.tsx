"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import type {
  DesignChange,
  DesignChangeDetail,
  SpecificationRead,
} from "@/lib/api/generated/model";
import { readDesignChanges } from "../../lib/api";
import {
  changePathLabel,
  describeItem,
  fieldLabel,
  formatValue,
  operationLabel,
  referenceNames,
  sectionLabels,
} from "../../lib/design-revision";
import {
  initialValues,
  specificationKeys,
  type Values,
} from "../../lib/specification";
import { ChangeKindBadge } from "./design-revision-editing";
import { DesignSampleCompare } from "./design-sample-compare";

type Names = ReadonlyMap<string, string>;

const headings: Record<string, string> = {
  fields: "項目定義",
  actions: "イベント・操作",
  processing_steps: "処理仕様",
};
const titleLabels = {
  screen: "画面名",
  api: "API名",
  database: "テーブル名",
} as const;

/** 今の実装と改修後の違いを、見本の比較と項目ごとの表で示す。 */
export function DesignRevisionChanges({
  projectId,
  row,
  live,
  dirty,
}: {
  projectId: number;
  row: SpecificationRead;
  live: Values;
  dirty: boolean;
}) {
  const query = useQuery({
    queryKey: [
      ...specificationKeys.detail(projectId, row.id),
      "changes",
      row.version,
      row.implemented_version,
    ],
    queryFn: () => readDesignChanges(projectId, row.id),
    retry: false,
  });
  const saved = useMemo(() => initialValues(row.kind, row), [row]);
  const names = useMemo(
    () => referenceNames(saved.content, live.content),
    [saved, live],
  );
  if (query.isPending) return <p role="status">変更点を読み込み中…</p>;
  if (query.error)
    return (
      <DataLoadError
        error={query.error}
        resourceName="変更点"
        isRetrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  const sections = Map.groupBy(
    query.data.changes.filter((change) => change.section !== "layouts"),
    (change) => change.section,
  );
  return (
    <div className="@container space-y-6">
      {dirty && (
        <p role="status" className="text-sm text-(--status-warning-fg)">
          保存済みの内容で比べています。入力中の変更は、保存すると反映されます。
        </p>
      )}
      {row.kind === "screen" && (
        <section className="space-y-3">
          <h2 className="border-b pb-2 text-base font-semibold">
            画面レイアウト
          </h2>
          <DesignSampleCompare
            projectId={projectId}
            before={live}
            after={saved}
            beforeVersion={query.data.base_version}
            afterVersion={query.data.version}
          />
        </section>
      )}
      {[...sections].map(([section, changes]) => (
        <section key={section} className="space-y-1">
          <h2 className="border-b pb-2 text-base font-semibold">
            {headings[section] ?? sectionLabels[section] ?? section}
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              {changes.length}件
            </span>
          </h2>
          <div
            aria-hidden
            className={`${rowGrid} hidden py-1.5 text-xs text-muted-foreground @2xl:grid`}
          >
            <span />
            <span>対象</span>
            <span>今の実装</span>
            <span>改修後</span>
          </div>
          <ul className="divide-y border-b @2xl:border-t">
            {changes.flatMap((change) =>
              changeRows(row.kind, change, names).map(({ key, ...entry }) => (
                <ChangeRow key={key} {...entry} />
              )),
            )}
          </ul>
        </section>
      ))}
    </div>
  );
}

const rowGrid =
  "gap-x-4 gap-y-1 px-1 @2xl:grid-cols-[3.5rem_minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1fr)]";

type Entry = {
  key: string;
  kind: DesignChange["kind"];
  target: string;
  before: string;
  after: string;
};

function ChangeRow({ kind, target, before, after }: Omit<Entry, "key">) {
  return (
    <li className={`${rowGrid} grid py-2.5 text-sm`}>
      <span>
        <ChangeKindBadge kind={kind} />
      </span>
      <span className="font-medium wrap-anywhere">{target}</span>
      <ChangeValue label="今の実装" value={before} muted />
      <ChangeValue label="改修後" value={after} />
    </li>
  );
}

function ChangeValue({
  label,
  value,
  muted = false,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <span className="min-w-0">
      <span className="mr-2 text-xs text-muted-foreground @2xl:sr-only">
        {label}
      </span>
      <span
        className={`whitespace-pre-wrap wrap-anywhere ${muted ? "text-muted-foreground" : ""}`}
      >
        {value}
      </span>
    </span>
  );
}

function changeRows(
  kind: SpecificationRead["kind"],
  change: DesignChange,
  names: Names,
): Entry[] {
  const key = `${change.section}/${change.item_id ?? "order"}`;
  if (change.kind !== "changed") {
    const item = (change.after ?? change.before) as Record<string, unknown>;
    const text = describeItem(item, names, true) || "内容は未入力";
    return [
      {
        key,
        kind: change.kind,
        target: itemTarget(change),
        before: change.kind === "added" ? "なし" : text,
        after: change.kind === "added" ? text : "なし",
      },
    ];
  }
  return (change.details ?? []).map((detail) => ({
    key: `${key}/${detail.path}`,
    kind: detail.kind ?? "changed",
    target: detailTarget(kind, change, detail, names),
    ...detailValues(detail, names),
  }));
}

const itemTarget = (change: DesignChange) =>
  change.section === "operation"
    ? operationLabel(change.item_id ?? "", change.name)
    : change.name || "名称未設定";

function detailTarget(
  kind: SpecificationRead["kind"],
  change: DesignChange,
  detail: DesignChangeDetail,
  names: Names,
) {
  if (change.section === "basic")
    return detail.path === "title"
      ? titleLabels[kind]
      : fieldLabel(detail.path);
  if (!change.item_id) return "並び順";
  const path = detail.path && changePathLabel(detail.path, names);
  return path ? `${itemTarget(change)}の${path}` : itemTarget(change);
}

function detailValues(detail: DesignChangeDetail, names: Names) {
  const field = detail.path.split("/").at(-1) ?? "";
  const flag = [detail.before, detail.after].some(
    (value) => typeof value === "boolean",
  );
  const format = (value: unknown) =>
    formatValue(field, flag ? Boolean(value) : value, names);
  return { before: format(detail.before), after: format(detail.after) };
}

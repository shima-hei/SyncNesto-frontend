import { useListReturnLinks } from "@/hooks/use-list-return-links";
import { useRef } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { Button } from "@/components/ui/button";
import { canUpdateDocument } from "@/features/auth/utils/authorization";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { formatDateTime } from "@/lib/format/date";
import type { SpecificationListItem } from "@/lib/api/generated/model";
import {
  designKey,
  readDesignOverview,
  searchDesignApis,
} from "../../lib/workspace";
import { useScreenViewPreference } from "../../lib/screen-view-preference";
import {
  kindLabels,
  specificationCode,
  specificationHref,
  statusLabels,
} from "../../lib/specification";
import {
  isPlanned,
  type ImplementationFilter,
} from "../../lib/implementation-status";
import {
  DesignDeprecatedBadge,
  DesignImplementationBadges,
  DesignPlannedBadge,
} from "./design-implementation-status";
import { DesignStatusBadge } from "./design-status-badge";
import { DesignReviewQueue } from "./design-review-requests";

export function DesignOverview({ projectId }: { projectId: number }) {
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const [lastScreen] = useScreenViewPreference<string>(
    projectId,
    "last-screen",
    "",
  );
  const last = lastScreen.match(/^(\d+)\/(content|spec|links)$/);
  const overview = useQuery({
    queryKey: [...designKey(projectId), "overview"],
    queryFn: () => readDesignOverview(projectId),
  });
  const provisional = useQuery({
    queryKey: [...designKey(projectId), "overview-provisional"],
    retry: false,
    queryFn: () =>
      searchDesignApis(projectId, { maturity: "provisional", page_size: 5 }),
  });
  const root = useRef<HTMLDivElement>(null);
  const returnLink = useListReturnLinks(
    root,
    `design-overview:${projectId}`,
    overview.isSuccess && !overview.isFetching,
  );
  const apiLink = useListReturnLinks(
    root,
    `design-provisional:${projectId}`,
    overview.isSuccess && provisional.isSuccess && !provisional.isFetching,
  );
  if (overview.isPending) return <p role="status">設計概要を読み込み中…</p>;
  if (overview.error)
    return (
      <DataLoadError
        error={overview.error}
        resourceName="設計概要"
        isRetrying={overview.isFetching}
        onRetry={() => void overview.refetch()}
      />
    );
  if (!overview.data) return null;
  const {
    counts,
    implementation_counts = [],
    implementation_needed = [],
    pending,
    recent,
    groups,
    group_counts,
    linked_requirements,
    unresolved_reviews = [],
    impact_candidates = [],
    undefined_operations = [],
    unmapped_requirements = [],
  } = overview.data;
  const implementation = (kind: string, status: string) =>
    implementation_counts.find(
      (item) => item.kind === kind && item.status === status,
    )?.count ?? 0;
  const listHref = (kind: string, filter: ImplementationFilter) =>
    `${specificationHref(projectId)}?${new URLSearchParams({
      kind,
      view: "list",
      // 画面一覧の絞り込みは、履歴と同じ1つの値にまとめて渡す。
      ...(kind === "screen"
        ? { screenFilters: `implementation=${filter}` }
        : { implementation: filter }),
    })}`;
  const needed = (["screen", "api", "database"] as const).flatMap((kind) => {
    const count =
      implementation(kind, "planned") + implementation(kind, "not_implemented");
    return count ? [{ kind, count }] : [];
  });
  const row = (
    item: SpecificationListItem,
    tab?: "review" | "impact" | "content" | "spec",
    hash?: string,
  ) => (
    <li
      className="grid grid-cols-[auto_1fr_auto] items-center gap-2 py-2 text-sm"
      key={item.id}
    >
      <span className="font-mono text-xs text-muted-foreground">
        {specificationCode(item)}
      </span>
      <Link
        className="min-w-0 rounded-sm wrap-anywhere underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        {...returnLink(`${tab ?? "pending"}:${item.id}`)}
        href={{
          pathname: specificationHref(projectId, item.id),
          query: tab ? { tab } : undefined,
          hash,
        }}
      >
        {item.title}
      </Link>
      <span className="flex flex-wrap justify-end gap-1">
        <DesignDeprecatedBadge status={item.implementation_status} />
        <DesignStatusBadge status={item.status} />
      </span>
    </li>
  );
  return (
    <div ref={root} className="space-y-7">
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <Link
            {...returnLink("open-screen")}
            href={`${specificationHref(projectId)}?kind=screen`}
          >
            画面設計を開く
          </Link>
        </Button>
        {last && (
          <Button asChild size="sm" variant="outline">
            <Link
              {...returnLink(`resume:${last[1]}`)}
              href={`${specificationHref(projectId, Number(last[1]))}?tab=${last[2]}`}
            >
              前回開いた画面を再開
            </Link>
          </Button>
        )}
      </div>
      <section className="grid gap-4 sm:grid-cols-3">
        {(["screen", "api", "database"] as const).map((kind) => {
          const relevant = counts.filter((count) => count.kind === kind);
          const total = relevant.reduce((sum, count) => sum + count.count, 0);
          const approved =
            relevant.find((count) => count.status === "approved")?.count ?? 0;
          return (
            <div key={kind} className="min-w-0 space-y-2 border-b pb-3">
              <Link
                {...returnLink(`kind:${kind}`)}
                href={`${specificationHref(projectId)}?kind=${kind}`}
                className="group block min-w-0"
              >
                <div className="flex items-baseline justify-between">
                  <h2 className="text-sm font-medium group-hover:underline">
                    {kindLabels[kind]}
                  </h2>
                  <span className="text-2xl font-semibold tabular-nums">
                    {total}
                    <span className="ml-1 text-xs font-normal">件</span>
                  </span>
                </div>
                <div
                  className="my-2 h-1.5 rounded-full bg-muted"
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full bg-primary/70"
                    style={{
                      width: `${total ? (approved / total) * 100 : 0}%`,
                    }}
                  />
                </div>
                <p className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                  {Object.entries(statusLabels).map(([status, label]) => (
                    <span key={status}>
                      {label}{" "}
                      {relevant.find((count) => count.status === status)
                        ?.count ?? 0}
                    </span>
                  ))}
                </p>
              </Link>
              {implementation_counts.some(
                (item) => item.kind === kind && item.status !== "unset",
              ) && (
                <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {(
                    [
                      ["planned", "改修予定"],
                      ["not_implemented", "未実装"],
                      ["implemented", "実装済みのまま"],
                    ] as const
                  ).map(([status, label]) => {
                    const count = implementation(kind, status);
                    return status !== "implemented" && count ? (
                      <Link
                        key={status}
                        {...returnLink(`implementation:${kind}:${status}`)}
                        href={listHref(kind, status)}
                        className="rounded-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        {label} {count}
                      </Link>
                    ) : (
                      <span key={status} className="text-muted-foreground">
                        {label} {count}
                      </span>
                    );
                  })}
                </p>
              )}
            </div>
          );
        })}
      </section>
      {implementation_needed.length > 0 && (
        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b pb-2">
            <h2 className="text-base font-semibold">実装が必要な設計</h2>
            <p className="flex flex-wrap gap-x-3 text-xs">
              <span className="text-muted-foreground">一覧で見る</span>
              {needed.map(({ kind, count }) => (
                <Link
                  key={kind}
                  {...returnLink(`needed:${kind}`)}
                  href={listHref(kind, "needed")}
                  className="rounded-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {kindLabels[kind]} {count}件
                </Link>
              ))}
            </p>
          </div>
          <ul className="divide-y border-b">
            {implementation_needed.map((item) => (
              <li
                key={item.id}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-2 text-sm sm:grid-cols-[5rem_minmax(0,1fr)_6rem_6rem]"
              >
                <span className="font-mono text-xs text-muted-foreground">
                  {specificationCode(item)}
                </span>
                <Link
                  className="min-w-0 rounded-sm wrap-anywhere underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                  {...returnLink(`needed:${item.id}`)}
                  href={`${specificationHref(projectId, item.id)}${isPlanned(item) ? "?rev=diff" : ""}`}
                >
                  {item.title}
                </Link>
                <span className="text-xs text-muted-foreground max-sm:col-start-2 max-sm:row-start-2">
                  {isPlanned(item)
                    ? `変更点 ${item.change_count}件`
                    : "新しい設計"}
                </span>
                <span className="justify-self-end">
                  {isPlanned(item) ? (
                    <DesignPlannedBadge />
                  ) : (
                    <DesignImplementationBadges row={item} icon />
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <DesignReviewQueue
        projectId={projectId}
        canEdit={canUpdateDocument(currentProjectRole)}
      />
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
        <section>
          <h2 className="border-b pb-2 text-base font-semibold">
            対応が必要な設計
          </h2>
          {pending.length ? (
            <ul className="divide-y">{pending.map((item) => row(item))}</ul>
          ) : (
            <p className="py-3 text-sm text-muted-foreground">
              レビュー待ち・修正依頼はありません。
            </p>
          )}
          {unresolved_reviews.length > 0 && (
            <>
              <h2 className="mt-5 border-b pb-2 text-base font-semibold">
                未解決のレビュー指摘
              </h2>
              <ul className="divide-y">
                {unresolved_reviews.map((item) => row(item, "review"))}
              </ul>
            </>
          )}
          {impact_candidates.length > 0 && (
            <>
              <h2 className="mt-5 border-b pb-2 text-base font-semibold">
                変更影響の確認候補
              </h2>
              <ul className="divide-y">
                {impact_candidates.map((item) => row(item, "impact"))}
              </ul>
            </>
          )}
          {undefined_operations.length > 0 && (
            <>
              <h2 className="mt-5 border-b pb-2 text-base font-semibold">
                操作が未定義の画面
              </h2>
              <ul className="divide-y">
                {undefined_operations.map((item) => row(item, "content"))}
              </ul>
            </>
          )}
          {unmapped_requirements.length > 0 && (
            <>
              <h2 className="mt-5 border-b pb-2 text-base font-semibold">
                API利用要求の対応が未確定の画面
              </h2>
              <ul className="divide-y">
                {unmapped_requirements.map((item) =>
                  row(item, "spec", "screen-spec-api"),
                )}
              </ul>
            </>
          )}
          <h2 className="mt-6 border-b pb-2 text-base font-semibold">
            最近更新された設計
          </h2>
          {recent.length ? (
            <ul className="divide-y">
              {recent.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2 text-sm"
                >
                  <Link
                    className="min-w-0 rounded-sm wrap-anywhere underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                    {...returnLink(`recent:${item.id}`)}
                    href={specificationHref(projectId, item.id)}
                  >
                    {item.title}
                  </Link>
                  <span className="ms-auto shrink-0 empty:hidden">
                    <DesignDeprecatedBadge
                      status={item.implementation_status}
                    />
                  </span>
                  <time
                    dateTime={item.updated_at}
                    className="shrink-0 text-xs text-muted-foreground"
                  >
                    {formatDateTime(item.updated_at)}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-3 text-sm text-muted-foreground">
              登録済みの設計はありません。
            </p>
          )}
        </section>
        <section className="text-sm">
          <h2 className="border-b pb-2 text-base font-semibold">
            契約が未確定のAPI
          </h2>
          {provisional.isError ? (
            <DataLoadError
              resourceName="契約未確定のAPI"
              error={provisional.error}
              isRetrying={provisional.isFetching}
              onRetry={() => void provisional.refetch()}
            />
          ) : provisional.isPending ? (
            <p role="status" className="mb-5 py-2 text-muted-foreground">
              契約未確定のAPIを取得中…
            </p>
          ) : provisional.data.items.length ? (
            <ul className="mb-5 divide-y">
              {provisional.data.items.map((api) => (
                <li className="flex justify-between gap-2 py-2" key={api.id}>
                  <Link
                    className="min-w-0 rounded-sm wrap-anywhere underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                    {...apiLink(`api:${api.id}`)}
                    href={`${specificationHref(projectId, api.id)}?tab=usage`}
                  >
                    {api.title}
                  </Link>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    利用画面 {api.screen_count}件
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-5 py-2 text-muted-foreground">
              契約未確定のAPIはありません。
            </p>
          )}
          <h2 className="border-b pb-2 text-base font-semibold">
            機能グループ別の設計
          </h2>
          <table className="w-full text-left">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="py-2 font-medium">機能グループ</th>
                <th>画面</th>
                <th>API</th>
                <th>DB</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <tr className="border-b" key={group.id}>
                  <th className="py-2 font-normal">
                    <Link
                      className="wrap-anywhere hover:underline"
                      {...returnLink(`group:${group.id}`)}
                      href={`${specificationHref(projectId)}?kind=screen&group=${group.id}`}
                    >
                      {group.name}
                    </Link>
                  </th>
                  {(["screen", "api", "database"] as const).map((kind) => (
                    <td className="tabular-nums" key={kind}>
                      <Link
                        {...returnLink(`count:${kind}:${group.id}`)}
                        aria-label={`${group.name}の${kindLabels[kind]} ${group_counts[group.id]?.[kind] ?? 0}件`}
                        href={`${specificationHref(projectId)}?kind=${kind}&group=${group.id}`}
                      >
                        {group_counts[group.id]?.[kind] ?? 0}
                      </Link>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="py-3 text-muted-foreground">
            要件に紐付いた設計 {linked_requirements}件
          </p>
        </section>
      </div>
    </div>
  );
}

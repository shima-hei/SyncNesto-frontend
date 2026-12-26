"use client";

import { useRouter } from "next/navigation";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { AppliedFilters } from "@/components/shared/filters/applied-filters";
import {
  progressCaseHref,
  type DesignSelection,
} from "../../lib/case-location";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { caseStatusItems } from "../../lib/case-status";
import { TaskStatusBadge } from "@/features/tasks/components/shared/task-badges";
import { CaseStatusBadge } from "../shared/case-status-badge";
import {
  listTestCasesProjectsProjectIdTestDesignsDesignIdCasesGet as listCases,
  readTestDesignProjectsProjectIdTestDesignsDesignIdGet as readDesign,
} from "@/lib/api/generated/test-designs/test-designs";
import { readTestProgressProjectsProjectIdTestDesignsDesignIdProgressGet as readProgress } from "@/lib/api/generated/test-issues/test-issues";
import type { TestCaseRead } from "@/lib/api/generated/model";

type DrillDown = {
  status?: TestCaseRead["status"];
  onlyUnlinkedNg?: boolean;
  issueTaskId?: number;
};

function percent(numerator: number, denominator: number) {
  return denominator ? `${Math.round((numerator / denominator) * 100)}%` : "－";
}

export function TestProgressSection({
  projectId,
  designId,
  selection,
}: {
  projectId: number;
  designId: number;
  selection: DesignSelection;
}) {
  const router = useRouter();
  const [targetItem, setTargetItem] = useUrlFilterState("progressItem", "");
  const [listMode, setListMode] = useUrlFilterState("progressList", "issues");
  const cases = useQuery({
    queryKey: ["test-design-cases", projectId, designId],
    queryFn: () => listCases(projectId, designId),
  });
  const design = useQuery({
    queryKey: ["test-design-current", projectId, designId],
    queryFn: () => readDesign(projectId, designId),
  });
  const targetByItem = new Map(
    (design.data?.items ?? []).map((item) => [item.id, item.target_feature]),
  );
  const targetFeature = targetByItem.get(targetItem) ?? "";
  const targetPending = Boolean(targetItem && !design.data);
  const targetMissing = Boolean(targetItem && design.data && !targetFeature);
  const progress = useQuery({
    queryKey: ["test-progress", projectId, designId, targetFeature],
    queryFn: () =>
      readProgress(
        projectId,
        designId,
        targetFeature ? { target_feature: targetFeature } : undefined,
      ),
    enabled: !targetPending && !targetMissing,
  });
  const caseHref = (target: DrillDown, caseId?: string) =>
    progressCaseHref(
      projectId,
      designId,
      targetItem,
      target,
      caseId,
      selection,
    );
  const onDrillDown = (target: DrillDown) => router.push(caseHref(target));

  const currentTarget = (row: TestCaseRead) =>
    targetByItem.get(
      (row.source as { item?: { id?: string } }).item?.id ?? "",
    ) ?? "";
  const targets = [
    ...new Set(
      (cases.data ?? [])
        .filter((row) => row.active)
        .map(currentTarget)
        .filter(Boolean),
    ),
  ].sort();
  const data = targetPending || targetMissing ? undefined : progress.data;
  const clearTarget = () => setTargetItem("");
  const failedCases = (cases.data ?? []).filter(
    (row) =>
      row.active &&
      row.status === "failed" &&
      (!targetFeature || currentTarget(row) === targetFeature),
  );
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">集計・進捗</h3>
        <select
          aria-label="対象画面・機能で集計"
          className="min-w-0 max-w-full rounded border bg-background p-2 text-sm"
          value={targetFeature}
          onChange={(event) => {
            const target = event.target.value;
            setTargetItem(
              target
                ? (design.data?.items.find(
                    (item) => item.target_feature === target,
                  )?.id ?? "")
                : "",
            );
          }}
        >
          <option value="">すべての対象画面・機能</option>
          {targets.map((target) => (
            <option key={target} value={target}>
              {target}
            </option>
          ))}
        </select>
      </div>
      <AppliedFilters
        filters={
          targetFeature || targetMissing
            ? [
                {
                  key: "target",
                  label: targetMissing
                    ? "対象が見つかりません"
                    : "対象 " + targetFeature,
                  onRemove: clearTarget,
                },
              ]
            : []
        }
        onReset={clearTarget}
      />
      {(progress.isLoading || (targetPending && !design.error)) && (
        <p role="status">集計中…</p>
      )}
      {progress.error && (
        <DataLoadError
          error={progress.error}
          resourceName="集計・進捗"
          isRetrying={progress.isFetching}
          onRetry={() => void progress.refetch()}
        />
      )}
      {cases.error && (
        <DataLoadError
          error={cases.error}
          resourceName="NGケース一覧"
          isRetrying={cases.isFetching}
          onRetry={() => void cases.refetch()}
        />
      )}
      {design.error && (
        <DataLoadError
          error={design.error}
          resourceName="対象画面・機能"
          isRetrying={design.isFetching}
          onRetry={() => void design.refetch()}
        />
      )}
      {data && (
        <>
          <dl className="grid gap-4 border-y py-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-sm text-muted-foreground">全テストケース</dt>
              <dd className="text-2xl font-semibold tabular-nums">
                {data.total}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">進捗率</dt>
              <dd className="text-2xl font-semibold tabular-nums">
                {percent(data.progress_numerator, data.progress_denominator)}
              </dd>
              <dd className="text-xs text-muted-foreground">
                成功＋失敗 {data.progress_numerator}件 / 対象外を除く{" "}
                {data.progress_denominator}件
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">NG率</dt>
              <dd className="text-2xl font-semibold tabular-nums">
                {percent(data.ng_numerator, data.ng_denominator)}
              </dd>
              <dd className="text-xs text-muted-foreground">
                失敗 {data.ng_numerator}件 / 成功＋失敗 {data.ng_denominator}件
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">関連Issue</dt>
              <dd className="text-2xl font-semibold tabular-nums">
                {data.issue_count}
              </dd>
              <dd className="text-xs text-muted-foreground">
                重複を除いた不具合タスク数
              </dd>
            </div>
          </dl>
          <div className="space-y-3 rounded border p-4">
            <h4 className="font-semibold">最新実行結果の内訳</h4>
            <div
              className="flex h-5 overflow-hidden rounded bg-muted"
              aria-hidden="true"
            >
              {caseStatusItems.map(
                ({ key, barClassName }) =>
                  data[key] > 0 && (
                    <div
                      key={key}
                      className={`${barClassName} border-r-2 border-background last:border-r-0`}
                      style={{ width: `${(data[key] / data.total) * 100}%` }}
                    />
                  ),
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {caseStatusItems.map(({ key, barClassName }) => (
                <button
                  key={key}
                  type="button"
                  className="flex min-w-0 flex-wrap items-center justify-between gap-1 rounded border p-2 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  onClick={() => onDrillDown({ status: key })}
                >
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className={`size-3 rounded-full ${barClassName}`}
                    />
                    <CaseStatusBadge status={key} />
                  </span>
                  <strong>{data[key]}</strong>
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              対象外は進捗率の分母から除外し、実施中・保留は完了数に含めません。過去の実行履歴は加算しません。
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="rounded border p-3 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              onClick={() => onDrillDown({ status: "failed" })}
            >
              NGテストケース <strong>{data.failed}件</strong>
            </button>
            <button
              type="button"
              className="rounded border p-3 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              onClick={() => onDrillDown({ onlyUnlinkedNg: true })}
            >
              Issue未登録NG <strong>{data.failed_without_issue}件</strong>
            </button>
          </div>
          <div className="space-y-3">
            <div className="flex gap-2">
              <Button
                size="sm"
                aria-pressed={listMode !== "failed"}
                variant={listMode !== "failed" ? "default" : "outline"}
                onClick={() => setListMode("issues")}
              >
                Issue一覧
              </Button>
              <Button
                size="sm"
                aria-pressed={listMode === "failed"}
                variant={listMode === "failed" ? "default" : "outline"}
                onClick={() => setListMode("failed")}
              >
                NGケース一覧
              </Button>
            </div>
            {listMode !== "failed" ? (
              <div className="divide-y rounded border">
                <p
                  role="status"
                  className="px-3 py-2 text-sm text-muted-foreground"
                >
                  関連Issue {data.issues.length}件
                </p>
                {data.issues.length === 0 && (
                  <p className="p-3 text-sm text-muted-foreground">
                    関連Issueはありません。
                  </p>
                )}
                {data.issues.map((issue) => (
                  <div
                    key={issue.task_id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3"
                  >
                    <Link
                      className="min-w-0 wrap-anywhere"
                      href={`/projects/joined/${projectId}/tasks/${issue.task_id}`}
                    >
                      <span className="underline">
                        {issue.task_code} {issue.title}
                      </span>{" "}
                      <TaskStatusBadge status={issue.status} />
                    </Link>
                    <button
                      type="button"
                      className="rounded border px-2 py-1 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      onClick={() =>
                        onDrillDown({
                          issueTaskId: issue.task_id,
                        })
                      }
                    >
                      関連ケース {issue.case_count}件 / 現在NG{" "}
                      {issue.failed_case_count}件
                    </button>
                  </div>
                ))}
              </div>
            ) : cases.error ? (
              <p className="text-sm text-muted-foreground">
                NGケース一覧を表示できません。再試行してください。
              </p>
            ) : cases.isPending ? (
              <p className="text-sm text-muted-foreground">
                NGケースを読み込み中…
              </p>
            ) : (
              <div className="divide-y rounded border">
                <p
                  role="status"
                  className="px-3 py-2 text-sm text-muted-foreground"
                >
                  NGケース {failedCases.length}件
                </p>
                {failedCases.length === 0 && (
                  <p className="p-3 text-sm text-muted-foreground">
                    NGケースはありません。
                  </p>
                )}
                {failedCases.map((testCase) => {
                  const source = testCase.source as {
                    item?: { code?: string; content?: string };
                    pattern?: { code?: string };
                  };
                  return (
                    <Link
                      key={testCase.id}
                      href={caseHref({ status: "failed" }, testCase.id)}
                      prefetch={false}
                      className="block w-full p-3 text-left wrap-anywhere hover:bg-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      {source.item?.code} {source.pattern?.code} ·{" "}
                      {source.item?.content}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

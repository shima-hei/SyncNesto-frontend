import Link from "next/link";

import { RatioMeter } from "@/components/shared/display/ratio-meter";
import { Card, CardContent } from "@/components/ui/card";
import type { ProjectOverviewRead } from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";

import { attentionKinds } from "../../lib/project-attention";

// 閲覧権限のない指標はAPIがnullを返すため、欄ごと出さない。
export function ProjectMetrics({
  projectId,
  data: { requirements, tests, qa, issues },
}: {
  projectId: number;
  data: ProjectOverviewRead;
}) {
  const base = `/projects/joined/${projectId}`;
  if (!requirements && !tests && !qa && !issues) return null;
  return (
    <section aria-label="状況の数字">
      <ul className="grid gap-3 @min-[16rem]/overview:grid-cols-2 @min-[54rem]/overview:grid-cols-4">
        {requirements ? (
          <Metric
            label="要件のテスト紐付け"
            href={`${base}/requirements`}
            value={requirements.covered}
            total={requirements.total}
            detail={`未紐付け ${requirements.uncovered}件`}
            alert={requirements.uncovered > 0}
          />
        ) : null}
        {tests ? (
          <Metric
            label="テストの実施"
            href={`${base}/test-cases`}
            value={tests.executed}
            total={tests.total}
            detail={
              tests.failed > 0
                ? `NG ${tests.failed}件（Issue未登録 ${tests.failed_without_issue}件）`
                : "NG 0件"
            }
            alert={tests.failed > 0}
          />
        ) : null}
        {qa ? (
          <Metric
            label="未解決のQ&A"
            href={`${base}/qa?status=open`}
            value={qa.unresolved}
            detail={
              qa.blocks_approval
                ? `承認前に解決 ${qa.blocks_approval}件`
                : `期限超過 ${qa.overdue}件`
            }
            alert={Boolean(qa.blocks_approval || qa.overdue)}
          />
        ) : null}
        {issues ? (
          <Metric
            label="未解決のIssue"
            href={`${base}${attentionKinds.issue_open.path}`}
            value={issues.open}
            detail={`登録 ${issues.total}件`}
          />
        ) : null}
      </ul>
    </section>
  );
}

function Metric({
  label,
  href,
  value,
  total,
  detail,
  alert = false,
}: {
  label: string;
  href: string;
  value: number;
  total?: number;
  detail: string;
  alert?: boolean;
}) {
  return (
    <li className="min-w-0">
      <Card size="sm" className="relative h-full hover:bg-muted/50">
        <CardContent className="flex flex-col gap-1">
          <h2 className="font-normal text-muted-foreground">
            <Link
              href={href}
              className="rounded-sm outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
            >
              {label}
            </Link>
          </h2>
          <p className="text-2xl font-semibold tabular-nums">
            {value}
            <span className="ml-1 text-sm font-normal text-muted-foreground">
              {total === undefined ? "件" : `/ ${total}件`}
            </span>
          </p>
          {total === undefined ? null : (
            <RatioMeter value={value} total={total} className="my-1" />
          )}
          <p
            className={cn(
              "tabular-nums",
              alert
                ? "text-[var(--status-warning-fg)]"
                : "text-muted-foreground",
            )}
          >
            {detail}
          </p>
        </CardContent>
      </Card>
    </li>
  );
}

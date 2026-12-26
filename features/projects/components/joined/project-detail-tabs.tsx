"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ProjectActivity } from "@/lib/api/generated/model";
import { formatDateTime } from "@/lib/format/date";

import { activityDescription } from "../../lib/project-overview-links";
import {
  useActivityTargets,
  activityDestination,
} from "../../hooks/use-activity-targets";
import { ProjectObjectivesCard } from "./project-objectives-card";
import { RequirementTrace } from "./requirement-trace";

export const PROJECT_DETAIL_TABS = [
  "requirements",
  "attention",
  "activities",
  "objectives",
] as const;
export type ProjectDetailTab = (typeof PROJECT_DETAIL_TABS)[number];

const labels: Record<ProjectDetailTab, string> = {
  requirements: "要件別",
  attention: "止まっていること",
  activities: "最近の動き",
  objectives: "目標・範囲・完了条件",
};

// 選ばれていないタブは描画しない。要件別と目標は開いたときに初めて取得する。
export function ProjectDetailTabs({
  projectId,
  value,
  onValueChange,
  attention,
  activities,
}: {
  projectId: number;
  value: ProjectDetailTab;
  onValueChange: (value: string) => void;
  attention: ReactNode;
  activities: ReactNode;
}) {
  return (
    <Tabs value={value} onValueChange={onValueChange} className="gap-4">
      <TabsList
        aria-label="詳しい情報"
        variant="line"
        wrap
        className="w-full justify-start border-b [&>[role=tab]]:flex-none"
      >
        {PROJECT_DETAIL_TABS.map((tab) => (
          <TabsTrigger key={tab} value={tab}>
            {labels[tab]}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="requirements">
        <FeaturePanel name={labels.requirements}>
          <RequirementTrace projectId={projectId} />
        </FeaturePanel>
      </TabsContent>
      <TabsContent value="attention">
        <Card>
          <CardContent>{attention}</CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="activities">
        <Card>
          <CardContent>{activities}</CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="objectives">
        <FeaturePanel name={labels.objectives}>
          <ProjectObjectivesCard projectId={projectId} />
        </FeaturePanel>
      </TabsContent>
    </Tabs>
  );
}

// 環境の設定で無効な機能は何も描画しないため、空のタブに理由を示す。
function FeaturePanel({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  return (
    <>
      <div className="peer">{children}</div>
      <p className="hidden text-muted-foreground peer-empty:block">
        「{name}」は、この環境では有効になっていません。
      </p>
    </>
  );
}

export function ProjectRecentActivities({
  projectId,
  items,
}: {
  projectId: number;
  items: ProjectActivity[];
}) {
  const rowClass =
    "grid gap-x-4 gap-y-1 px-2 py-3 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring @min-[40rem]/overview:grid-cols-[8rem_8rem_minmax(0,1fr)] @min-[40rem]/overview:items-baseline";
  const targets = useActivityTargets(projectId, items);
  if (items.length === 0)
    return (
      <p className="text-sm text-muted-foreground">最近の変更はありません。</p>
    );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground">最新{items.length}件</p>
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="ml-auto h-auto min-h-7 max-w-full shrink -mr-2.5 whitespace-normal"
        >
          <Link href={`/projects/joined/${projectId}/activities`}>
            すべて表示
          </Link>
        </Button>
      </div>
      <ul className="mt-1 divide-y border-y">
        {items.map((item, index) => {
          const { href, fallback } = activityDestination(
            projectId,
            item,
            targets,
          );
          const body = (
            <>
              <time
                dateTime={item.occurred_at}
                className="text-xs text-muted-foreground"
              >
                {formatDateTime(item.occurred_at)}
              </time>
              <span className="text-xs text-muted-foreground">
                {item.actor_name ?? "システム"}
              </span>
              <span className="min-w-0 break-words">
                <span className="font-medium">{item.code}</span>{" "}
                {item.title !== item.code ? (
                  <span className="text-muted-foreground">{item.title} · </span>
                ) : null}
                {activityDescription(item)}
              </span>
            </>
          );
          return (
            <li
              key={`${item.kind}:${item.target_id}:${item.occurred_at}:${index}`}
            >
              {href ? (
                <Link href={href} className={rowClass}>
                  {body}
                  {fallback && "（定義書を開く）"}
                </Link>
              ) : (
                <span aria-busy="true" className={rowClass}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

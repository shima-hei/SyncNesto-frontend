"use client";

import { useRef, useState, useSyncExternalStore } from "react";

import { NotificationSummary } from "@/components/shared/notifications/notification-summary";
import { PageHeader } from "@/components/shared/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useUrlTabState } from "@/hooks/use-url-tab-state";

import { useCompleteTodo } from "../../hooks/use-complete-todo";
import { useHomeProjects } from "../../hooks/use-home";
import { useHomeWork, type HomeWork } from "../../hooks/use-home-work";
import { formatLongDate } from "../../lib/home-display";
import { homeGreeting } from "../../lib/home-work";
import { AllWorkSection } from "../sections/all-work-section";
import { DueChartSection } from "../sections/due-chart-section";
import { FirstWorkSection } from "../sections/first-work-section";
import { HomeProjectsSection } from "../sections/home-projects-section";

// 文字を大きくして横に並ばない幅では、縦に積む。
const narrowToggleGroup =
  "@max-[16rem]/home:flex-col @max-[16rem]/home:items-stretch @max-[16rem]/home:gap-1 @max-[16rem]/home:[&>*]:rounded-lg! @max-[16rem]/home:[&>*]:border-l!";
const HOME_VIEWS = ["briefing", "work"] as const;
const subscribeNothing = () => () => {};

export function HomePage() {
  const { user } = useAuth();
  const [timezone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const [view, setView] = useUrlTabState({
    values: HOME_VIEWS,
    defaultValue: "briefing",
    paramName: "view",
    clearOnTabChange: ["work"],
  });
  // あいさつは端末の時刻で決めるため、サーバー描画では出さない。
  const greeting = useSyncExternalStore(
    subscribeNothing,
    () => homeGreeting(new Date().getHours()),
    () => null,
  );
  const canReview = user?.user_type === "internal" && !user.demo;
  const work = useHomeWork(timezone, canReview);
  const projects = useHomeProjects(timezone);
  const workRef = useRef<HTMLElement>(null);
  // 完了した行が消えてフォーカスを失ったときだけ、一覧の先頭へ戻す。
  const completion = useCompleteTodo(() => {
    requestAnimationFrame(() => {
      if (document.activeElement === document.body)
        workRef.current?.focus({ preventScroll: true });
    });
  });
  const name = user ? `${user.name}さん` : "";

  return (
    <div className="@container/home flex w-full max-w-[82rem] min-w-0 flex-col gap-6">
      <PageHeader
        title={
          view === "work"
            ? "すべての作業"
            : greeting
              ? `${greeting}${name ? `、${name}` : ""}`
              : name || "ホーム"
        }
        metadata={<HomeSummary work={work} />}
        actions={
          <ToggleGroup
            type="single"
            variant="outline"
            value={view}
            onValueChange={setView}
            aria-label="HOMEの表示"
            className={narrowToggleGroup}
          >
            <ToggleGroupItem value="briefing">ブリーフィング</ToggleGroupItem>
            <ToggleGroupItem value="work">
              すべての作業
              <span className="tabular-nums">{work.counts.all ?? "—"}</span>
            </ToggleGroupItem>
          </ToggleGroup>
        }
      />
      {view === "work" ? (
        <section ref={workRef} aria-label="すべての作業" tabIndex={-1}>
          <AllWorkSection
            work={work}
            timezone={timezone}
            canReview={canReview}
            completion={completion}
          />
        </section>
      ) : (
        <div className="grid min-w-0 gap-4 @min-[56rem]/home:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <section
            ref={workRef}
            id="my-work"
            aria-label="自分の作業"
            tabIndex={-1}
            className="min-w-0 scroll-mt-4"
          >
            <FirstWorkSection work={work} completion={completion} />
          </section>
          <DueChartSection work={work} />
          <HomeProjectsSection query={projects} />
          <Card className="h-full">
            <CardContent>
              <NotificationSummary
                title="新しい知らせ"
                pageSize={3}
                unreadOnly
              />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function HomeSummary({ work }: { work: HomeWork }) {
  if (!work.isReady || !work.today)
    return <p className="min-h-6 text-sm text-muted-foreground" />;
  const overdue = work.dueCounts.overdue;
  const dueToday = work.dueCounts.days[0]?.count ?? 0;
  return (
    <p className="min-h-6 text-sm leading-6 text-muted-foreground">
      <time dateTime={work.today}>{formatLongDate(work.today)}</time>
      <span aria-hidden>　</span>
      {work.missing.length > 0 ? "取得できた範囲では、" : null}
      {overdue > 0 ? (
        <>
          期限を過ぎた作業が
          <strong className="font-semibold text-[var(--status-warning-fg)]">
            {overdue}件
          </strong>
          {dueToday > 0 ? "、" : ""}
        </>
      ) : null}
      {dueToday > 0 ? (
        <>
          今日が期限の作業が
          <strong className="font-semibold text-foreground">
            {dueToday}件
          </strong>
        </>
      ) : null}
      {overdue + dueToday > 0 ? "あります。" : "今日までの作業はありません。"}
    </p>
  );
}

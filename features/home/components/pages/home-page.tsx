"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

import { NotificationSummary } from "@/components/shared/notifications/notification-summary";
import { PageHeader } from "@/components/shared/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useMyWork, useTimezone } from "@/features/my-work/hooks/use-my-work";
import { useWorkActions } from "@/features/my-work/hooks/use-work-actions";
import type { MyWorkRead } from "@/lib/api/generated/model";

import { useHomeProjects } from "../../hooks/use-home";
import { formatLongDate, homeGreeting } from "../../lib/home-display";
import { DueChartSection } from "../sections/due-chart-section";
import { FirstWorkSection } from "../sections/first-work-section";
import { HomeProjectsSection } from "../sections/home-projects-section";

const FIRST_WORK_COUNT = 3;
const subscribeNothing = () => () => {};

export function HomePage() {
  const { user } = useAuth();
  const router = useRouter();
  const timezone = useTimezone();
  // あいさつは端末の時刻で決めるため、サーバー描画では出さない。
  const greeting = useSyncExternalStore(
    subscribeNothing,
    () => homeGreeting(new Date().getHours()),
    () => null,
  );
  const work = useMyWork({ timezone, page_size: FIRST_WORK_COUNT });
  const projects = useHomeProjects(timezone);
  const workRef = useRef<HTMLElement>(null);
  // 以前のメニューのブックマークを、新しい画面へ移す。
  useEffect(() => {
    if (window.location.hash === "#my-work") router.replace("/my-work");
  }, [router]);
  // 完了した行が消えてフォーカスを失ったときだけ、一覧の先頭へ戻す。
  const actions = useWorkActions(() => {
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
          greeting ? `${greeting}${name ? `、${name}` : ""}` : name || "ホーム"
        }
        metadata={<HomeSummary work={work.data} />}
      />
      <div className="grid min-w-0 gap-4 @min-[56rem]/home:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section
          ref={workRef}
          aria-label="まずやること"
          tabIndex={-1}
          className="min-w-0"
        >
          <FirstWorkSection query={work} actions={actions} />
        </section>
        <DueChartSection query={work} />
        <HomeProjectsSection query={projects} />
        <Card className="h-full">
          <CardContent>
            <NotificationSummary title="新しい知らせ" pageSize={3} unreadOnly />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function HomeSummary({ work }: { work: MyWorkRead | undefined }) {
  if (!work) return <p className="min-h-6 text-sm text-muted-foreground" />;
  const { overdue, today: dueToday } = work.group_counts;
  return (
    <p className="min-h-6 text-sm leading-6 text-muted-foreground">
      <time dateTime={work.today}>{formatLongDate(work.today)}</time>
      <span aria-hidden>　</span>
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

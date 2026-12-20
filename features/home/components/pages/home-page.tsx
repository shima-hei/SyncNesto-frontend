"use client";

import { useState } from "react";

import { PageHeader } from "@/components/shared/layout/page-header";
import { NotificationSummary } from "@/components/shared/notifications/notification-summary";
import { SectionLinks } from "@/components/shared/navigation/section-links";
import { useAuth } from "@/features/auth/providers/auth-provider";

import {
  useHomeProjects,
  useHomeQaTodo,
  useHomeTasks,
} from "../../hooks/use-home";
import { formatCalendarDate } from "../../lib/home-display";
import { HomeProjectsSection } from "../sections/home-projects-section";
import { HomeRequirementWorkSection } from "../sections/home-requirement-work-section";
import { TodayTodoQaSection } from "../sections/today-todo-qa-section";
import { TodayWorkSection } from "../sections/today-work-section";

export function HomePage() {
  const { user } = useAuth();
  const [timezone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const tasksQuery = useHomeTasks(timezone);
  const projectsQuery = useHomeProjects(timezone);
  const qaTodoQuery = useHomeQaTodo(timezone);
  const today = tasksQuery.data?.today ?? projectsQuery.data?.today;

  return (
    <div className="@container/home flex w-full min-w-0 flex-col gap-6">
      <PageHeader
        title="ホーム"
        actions={
          today ? (
            <time dateTime={today} className="text-sm text-muted-foreground">
              {formatCalendarDate(today, true)}
            </time>
          ) : null
        }
      />
      <SectionLinks
        sections={[
          { id: "my-work", name: "自分の作業" },
          { id: "home-notifications", name: "通知" },
          { id: "home-projects", name: "参加プロジェクト" },
        ]}
      />
      <section
        id="my-work"
        aria-label="自分の作業"
        tabIndex={-1}
        className="grid min-w-0 scroll-mt-4 gap-6"
      >
        <TodayWorkSection query={tasksQuery} />
        <TodayTodoQaSection query={qaTodoQuery} />
        {user?.user_type === "internal" && !user.demo ? (
          <HomeRequirementWorkSection />
        ) : null}
      </section>
      <section
        id="home-notifications"
        tabIndex={-1}
        className="min-w-0 scroll-mt-20 border-t pt-4"
        aria-label="通知"
      >
        <NotificationSummary />
      </section>
      <section
        id="home-projects"
        tabIndex={-1}
        className="min-w-0 scroll-mt-20 border-t pt-4"
        aria-label="参加プロジェクト"
      >
        <HomeProjectsSection query={projectsQuery} />
      </section>
    </div>
  );
}

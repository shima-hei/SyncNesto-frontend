"use client";

import { useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { PageHeader } from "@/components/shared/layout/page-header";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/features/auth/providers/auth-provider";

import { useMyWork, useTimezone, useWaiting } from "../../hooks/use-my-work";
import { useWorkActions } from "../../hooks/use-work-actions";
import { WORK_KINDS, readWorkState } from "../../lib/my-work";
import { PlanSection } from "../sections/plan-section";
import { TodoAddForm } from "../sections/todo-add-form";
import { WaitingSection } from "../sections/waiting-section";
import { WorkListSection } from "../sections/work-list-section";
import { ActionError } from "../shared/action-error";
import { WorkFilters } from "../shared/work-filters";

const PAGE_SIZE = 50;

export function MyWorkPage() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const timezone = useTimezone();
  const listRef = useRef<HTMLDivElement>(null);
  const state = readWorkState(searchParams);
  const { view, projectId } = state;
  // ゲストにはToDoとレビューがないため、選択肢にも出さない。
  const isInternal = user?.user_type === "internal";
  const kinds = WORK_KINDS.filter(
    (value) => isInternal || value === "task" || value === "qa",
  );
  const kind = kinds.find((value) => value === state.kind);
  const waitingKind = kind === "qa" || kind === "review" ? kind : undefined;
  const filter = { timezone, kind, project_id: projectId ?? undefined };
  const page = view === "list" ? state.page : 1;
  const work = useMyWork({ ...filter, page, page_size: PAGE_SIZE });
  const waiting = useWaiting({
    timezone,
    kind: waitingKind,
    project_id: projectId ?? undefined,
    page: view === "waiting" ? state.page : 1,
    page_size: PAGE_SIZE,
  });
  // 完了した行が消えてフォーカスを失ったときだけ、一覧の先頭へ戻す。
  const actions = useWorkActions(() => {
    requestAnimationFrame(() => {
      if (document.activeElement === document.body)
        listRef.current?.focus({ preventScroll: true });
    });
  });

  const update = (values: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("page");
    for (const [key, value] of Object.entries(values)) {
      if (value === null) params.delete(key);
      else params.set(key, value);
    }
    const text = params.toString();
    router.replace(text ? `/my-work?${text}` : "/my-work", { scroll: false });
  };
  const changePage = (next: number) => {
    update({ page: next === 1 ? null : String(next) });
    listRef.current?.focus();
    listRef.current?.scrollIntoView({ block: "start" });
  };

  const counts = work.data?.kind_counts;
  const total = counts
    ? kinds.reduce((sum, value) => sum + counts[value], 0)
    : undefined;
  const source = view === "waiting" ? waiting : work;
  const todoProjects = work.data?.projects.filter((row) => row.can_add_todo);

  return (
    <div className="flex w-full max-w-[90rem] min-w-0 flex-col gap-4">
      <PageHeader
        title="自分の作業"
        description="参加している案件で、自分が対応するものと相手を待っているものをまとめて見られます。"
      />
      <Tabs
        value={view}
        onValueChange={(value) =>
          update({ view: value === "list" ? null : value })
        }
        className="gap-4"
      >
        <TabsList variant="line" aria-label="自分の作業の表示">
          <TabsTrigger value="list">
            一覧<span className="tabular-nums">{total ?? "—"}</span>
          </TabsTrigger>
          <TabsTrigger value="plan">予定</TabsTrigger>
          <TabsTrigger value="waiting">
            相手待ち
            <span className="tabular-nums">
              {work.data?.waiting_total ?? "—"}
            </span>
          </TabsTrigger>
        </TabsList>
        <WorkFilters
          kinds={
            view === "waiting"
              ? kinds.filter((value) => value === "qa" || value === "review")
              : kinds
          }
          kind={view === "waiting" ? waitingKind : kind}
          counts={source.data?.kind_counts}
          projects={source.data?.projects}
          projectId={projectId}
          onChange={update}
        />
        <ActionError message={actions.error} />
        <div
          ref={listRef}
          tabIndex={-1}
          className="min-w-0 scroll-mt-4 outline-none"
        >
          <TabsContent value="list" className="flex flex-col gap-4">
            {work.data && user && todoProjects?.length ? (
              <TodoAddForm
                projects={todoProjects}
                projectId={projectId}
                today={work.data.today}
                userId={user.id}
              />
            ) : null}
            <WorkListSection
              query={work}
              actions={actions}
              isFiltered={kind !== undefined || projectId !== null}
              onPageChange={changePage}
            />
          </TabsContent>
          <TabsContent value="plan">
            {work.data ? (
              <PlanSection
                state={{ ...state, kind }}
                today={work.data.today}
                filter={filter}
                actions={actions}
                onChange={update}
              />
            ) : work.isError ? (
              <DataLoadError
                resourceName="予定"
                error={work.error}
                onRetry={() => void work.refetch()}
                isRetrying={work.isFetching}
              />
            ) : (
              <Skeleton className="h-96 w-full" />
            )}
          </TabsContent>
          <TabsContent value="waiting">
            <WaitingSection query={waiting} onPageChange={changePage} />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}

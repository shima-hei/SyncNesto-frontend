"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import {
  MutationFeedback,
  mutationFailure,
} from "@/components/shared/forms/mutation-feedback";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { canCreateTask } from "@/features/auth/utils/authorization";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { TaskStatusBadge } from "@/features/tasks/components/shared/task-badges";
import { AppliedFilters } from "@/components/shared/filters/applied-filters";
import { LinkCandidateResults } from "../shared/link-candidate-results";
import { TaskForm } from "@/features/tasks/components/forms/task-form";
import { TaskDuplicateCheck } from "@/features/tasks/components/shared/task-duplicate-check";
import {
  mergeTaskFormDraft,
  type TaskFormDraft,
} from "@/features/tasks/lib/task-form-draft";
import { invalidateTaskList } from "@/features/tasks/lib/task-cache";
import { useUnverifiedCreation } from "@/hooks/use-unverified-creation";
import { readStoredDraft } from "@/lib/draft/draft-storage";
import {
  defaultTaskFormValues,
  toTaskCreate,
} from "@/features/tasks/lib/task-mappers";
import type { TaskFormValues } from "@/features/tasks/types/task-form";
import {
  linkCaseIssueProjectsProjectIdTestDesignsDesignIdCasesCaseIdIssuesPost as linkIssue,
  listCaseIssuesProjectsProjectIdTestDesignsDesignIdCasesCaseIdIssuesGet as listIssues,
  unlinkCaseIssueProjectsProjectIdTestDesignsDesignIdCasesCaseIdIssuesLinkIdDelete as unlinkIssue,
} from "@/lib/api/generated/test-issues/test-issues";
import {
  createTaskProjectsProjectIdTasksPost as createTask,
  listTasksProjectsProjectIdTasksGet as listTasks,
} from "@/lib/api/generated/tasks/tasks";
import type {
  TestCaseRead,
  TestExecutionRead,
} from "@/lib/api/generated/model";
import { formatDateTime } from "@/lib/format/date";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import { cn } from "@/lib/utils";
import { useConfirmAction } from "../../hooks/use-confirm-action";
import type { CaseSource } from "../../lib/case-diff";

export function CaseIssues({
  projectId,
  designId,
  testCase,
  source,
  editable,
  origin,
  onShowExecution,
}: {
  projectId: number;
  designId: number;
  testCase: TestCaseRead;
  source: CaseSource;
  editable: boolean;
  origin: TestExecutionRead | null | undefined;
  onShowExecution: (id: string) => void;
}) {
  const client = useQueryClient();
  const { user } = useAuth();
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const { confirm, confirmDialogProps } = useConfirmAction();
  const [searchOpen, setSearchOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const unlinkButton = useRef<HTMLButtonElement>(null);
  const [uncertain, setUncertain] = useState<{
    caseId: string;
    taskId: number;
    taskCode: string;
  } | null>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const [search, setSearch] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [page, setPage] = useState(1);
  const query = search.trim();
  function changeSearch(value: string) {
    setSearch(value);
    setPage(1);
  }
  const [busy, setBusy] = useState(false);
  const draftScope = [
    "task",
    projectId,
    "case-issue",
    designId,
    testCase.id,
    testCase.executed_at ?? "unrun",
  ].join(":");
  const check = useUnverifiedCreation(user?.id, draftScope);
  const [startup, setStartup] = useState<{
    scope: string;
    values: TaskFormValues;
  }>();
  const savedInput = startup?.scope === draftScope ? startup.values : undefined;
  const [createdTask, setCreatedTask] = useState<{
    id: number;
    task_code: string;
    originId: string | null;
  } | null>(null);
  const key = ["case-issues", projectId, designId, testCase.id];
  const issues = useQuery({
    queryKey: key,
    queryFn: () => listIssues(projectId, designId, testCase.id),
  });
  const candidates = useQuery({
    queryKey: ["bug-task-candidates", projectId, query, page],
    queryFn: () =>
      listTasks(projectId, {
        page,
        page_size: 100,
        task_type: "bug",
        q: query || undefined,
      }),
    enabled: searchOpen && issues.isSuccess,
    retry: false,
  });
  const canLink =
    editable && origin !== undefined && issues.isSuccess && !issues.isFetching;
  const canCreate = editable && canCreateTask(currentProjectRole);
  const pattern = source.pattern ? ` ${source.pattern.code}` : "";
  const contextText = [
    `テスト項目: ${source.item.code}${pattern}`,
    `対象画面・機能: ${source.item.target_feature || "－"}`,
    `テスト内容: ${source.item.content || "－"}`,
    `実行結果: ${testCase.actual_result || "－"}`,
    `実行日時: ${origin ? formatDateTime(origin.executed_at) : "－"}`,
    `実行者: ${origin?.executed_by_name || "－"}`,
  ].join("\n");
  const initialValues: TaskFormValues = {
    ...defaultTaskFormValues,
    title: `[${source.item.code}${pattern}] ${source.item.content || "不具合"}`,
    description: contextText,
    taskType: "bug",
    status: "backlog",
    reporterId: user?.id ? String(user.id) : "",
  };
  async function refresh() {
    await client.invalidateQueries({ queryKey: key });
    await client.invalidateQueries({
      queryKey: ["design-issues", projectId, designId],
    });
    await client.invalidateQueries({
      queryKey: ["test-progress", projectId, designId],
    });
    await client.invalidateQueries({
      queryKey: ["issue-test-cases", projectId],
    });
  }
  async function linkTask(taskId: number, originId: string | null) {
    const existing = issues.data?.find((row) => row.task_id === taskId);
    if (existing) {
      if (
        existing.case_id === testCase.id &&
        existing.origin_execution_id === originId
      ) {
        await refresh();
        return;
      }
      throw new Error("このIssueは別の実行に紐付いています。");
    }
    try {
      await linkIssue(projectId, designId, testCase.id, {
        task_id: taskId,
        origin_execution_id: originId,
      });
    } catch (error) {
      const failure = mutationFailure(error);
      if (failure !== "unknown" && failure !== "conflict") throw error;
      // A matching title does not prove that an Issue was linked to this run.
      const read = await issues.refetch();
      if (
        !read.isSuccess ||
        !read.data.some(
          (row) =>
            row.case_id === testCase.id &&
            row.task_id === taskId &&
            row.origin_execution_id === originId,
        )
      )
        throw error;
    }
    await refresh();
  }
  async function attach(taskId: number) {
    if (!canLink || busy) return;
    setBusy(true);
    setUncertain(null);
    try {
      await linkTask(taskId, origin?.id ?? null);
      setSearchOpen(false);
      if (createdTask?.id === taskId) setCreatedTask(null);
      toast.success("Issueを紐付けました");
    } catch (error) {
      toast.error(
        mutationFailure(error) === "unknown"
          ? "紐付け結果を確認できません。関連Issueを確認してください。"
          : getApiErrorMessage(error, "紐付けられませんでした。"),
      );
      throw error;
    } finally {
      setBusy(false);
    }
  }
  async function finishCreation(task: NonNullable<typeof createdTask>) {
    try {
      await linkTask(task.id, task.originId);
      setCreatedTask(null);
      setCreateOpen(false);
      toast.success("Issueを作成して紐付けました");
    } catch {
      toast.error("Issueは作成済みです。紐付け結果を確認してください。");
    } finally {
      setBusy(false);
    }
  }

  const issueLoadError = issues.isError && (
    <DataLoadError
      resourceName="関連Issue"
      error={issues.error}
      isRetrying={issues.isFetching}
      onRetry={() => void issues.refetch()}
    />
  );
  return (
    <section className="space-y-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          ref={heading}
          tabIndex={-1}
          className="scroll-my-2 rounded-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring"
        >
          関連Issue{issues.isSuccess && ` ${issues.data.length}件`}
        </h3>
        {editable && (
          <div className="flex flex-wrap gap-2">
            <Button
              ref={searchButton}
              size="sm"
              variant="outline"
              className="transition-colors"
              disabled={!canLink || busy}
              onClick={() => setSearchOpen(true)}
            >
              既存Issueを紐付け
            </Button>
            {canCreate && (
              <Button
                ref={createButton}
                size="sm"
                className="transition-colors"
                disabled={!canLink || busy}
                onClick={() => setCreateOpen(true)}
              >
                Issueを作成
              </Button>
            )}
          </div>
        )}
      </div>
      {issues.isLoading && <p className="text-sm">読み込み中…</p>}
      {uncertain?.caseId === testCase.id && (
        <div role="alert" className="text-sm wrap-anywhere">
          <MutationFeedback
            announce={false}
            state="unknown"
            label="解除の結果を確認してください"
          />
          {issues.isSuccess && !issues.isFetching && !busy && (
            <p>
              {uncertain.taskCode} は現在
              {issues.data.some((issue) => issue.task_id === uncertain.taskId)
                ? "紐付け済みです。"
                : "紐付けられていません。"}
            </p>
          )}
        </div>
      )}
      {!searchOpen && !createOpen && issueLoadError}
      {editable && origin === undefined && (
        <p className="text-sm text-muted-foreground">
          表示中の実行と履歴が一致すると、Issueを作成・紐付けできます。
        </p>
      )}
      {issues.isSuccess && issues.data.length === 0 && (
        <p className="text-sm text-muted-foreground">
          関連Issueはありません。NGでもIssue作成は必須ではありません。
        </p>
      )}
      {issues.isSuccess &&
        issues.data.map((issue) => (
          <div
            key={issue.id}
            className="flex flex-wrap items-center gap-3 rounded border p-3 text-sm"
          >
            <Link
              href={`/projects/joined/${projectId}/tasks/${issue.task_id}`}
              className="min-w-0 font-medium wrap-anywhere underline"
            >
              {issue.task_code} {issue.title}
            </Link>
            <TaskStatusBadge status={issue.status} />
            {issue.origin_execution_id && (
              <button
                type="button"
                className="underline"
                onClick={() => {
                  if (issue.origin_execution_id)
                    onShowExecution(issue.origin_execution_id);
                }}
              >
                起票元の実行を見る
              </button>
            )}
            {editable && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={(event) => {
                  unlinkButton.current = event.currentTarget;
                  confirm({
                    title: "Issueの紐付けを解除しますか？",
                    description: `${issue.task_code} のタスク本体は削除されません。`,
                    confirmLabel: "紐付けを解除",
                    onConfirm: async () => {
                      setBusy(true);
                      setUncertain(null);
                      try {
                        await unlinkIssue(
                          projectId,
                          designId,
                          testCase.id,
                          issue.id,
                        );
                      } catch (error) {
                        if (mutationFailure(error) === "unknown") {
                          setUncertain({
                            caseId: testCase.id,
                            taskId: issue.task_id,
                            taskCode: issue.task_code,
                          });
                        } else {
                          toast.error(
                            getApiErrorMessage(
                              error,
                              "紐付けを解除できませんでした。",
                            ),
                          );
                        }
                      } finally {
                        await refresh();
                        setBusy(false);
                      }
                    },
                  });
                }}
              >
                解除
              </Button>
            )}
          </div>
        ))}
      <Dialog
        open={searchOpen}
        onOpenChange={(open) => {
          if (!busy) setSearchOpen(open);
        }}
      >
        <DialogContent
          className="max-h-[85vh] overflow-auto wrap-anywhere sm:max-w-xl"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            searchButton.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>既存Issueを紐付け</DialogTitle>
            <DialogDescription>
              同じプロジェクトの不具合タスクを検索します。
            </DialogDescription>
          </DialogHeader>
          {issueLoadError}
          <div className="min-w-0 space-y-2">
            <Input
              ref={input}
              aria-label="Issueを検索"
              placeholder="ID・タイトル・説明で検索"
              value={search}
              onChange={(event) => changeSearch(event.target.value)}
            />
            <AppliedFilters
              filters={
                query
                  ? [
                      {
                        key: "q",
                        label: "検索 · " + query,
                        onRemove: () => changeSearch(""),
                      },
                    ]
                  : []
              }
              onReset={() => changeSearch("")}
              returnFocus={() => input.current?.focus()}
            />
          </div>
          {issues.isSuccess && (
            <LinkCandidateResults
              key={`${query}:${page}`}
              name="Issue"
              result={candidates}
              existing={new Set(issues.data.map((issue) => issue.task_id))}
              disabled={busy || !canLink}
              onRetry={() => {
                input.current?.focus();
                void candidates.refetch();
              }}
              onPageChange={(next) => {
                setPage(next);
                input.current?.focus();
              }}
              renderCandidate={(task) => (
                <>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {task.task_code}
                    <TaskStatusBadge status={task.status} />
                  </div>
                  {task.title}
                </>
              )}
              actionLabel="紐付け"
              onLink={(task) => void attach(task.id).catch(() => undefined)}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (busy) return;
          setCreateOpen(open);
          if (!open && !check.title) setStartup(undefined);
        }}
      >
        <DialogContent
          className={cn(
            "max-h-[calc(100dvh-2rem)] overflow-y-auto p-4 wrap-anywhere sm:p-6",
            check.title || createdTask
              ? "sm:max-w-xl"
              : "w-[min(96vw,1280px)] sm:max-w-none",
          )}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            createButton.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle className="pr-6">
              {createdTask
                ? "作成済みIssueの紐付け"
                : check.title
                  ? "Issueの作成結果を確認"
                  : "Issueを作成"}
            </DialogTitle>
            <DialogDescription>
              {createdTask
                ? "作成したタスクとこのケースの紐付け状況を確認します。"
                : check.title
                  ? "再度作成する前に、同名のタスクを確認してください。"
                  : "テスト内容と表示中の実行情報を初期入力しています。作成後にこのケースへ紐付けます。"}
            </DialogDescription>
          </DialogHeader>
          {issueLoadError}
          {createdTask ? (
            <div className="space-y-3 text-sm">
              <p role="status">
                <Link
                  className="underline"
                  target="_blank"
                  rel="noopener"
                  href={`/projects/joined/${projectId}/tasks/${createdTask.id}`}
                >
                  {createdTask.task_code}（別タブ）
                </Link>
                は作成済みです。
                {busy
                  ? "紐付け中…"
                  : (origin?.id ?? null) !== createdTask.originId
                    ? "起票時の実行と異なるため、紐付けを停止しています。"
                    : "紐付けだけを再試行できます。"}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={
                    busy ||
                    !canLink ||
                    (origin?.id ?? null) !== createdTask.originId
                  }
                  onClick={() => {
                    setBusy(true);
                    void finishCreation(createdTask);
                  }}
                >
                  紐付けを再試行
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setCreatedTask(null);
                    setCreateOpen(false);
                  }}
                >
                  作成済みのタスクを確認して閉じる
                </Button>
              </div>
            </div>
          ) : check.title ? (
            <TaskDuplicateCheck
              projectId={projectId}
              title={check.title}
              intent="case-issue"
              storageError={check.storageError}
              onResume={() => {
                if (!savedInput) {
                  try {
                    const draft = readStoredDraft<TaskFormDraft>(
                      user?.id,
                      draftScope,
                    );
                    if (draft)
                      setStartup({
                        scope: draftScope,
                        values: mergeTaskFormDraft(draft.values, initialValues),
                      });
                  } catch {
                    toast.error(
                      "下書きを読み込めません。端末の保存設定を確認してください。",
                    );
                    return;
                  }
                }
                check.record(null);
              }}
            />
          ) : (
            <TaskForm
              key={draftScope}
              draftScope={draftScope}
              startupValues={savedInput}
              mode="create"
              projectId={projectId}
              fullWidth
              initialValues={initialValues}
              isPending={busy}
              onSubmit={async (values, onSaved) => {
                setBusy(true);
                try {
                  if (!canLink) {
                    throw new Error(
                      "実行履歴と関連Issueを確認してから再試行してください。",
                    );
                  }
                  const created = await createTask(projectId, {
                    ...toTaskCreate(values, user?.id),
                    task_type: "bug",
                  });
                  const task = {
                    id: created.id,
                    task_code: created.task_code,
                    originId: origin?.id ?? null,
                  };
                  setCreatedTask(task);
                  setStartup(undefined);
                  onSaved?.();
                  void invalidateTaskList(client, projectId);
                  void client.invalidateQueries({
                    queryKey: ["bug-task-candidates", projectId],
                  });
                  await finishCreation(task);
                } catch (error) {
                  setBusy(false);
                  if (canLink && mutationFailure(error) === "unknown") {
                    setStartup({ scope: draftScope, values });
                    check.record(values.title);
                  } else
                    toast.error(
                      error instanceof Error
                        ? error.message
                        : "Issueを作成できませんでした",
                    );
                  throw error;
                }
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        {...confirmDialogProps}
        returnFocus={() =>
          unlinkButton.current?.isConnected && !unlinkButton.current.disabled
            ? unlinkButton.current
            : heading.current
        }
      />
    </section>
  );
}

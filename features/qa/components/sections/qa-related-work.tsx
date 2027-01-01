"use client";

import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { smartLinkKind } from "@/components/shared/smart-links/smart-link-kind";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  canCreateRequirement,
  canCreateTask,
  canEditTodo,
} from "@/features/auth/utils/authorization";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { TodoList } from "@/features/todos/components/todo-list";
import { useRefreshTodos, useTodos } from "@/features/todos/hooks/use-todos";
import { ApiError } from "@/lib/api/error";
import {
  createRequirementFromQaProjectsProjectIdQaItemsQaIdPromoteToRequirementPost as createRequirementFromQa,
  createTaskFromQaProjectsProjectIdQaItemsQaIdTasksPost as createTaskFromQa,
  createTodoFromQaProjectsProjectIdQaItemsQaIdTodosPost as createTodoFromQa,
  listQaLinksProjectsProjectIdQaItemsQaIdLinksGet as listQaLinks,
} from "@/lib/api/generated/qa/qa";
import type { QaItemRead, QaLinkRead } from "@/lib/api/generated/model";
import { smartLinkPath } from "@/lib/smart-links/reference";

import { qaKeys } from "../../lib/qa-keys";

const RELATION_LABELS: Record<QaLinkRead["relation_type"], string | null> = {
  related: null,
  task_created: "タスク化",
  requirement_created: "要件へ反映",
};

type Conversion = "task" | "requirement";

const CONVERSIONS: Record<
  Conversion,
  { title: string; description: string; label: string }
> = {
  task: {
    title: "タスク化しますか？",
    description:
      "件名・質問・回答を引き継いでタスクを作成し、このQ&Aに関連付けます。担当は回答者、期限は回答希望日です。",
    label: "タスク化",
  },
  requirement: {
    title: "要件へ反映しますか？",
    description:
      "紐付いた要件定義書に、件名・質問・回答を引き継いだ下書きの要件を作成し、このQ&Aに関連付けます。",
    label: "要件へ反映",
  },
};

function failureMessage(error: unknown) {
  const state = mutationFailure(error);
  if (state === "conflict")
    return "他の更新と競合しました。最新の内容を読み込みました。確認してからもう一度操作してください。";
  if (state === "error" && error instanceof ApiError) return error.message;
  return "処理を完了できませんでした。通信状況を確認し、結果を確かめてからもう一度お試しください。";
}

// 関連項目・関連ToDoと、タスク化・ToDo化・要件への反映（QA-006）。
export function QaRelatedWork({
  projectId,
  item,
  involved,
}: {
  projectId: number;
  item: QaItemRead;
  // 質問者・回答者・管理者。タスク化と要件への反映はサーバーでも同じ条件で確認する。
  involved: boolean;
}) {
  const cache = useQueryClient();
  const refreshTodos = useRefreshTodos(projectId);
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  // ToDoはゲストへ公開しないため、社内ユーザーにだけ出す。
  const internal = useAuth().user?.user_type === "internal";
  const links = useQuery({
    queryKey: qaKeys.links(projectId, item.id),
    queryFn: ({ signal }) => listQaLinks(projectId, item.id, { signal }),
  });
  const todos = useTodos(
    projectId,
    { target_kind: "qa_item", target_id: String(item.id) },
    internal,
  );
  const canTodo = internal && canEditTodo(currentProjectRole);
  const canTask = involved && canCreateTask(currentProjectRole);
  const canRequirement =
    involved &&
    Boolean(item.requirement_document) &&
    canCreateRequirement(currentProjectRole);
  const [confirm, setConfirm] = useState<Conversion | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const [pending, setPending] = useState<Conversion | "todo" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = () =>
    cache.invalidateQueries({ queryKey: qaKeys.all(projectId) });

  const convert = async () => {
    if (!confirm || pending) return;
    const kind = confirm;
    setPending(kind);
    setError(null);
    try {
      const latest =
        cache.getQueryData<QaItemRead>(qaKeys.detail(projectId, item.id)) ??
        item;
      if (kind === "task") {
        const result = await createTaskFromQa(projectId, item.id, {
          version: latest.version,
        });
        toast.success(`タスク ${result.task_code} を作成しました`);
      } else {
        const result = await createRequirementFromQa(projectId, item.id, {
          version: latest.version,
        });
        toast.success(`要件 ${result.requirement_code} を作成しました`);
      }
      setConfirm(null);
      await refresh();
    } catch (caught) {
      setConfirm(null);
      setError(failureMessage(caught));
      if (mutationFailure(caught) !== "error") await refresh();
    } finally {
      setPending(null);
    }
  };

  const createTodo = async () => {
    if (pending) return;
    setPending("todo");
    setError(null);
    try {
      await createTodoFromQa(projectId, item.id, {});
      toast.success("ToDoを作成しました（担当：自分）");
      await Promise.all([refreshTodos(), refresh()]);
    } catch (caught) {
      setError(failureMessage(caught));
    } finally {
      setPending(null);
    }
  };

  const actions = [
    canTask && { key: "task" as const, label: "タスク化" },
    canTodo && { key: "todo" as const, label: "ToDo化" },
    canRequirement && { key: "requirement" as const, label: "要件へ反映" },
  ].filter((action) => action !== false);

  return (
    <section
      aria-labelledby="qa-related-work"
      className="grid grid-cols-1 gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="qa-related-work" className="text-base font-semibold">
          関連項目・ToDo
        </h2>
        {actions.length ? (
          <div className="flex flex-wrap gap-2">
            {actions.map(({ key, label }) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant="outline"
                disabled={pending !== null}
                onClick={(event) => {
                  if (key === "todo") return void createTodo();
                  trigger.current = event.currentTarget;
                  setConfirm(key);
                }}
              >
                {pending === key ? <Spinner data-icon="inline-start" /> : null}
                {label}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-(--status-danger-fg)">
          {error}
        </p>
      ) : null}
      <div className="grid grid-cols-1 gap-2">
        <h3 className="text-sm font-medium">関連項目</h3>
        {links.isPending ? (
          <p className="text-sm text-muted-foreground">読み込み中…</p>
        ) : links.isError ? (
          <DataLoadError
            error={links.error}
            resourceName="関連項目"
            isRetrying={links.isFetching}
            onRetry={() => void links.refetch()}
          />
        ) : links.data.items.length ? (
          <ul className="divide-y">
            {links.data.items.map((link) => {
              const kind = smartLinkKind(link.target);
              const Icon = kind?.icon;
              const relation = RELATION_LABELS[link.relation_type];
              return (
                <li
                  key={link.id}
                  className="flex items-start gap-2 py-2 text-sm"
                >
                  {Icon ? (
                    <Icon
                      aria-hidden
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    />
                  ) : null}
                  <Link
                    href={smartLinkPath(link.target)}
                    className="min-w-0 flex-1 [overflow-wrap:anywhere] underline-offset-2 hover:underline"
                  >
                    <span className="sr-only">{kind?.label} </span>
                    {link.target.code ? (
                      <span className="mr-2 text-muted-foreground tabular-nums">
                        {link.target.code}
                      </span>
                    ) : null}
                    {link.target.title}
                  </Link>
                  {relation ? (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {relation}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            関連項目はありません。
          </p>
        )}
      </div>
      {internal ? (
        <div className="grid grid-cols-1 gap-2">
          <h3 className="text-sm font-medium">関連ToDo</h3>
          <TodoList
            projectId={projectId}
            query={todos}
            canEdit={canTodo}
            canPromote={canTodo && canCreateTask(currentProjectRole)}
            allowAdd={false}
            link={{ kind: "qa_item", id: String(item.id) }}
            label="このQ&AのToDo"
            emptyMessage="このQ&AのToDoはありません。"
          />
        </div>
      ) : null}
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && !pending && setConfirm(null)}
        title={confirm ? CONVERSIONS[confirm].title : ""}
        description={confirm ? CONVERSIONS[confirm].description : ""}
        confirmLabel={confirm ? CONVERSIONS[confirm].label : ""}
        isPending={pending !== null}
        returnFocus={() => trigger.current}
        onConfirm={convert}
      />
    </section>
  );
}

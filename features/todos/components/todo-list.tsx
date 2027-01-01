"use client";

import { PlusIcon } from "lucide-react";
import { useId, useRef, useState } from "react";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { ApiError } from "@/lib/api/error";
import { createTodoProjectsProjectIdTodosPost as createTodo } from "@/lib/api/generated/todos/todos";
import type { TodoLinkTarget } from "@/lib/api/generated/model";

import { useRefreshTodos, type useTodos } from "../hooks/use-todos";
import { isSubmitEnter } from "../lib/todo";
import { TodoRow } from "./todo-row";

export function TodoList({
  projectId,
  query,
  canEdit,
  canPromote,
  link,
  emptyMessage,
  label,
  allowAdd = true,
  highlightId,
}: {
  projectId: number;
  query: ReturnType<typeof useTodos>;
  canEdit: boolean;
  canPromote: boolean;
  // タスク詳細など、表示中の画面の対象。追加したToDoをここへ関連付ける。
  link?: TodoLinkTarget;
  emptyMessage: string;
  label: string;
  allowAdd?: boolean;
  highlightId?: number | null;
}) {
  if (query.isPending) return <Skeleton className="h-24 w-full" />;
  if (query.isError)
    return (
      <DataLoadError
        error={query.error}
        resourceName="ToDo"
        isRetrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  const { items, total } = query.data;
  return (
    <div className="grid grid-cols-1 gap-2">
      {items.length ? (
        <ul aria-label={label} className="divide-y">
          {items.map((todo) => (
            <TodoRow
              key={todo.id}
              projectId={projectId}
              todo={todo}
              canEdit={canEdit}
              canPromote={canPromote}
              context={link}
              highlighted={todo.id === highlightId}
            />
          ))}
        </ul>
      ) : (
        <EmptyState message={emptyMessage} className="py-2" />
      )}
      {total > items.length ? (
        <p className="text-xs text-muted-foreground">
          {total}件のうち、先頭の{items.length}件を表示しています。
        </p>
      ) : null}
      {canEdit && allowAdd ? (
        <TodoAddRow projectId={projectId} link={link} />
      ) : null}
    </div>
  );
}

// 1行で追加する。担当は自分、期限なし。失敗時は入力を残し、送信中は二重に送らない。
function TodoAddRow({
  projectId,
  link,
}: {
  projectId: number;
  link?: TodoLinkTarget;
}) {
  const refresh = useRefreshTodos(projectId);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const sending = useRef(false);
  const [title, setTitle] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const value = title.trim();
    if (!value || sending.current) return;
    sending.current = true;
    setPending(true);
    setError(null);
    try {
      await createTodo(projectId, { title: value, link: link ?? null });
      setTitle("");
      await refresh();
    } catch (caught) {
      setError(
        mutationFailure(caught) === "error" && caught instanceof ApiError
          ? caught.message
          : "追加できませんでした。通信状況を確認して、もう一度お試しください。",
      );
    } finally {
      sending.current = false;
      setPending(false);
      input.current?.focus();
    }
  };

  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap gap-2">
        <label htmlFor={id} className="sr-only">
          ToDoを追加
        </label>
        <Input
          ref={input}
          id={id}
          className="min-w-0 flex-[1_1_12rem]"
          value={title}
          maxLength={255}
          placeholder="ToDoを入力してEnter"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (!isSubmitEnter(event)) return;
            event.preventDefault();
            void submit();
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={pending || !title.trim()}
          onClick={() => void submit()}
        >
          {pending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <PlusIcon data-icon="inline-start" />
          )}
          追加
        </Button>
      </div>
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-xs text-(--status-danger-fg)"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

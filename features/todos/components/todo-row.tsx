"use client";

import { MoreHorizontalIcon, PencilIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { UserDisplay } from "@/components/shared/display/user-avatar";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { LinkTextarea } from "@/components/shared/smart-links/link-textarea";
import { LinkedText } from "@/components/shared/smart-links/linked-text";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { TodoAssigneeField } from "@/features/qa/components/forms/qa-answerer-field";
import { ApiError } from "@/lib/api/error";
import {
  deleteTodoProjectsProjectIdTodosTodoIdDelete as deleteTodo,
  promoteTodoProjectsProjectIdTodosTodoIdPromoteToTaskPost as promoteTodo,
  updateTodoProjectsProjectIdTodosTodoIdPatch as updateTodo,
} from "@/lib/api/generated/todos/todos";
import type { TodoLinkTarget, TodoRead } from "@/lib/api/generated/model";
import { formatDate, formatDateTime } from "@/lib/format/date";
import { cn } from "@/lib/utils";

import { useRefreshTodos, useSetTodoDone } from "../hooks/use-todos";
import { todoLinkTarget, todoUpdatePayload } from "../lib/todo";
import { TodoLinks } from "./todo-links";
import { TodoNote } from "./todo-note";

const CONFLICT_MESSAGE =
  "他の更新と競合しました。最新の内容を読み込みました。入力内容は残っています。";

function failureMessage(error: unknown) {
  const state = mutationFailure(error);
  if (state === "conflict") return CONFLICT_MESSAGE;
  if (state === "error" && error instanceof ApiError) return error.message;
  return "保存できませんでした。通信状況を確認して、もう一度お試しください。";
}

export function TodoRow({
  projectId,
  todo,
  canEdit,
  canPromote,
  context,
  highlighted = false,
}: {
  projectId: number;
  todo: TodoRead;
  canEdit: boolean;
  canPromote: boolean;
  // 表示中の画面の対象。その画面自身への関連は出さない。
  context?: TodoLinkTarget;
  highlighted?: boolean;
}) {
  const refresh = useRefreshTodos(projectId);
  const setTodoDone = useSetTodoDone();
  const [toggling, setToggling] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<"delete" | "promote" | null>(null);
  const [dialogPending, setDialogPending] = useState(false);
  const promoted = todo.links.some(
    (link) => link.relation_type === "promoted_task",
  );

  const fail = async (error: unknown) => {
    setRowError(failureMessage(error));
    if (mutationFailure(error) === "conflict") await refresh();
  };

  const toggle = async (checked: boolean) => {
    if (toggling) return;
    setToggling(true);
    setRowError(null);
    try {
      await setTodoDone(projectId, todo, checked);
    } catch (error) {
      await fail(error);
    } finally {
      setToggling(false);
    }
  };

  const runDialog = async () => {
    setDialogPending(true);
    setRowError(null);
    try {
      if (dialog === "delete") {
        await deleteTodo(projectId, todo.id, { version: todo.version });
        toast.success("ToDoをごみ箱へ移しました");
      } else {
        const result = await promoteTodo(projectId, todo.id, {
          version: todo.version,
        });
        toast.success(
          `タスク ${result.task_code} を作成し、ToDoを完了にしました`,
        );
      }
      setDialog(null);
      await refresh();
    } catch (error) {
      setDialog(null);
      await fail(error);
    } finally {
      setDialogPending(false);
    }
  };

  const links = todo.links
    .filter((link) => link.kind !== context?.kind || link.id !== context.id)
    .map((link) => todoLinkTarget(projectId, link))
    .filter((link) => link !== null);

  return (
    <li
      id={`todo-${todo.id}`}
      tabIndex={highlighted ? -1 : undefined}
      aria-current={highlighted ? "true" : undefined}
      className={cn(
        "py-2",
        highlighted &&
          "-mx-2 rounded-md bg-accent px-2 ring-2 ring-ring/50 outline-none",
      )}
    >
      <div className="flex items-start gap-3">
        <Checkbox
          className="mt-1"
          checked={todo.is_done}
          // 保存中に無効化するとフォーカスが外れるため、二重の操作はtoggleで防ぐ。
          disabled={!canEdit}
          aria-busy={toggling}
          aria-label={`「${todo.title}」を${todo.is_done ? "未完了に戻す" : "完了にする"}`}
          onCheckedChange={(checked) => void toggle(checked === true)}
        />
        <div className="min-w-0 flex-1 space-y-1">
          <p
            className={cn(
              "text-sm [overflow-wrap:anywhere]",
              todo.is_done && "text-muted-foreground line-through",
            )}
          >
            <LinkedText text={todo.title} />
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <UserDisplay name={todo.assignee?.name} emptyLabel="担当なし" />
            {todo.due_date ? (
              <span
                className={cn(
                  todo.is_overdue && "font-medium text-(--status-warning-fg)",
                )}
              >
                {todo.is_overdue ? "期限超過 " : "期限 "}
                <time dateTime={todo.due_date}>
                  {formatDate(todo.due_date)}
                </time>
              </span>
            ) : null}
            {todo.is_done && todo.completed_at ? (
              <span>
                完了{" "}
                <time dateTime={todo.completed_at}>
                  {formatDateTime(todo.completed_at)}
                </time>
                {todo.completed_by ? `（${todo.completed_by.name}）` : ""}
              </span>
            ) : null}
          </div>
          <TodoLinks projectId={projectId} links={links} />
          {todo.note && !editing ? <TodoNote text={todo.note} /> : null}
          {rowError ? (
            <p role="alert" className="text-xs text-(--status-danger-fg)">
              {rowError}
            </p>
          ) : null}
        </div>
        {canEdit ? (
          <div className="flex shrink-0 items-center gap-1">
            {toggling ? <Spinner aria-label="保存中" /> : null}
            <Button
              ref={editButton}
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`「${todo.title}」を編集`}
              aria-expanded={editing}
              onClick={() => setEditing((value) => !value)}
            >
              <PencilIcon aria-hidden />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  ref={menuButton}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`「${todo.title}」のその他の操作`}
                >
                  <MoreHorizontalIcon aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canPromote && !promoted && !todo.is_done ? (
                  <DropdownMenuItem onSelect={() => setDialog("promote")}>
                    タスクへ昇格
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => setDialog("delete")}
                >
                  削除
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
      </div>
      {editing ? (
        <TodoRowEditor
          key={todo.id}
          projectId={projectId}
          todo={todo}
          onDone={() => {
            setEditing(false);
            editButton.current?.focus();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => !open && !dialogPending && setDialog(null)}
        title="ToDoを削除しますか"
        confirmLabel="削除"
        destructive
        description="ToDoをごみ箱へ移します。保持期限内はごみ箱から復元できます。"
        isPending={dialogPending}
        returnFocus={() => menuButton.current}
        onConfirm={runDialog}
      />
      <ConfirmDialog
        open={dialog === "promote"}
        onOpenChange={(open) => !open && !dialogPending && setDialog(null)}
        title="タスクへ昇格しますか"
        description="内容・担当・期限・メモを引き継いでタスクを作成し、このToDoを完了にします。"
        confirmLabel="タスクへ昇格"
        isPending={dialogPending}
        returnFocus={() => menuButton.current}
        onConfirm={runDialog}
      />
    </li>
  );
}

function TodoRowEditor({
  projectId,
  todo,
  onDone,
}: {
  projectId: number;
  todo: TodoRead;
  onDone: () => void;
}) {
  const refresh = useRefreshTodos(projectId);
  const id = useId();
  // 編集を始めた時点の内容。競合後の再送でも、自分が変えた項目だけを送る。
  const [base] = useState(todo);
  const [title, setTitle] = useState(todo.title);
  const [assigneeId, setAssigneeId] = useState<number | null>(
    todo.assignee?.id ?? null,
  );
  const [dueDate, setDueDate] = useState(todo.due_date ?? "");
  const [note, setNote] = useState(todo.note ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    if (!title.trim()) {
      setError("ToDoの内容を入力してください。");
      return;
    }
    const payload = todoUpdatePayload(base, {
      title,
      dueDate,
      note,
      assigneeId,
    });
    if (!Object.keys(payload).length) {
      onDone();
      return;
    }
    setPending(true);
    setError(null);
    try {
      await updateTodo(projectId, todo.id, {
        version: todo.version,
        ...payload,
      });
      await refresh();
      onDone();
    } catch (caught) {
      setError(failureMessage(caught));
      if (mutationFailure(caught) === "conflict") await refresh();
    } finally {
      setPending(false);
    }
  };

  return (
    <form
      onSubmit={save}
      aria-label={`「${todo.title}」の編集`}
      className="mt-2 grid grid-cols-1 gap-3 rounded-md border p-3 sm:ml-7 sm:grid-cols-2"
    >
      <div className="grid min-w-0 gap-1.5 sm:col-span-2">
        <Label htmlFor={`${id}-title`}>内容</Label>
        <Input
          id={`${id}-title`}
          value={title}
          maxLength={255}
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor={`${id}-assignee`}>担当</Label>
        <TodoAssigneeField
          projectId={projectId}
          id={`${id}-assignee`}
          value={assigneeId}
          current={todo.assignee}
          onChange={(user) => setAssigneeId(user?.id ?? null)}
        />
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor={`${id}-due`}>期限</Label>
        <Input
          id={`${id}-due`}
          type="date"
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
        />
      </div>
      <div className="grid min-w-0 gap-1.5 sm:col-span-2">
        <Label htmlFor={`${id}-note`}>メモ</Label>
        <LinkTextarea
          id={`${id}-note`}
          value={note}
          maxLength={5000}
          rows={3}
          onValueChange={setNote}
        />
      </div>
      {error ? (
        <p
          role="alert"
          className="text-sm text-(--status-danger-fg) sm:col-span-2"
        >
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="outline" onClick={onDone}>
          キャンセル
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner data-icon="inline-start" /> : null}
          保存
        </Button>
      </div>
    </form>
  );
}

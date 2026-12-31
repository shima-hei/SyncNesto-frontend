"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";

import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { refreshTodos } from "@/features/todos/hooks/use-todos";
import { isSubmitEnter } from "@/features/todos/lib/todo";
import { ApiError } from "@/lib/api/error";
import { createTodoProjectsProjectIdTodosPost as createTodo } from "@/lib/api/generated/todos/todos";
import type { MyWorkProject } from "@/lib/api/generated/model";

import { ActionError } from "../shared/action-error";

// 保存できない環境では記憶しないだけにする。
function readLast(key: string) {
  try {
    return Number(localStorage.getItem(key));
  } catch {
    return 0;
  }
}
function writeLast(key: string, projectId: number) {
  try {
    localStorage.setItem(key, String(projectId));
  } catch {}
}

export function TodoAddForm({
  projects,
  projectId,
  today,
  userId,
}: {
  projects: MyWorkProject[];
  projectId: number | null;
  today: string;
  userId: number;
}) {
  const cache = useQueryClient();
  const storageKey = `my-work:todo-project:${userId}`;
  const [last, setLast] = useState(() => readLast(storageKey));
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  // 絞り込み中の案件、最後に使った案件、先頭の案件の順に初期値にする。
  const target =
    projects.find((project) => project.id === projectId) ??
    projects.find((project) => project.id === last) ??
    projects[0];
  if (!target) return null;

  const submit = async () => {
    const value = title.trim();
    if (!value || sending.current) return;
    sending.current = true;
    setPending(true);
    setError(null);
    try {
      await createTodo(target.id, { title: value, due_date: dueDate || null });
      setTitle("");
      setLast(target.id);
      writeLast(storageKey, target.id);
      toast.success(`「${value}」を${target.name}のToDoに追加しました`);
      await refreshTodos(cache, target.id);
    } catch (caught) {
      setError(
        mutationFailure(caught) === "error" && caught instanceof ApiError
          ? caught.message
          : "追加できたか確認できませんでした。一覧を確認してから、もう一度お試しください。",
      );
    } finally {
      sending.current = false;
      setPending(false);
      input.current?.focus();
    }
  };

  return (
    <form
      aria-label="ToDoを追加"
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="flex flex-wrap gap-2">
        <Input
          ref={input}
          aria-label="ToDoの内容"
          className="min-w-0 flex-[1_1_16rem]"
          value={title}
          maxLength={255}
          placeholder="ToDoを追加（Enterで登録）"
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            // 変換確定のEnterでは送信しない。
            if (event.key === "Enter" && !isSubmitEnter(event))
              event.preventDefault();
          }}
        />
        <Select
          value={String(target.id)}
          disabled={projectId !== null && target.id === projectId}
          onValueChange={(value) => setLast(Number(value))}
        >
          <SelectTrigger
            aria-label="追加先の案件"
            className="w-48 max-w-full min-w-0"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {projects.map((project) => (
              <SelectItem key={project.id} value={String(project.id)}>
                {project.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          type="date"
          aria-label="期限（空欄なら期限なし）"
          className="w-40"
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
        />
        <Button type="submit" disabled={pending || !title.trim()}>
          <PlusIcon data-icon="inline-start" />
          {pending ? "追加中…" : "追加"}
        </Button>
      </div>
      <ActionError message={error} />
    </form>
  );
}

"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { refreshTodos, useSetTodoDone } from "@/features/todos/hooks/use-todos";
import { ApiError } from "@/lib/api/error";

import type { HomeWorkItem } from "../lib/home-work";

function failureMessage(error: unknown) {
  const state = mutationFailure(error);
  if (state === "conflict")
    return "ほかの更新と競合しました。最新の内容を読み込みました。";
  if (state === "error" && error instanceof ApiError) return error.message;
  return "保存できたか確認できませんでした。最新の内容を読み込みました。";
}

// HOMEのToDoを完了にする。同じToDoの二重送信を防ぎ、直後に取り消せるようにする。
export function useCompleteTodo(onSettled: () => void) {
  const cache = useQueryClient();
  const setTodoDone = useSetTodoDone();
  const sending = useRef(new Set<string>());
  const [pendingKeys, setPendingKeys] = useState<readonly string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const complete = async (item: HomeWorkItem) => {
    const todo = item.completable;
    if (!todo || sending.current.has(item.key)) return;
    sending.current.add(item.key);
    setPendingKeys([...sending.current]);
    setError(null);
    try {
      const saved = await setTodoDone(item.projectId, todo, true);
      toast.success(`「${item.title}」を完了にしました`, {
        action: {
          label: "元に戻す",
          onClick: () => {
            setTodoDone(item.projectId, saved, false).catch(
              async (failure: unknown) => {
                toast.error(`元に戻せませんでした。${failureMessage(failure)}`);
                await refreshTodos(cache, item.projectId);
              },
            );
          },
        },
      });
      onSettled();
    } catch (failure) {
      await refreshTodos(cache, item.projectId);
      setError(
        `「${item.title}」を完了にできませんでした。${failureMessage(failure)}`,
      );
    } finally {
      sending.current.delete(item.key);
      setPendingKeys([...sending.current]);
    }
  };

  return { complete, pendingKeys, error };
}

export type CompleteTodo = ReturnType<typeof useCompleteTodo>;

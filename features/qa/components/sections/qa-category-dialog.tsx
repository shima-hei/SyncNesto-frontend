"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  PencilIcon,
  PlusIcon,
  TagsIcon,
  Trash2Icon,
} from "lucide-react";
import { useId, useRef, useState } from "react";

import { ResourceDeleteDialog } from "@/components/shared/dialogs/resource-delete-dialog";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { isVersionConflictError } from "@/lib/api/conflict";
import type { QaCategoryRead } from "@/lib/api/generated/model";
import {
  createQaCategoryProjectsProjectIdQaCategoriesPost as createCategory,
  deleteQaCategoryProjectsProjectIdQaCategoriesCategoryIdDelete as deleteCategory,
  updateQaCategoryProjectsProjectIdQaCategoriesCategoryIdPatch as updateCategory,
} from "@/lib/api/generated/qa/qa";
import { isSubmitEnter } from "@/features/todos/lib/todo";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";

import { useQaCategories } from "../../hooks/use-qa-options";
import { movedCategories, nextCategoryOrder } from "../../lib/qa-categories";
import { refreshQa } from "../../lib/qa-keys";

// 分類の追加・名称変更・並べ替え・削除（AC-16）。qa:manage だけに表示する。
export function QaCategoryDialog({
  projectId,
  onDeleted,
}: {
  projectId: number;
  onDeleted: (id: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<QaCategoryRead | null>(null);
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(
    null,
  );
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const addInput = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const id = useId();
  const cache = useQueryClient();
  const query = useQaCategories(projectId, open);
  const { categories } = query;

  // 成功したらtrue。失敗時は入力を残し、最新の一覧を読み直す。
  const run = async (operation: () => Promise<unknown>) => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      await operation();
      return true;
    } catch (caught) {
      setError(
        isVersionConflictError(caught)
          ? "ほかの人が分類を更新しました。最新の一覧を確認して、もう一度お試しください。"
          : getApiErrorMessage(caught),
      );
      return false;
    } finally {
      await refreshQa(cache, projectId);
      inFlight.current = false;
      setPending(false);
    }
  };
  const focus = (selector: string) =>
    requestAnimationFrame(() =>
      list.current?.querySelector<HTMLElement>(selector)?.focus(),
    );

  const add = async () => {
    const value = name.trim();
    if (!value) return;
    const saved = await run(() =>
      createCategory(projectId, {
        name: value,
        sort_order: nextCategoryOrder(categories),
      }),
    );
    if (saved) setName("");
    addInput.current?.focus();
  };
  const rename = async (category: QaCategoryRead) => {
    const value = editing?.name.trim();
    if (!value) return;
    if (value !== category.name) {
      const saved = await run(() =>
        updateCategory(projectId, category.id, {
          version: category.version,
          name: value,
        }),
      );
      if (!saved) return;
    }
    setEditing(null);
    focus(`[data-rename="${category.id}"]`);
  };
  const move = async (index: number, direction: -1 | 1) => {
    const moved = categories[index];
    await run(async () => {
      for (const { category, sort_order } of movedCategories(
        categories,
        index,
        direction,
      ))
        await updateCategory(projectId, category.id, {
          version: category.version,
          sort_order,
        });
    });
    focus(
      `[data-move="${moved.id}:${direction}"]:not(:disabled), [data-move="${moved.id}:${-direction}"]:not(:disabled)`,
    );
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (pending) return;
          setOpen(next);
          setEditing(null);
          setError(null);
        }}
      >
        <DialogTrigger asChild>
          <Button type="button" variant="outline">
            <TagsIcon data-icon="inline-start" />
            分類を管理
          </Button>
        </DialogTrigger>
        <DialogContent
          className="max-h-[85dvh] overflow-y-auto sm:max-w-lg"
          onEscapeKeyDown={(event) => {
            if (!editing) return;
            // 名称変更だけを取り消し、ダイアログは閉じない。
            event.preventDefault();
            if (pending) return;
            setEditing(null);
            focus(`[data-rename="${editing.id}"]`);
          }}
        >
          <DialogHeader>
            <DialogTitle>Q&Aの分類</DialogTitle>
            <DialogDescription>
              この案件のQ&Aで選べる分類です。並び順は選択肢にも反映します。
            </DialogDescription>
          </DialogHeader>
          {query.error ? (
            <DataLoadError
              error={query.error}
              resourceName="分類"
              isRetrying={query.isFetching}
              onRetry={() => void query.refetch()}
            />
          ) : query.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="grid min-w-0 gap-3" aria-busy={pending}>
              {categories.length ? (
                <ol ref={list} className="divide-y rounded-md border">
                  {categories.map((category, index) => (
                    <li
                      key={category.id}
                      className="flex min-w-0 flex-wrap items-center gap-1 px-3 py-1.5"
                    >
                      {editing?.id === category.id ? (
                        <>
                          <Input
                            autoFocus
                            aria-label={`「${category.name}」の新しい名前`}
                            className="min-w-0 flex-[1_1_10rem]"
                            value={editing.name}
                            maxLength={100}
                            readOnly={pending}
                            onChange={(event) =>
                              setEditing({
                                id: category.id,
                                name: event.target.value,
                              })
                            }
                            onKeyDown={(event) => {
                              if (!isSubmitEnter(event)) return;
                              event.preventDefault();
                              void rename(category);
                            }}
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={pending || !editing.name.trim()}
                            onClick={() => void rename(category)}
                          >
                            保存
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={pending}
                            onClick={() => {
                              setEditing(null);
                              focus(`[data-rename="${category.id}"]`);
                            }}
                          >
                            キャンセル
                          </Button>
                        </>
                      ) : (
                        <>
                          <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
                            {category.name}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            data-move={`${category.id}:-1`}
                            disabled={pending || index === 0}
                            aria-label={`「${category.name}」を上へ`}
                            onClick={() => void move(index, -1)}
                          >
                            <ChevronUpIcon aria-hidden />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            data-move={`${category.id}:1`}
                            disabled={
                              pending || index === categories.length - 1
                            }
                            aria-label={`「${category.name}」を下へ`}
                            onClick={() => void move(index, 1)}
                          >
                            <ChevronDownIcon aria-hidden />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            data-rename={category.id}
                            disabled={pending}
                            aria-label={`「${category.name}」の名前を変更`}
                            onClick={() => {
                              setError(null);
                              setEditing({
                                id: category.id,
                                name: category.name,
                              });
                            }}
                          >
                            <PencilIcon aria-hidden />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={pending}
                            aria-label={`「${category.name}」を削除`}
                            onClick={() => setDeleting(category)}
                          >
                            <Trash2Icon aria-hidden />
                          </Button>
                        </>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">
                  分類はまだありません。
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <label htmlFor={id} className="sr-only">
                  追加する分類の名前
                </label>
                <Input
                  ref={addInput}
                  id={id}
                  className="min-w-0 flex-[1_1_10rem]"
                  value={name}
                  maxLength={100}
                  readOnly={pending}
                  autoComplete="off"
                  placeholder="分類名を入力してEnterで追加"
                  onChange={(event) => setName(event.target.value)}
                  onKeyDown={(event) => {
                    if (!isSubmitEnter(event)) return;
                    event.preventDefault();
                    void add();
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending || !name.trim()}
                  onClick={() => void add()}
                >
                  <PlusIcon data-icon="inline-start" />
                  追加
                </Button>
              </div>
              {error ? <FieldError>{error}</FieldError> : null}
            </div>
          )}
        </DialogContent>
      </Dialog>
      <ResourceDeleteDialog
        open={deleting !== null}
        onOpenChange={(next) => !next && setDeleting(null)}
        resourceName={`分類「${deleting?.name ?? ""}」`}
        description="この分類を使っているQ&Aは削除されず、「分類なし」になります。"
        isPending={pending}
        returnFocus={() => addInput.current}
        onConfirm={async () => {
          if (!deleting) return;
          const { id: categoryId, version } = deleting;
          const deleted = await run(() =>
            deleteCategory(projectId, categoryId, { version }),
          );
          setDeleting(null);
          if (deleted) onDeleted(categoryId);
        }}
      />
    </>
  );
}

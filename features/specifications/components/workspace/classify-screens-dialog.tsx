"use client";

import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import type {
  CollectionRead,
  ScreenListBatch,
  ScreenListRow,
} from "@/lib/api/generated/model";
import {
  saveScreenListRows,
  type ScreenListFailure,
} from "../../lib/screen-list-bulk";
import { specificationCode } from "../../lib/specification";
import { saveScreenListEdits } from "../../lib/workspace";

const matchText = (value: string) =>
  value.normalize("NFKC").toLocaleLowerCase().trim();

export function ClassifyScreensDialog({
  projectId,
  rows,
  groups,
  allowPartial = false,
  suggestionsOnly = false,
  onClose,
  onSaved,
}: {
  projectId: number;
  rows: Pick<ScreenListRow, "id" | "title" | "route" | "version" | "groups">[];
  groups: CollectionRead[];
  allowPartial?: boolean;
  suggestionsOnly?: boolean;
  onClose: () => void;
  onSaved: (count: number) => Promise<void>;
}) {
  const [useNew, setUseNew] = useState(!suggestionsOnly && groups.length === 0);
  const [name, setName] = useState("");
  const [search, setSearch] = useState("");
  const [groupId, setGroupId] = useState("");
  const [replace, setReplace] = useState(false);
  const [matchingOnly, setMatchingOnly] = useState(false);
  const request = useRef<ScreenListBatch | null>(null);
  const [failed, setFailed] = useState<ScreenListFailure[]>([]);
  const partial = useMutation({
    mutationFn: (requests: ScreenListBatch[]) =>
      saveScreenListRows(projectId, requests),
    onSuccess: async ({ failed, saved }) => {
      setFailed(failed);
      if (saved) await onSaved(saved);
      if (!failed.length) onClose();
    },
  });
  const save = useMutation({
    mutationFn: (command: ScreenListBatch) =>
      saveScreenListEdits(projectId, command),
    onSuccess: async (items) => {
      await onSaved(items.length);
      onClose();
    },
  });
  const pending = save.isPending || partial.isPending;
  const chosen = groups.find((group) => group.id === groupId);
  const options = groups.filter((group) =>
    matchText(group.name).includes(matchText(search)),
  );
  const candidates = groups.flatMap((group) => {
    const name = matchText(group.name);
    const matches =
      name.length < 2
        ? []
        : rows.filter((row) =>
            [row.title, row.route].some((value) =>
              matchText(value).includes(name),
            ),
          );
    return matches.length ? [{ group, matches }] : [];
  });
  const targets = matchingOnly
    ? (candidates.find(({ group }) => group.id === groupId)?.matches ?? [])
    : rows;
  const edits = targets.flatMap((row) => {
    const before = row.groups.map((group) => group.id);
    const group_ids = replace ? [] : [...before];
    if (!useNew && groupId && !group_ids.includes(groupId))
      group_ids.push(groupId);
    if (
      !useNew &&
      before.length === group_ids.length &&
      before.every((id) => group_ids.includes(id))
    )
      return [];
    return [{ id: row.id, version: row.version, group_ids }];
  });
  const tooMany = edits.some(
    (edit) => edit.group_ids.length + (useNew ? 1 : 0) > 40,
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-auto"
        onEscapeKeyDown={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{rows.length}画面をグループに分類</DialogTitle>
          <DialogDescription>
            所属先と、現在の所属を残すかどうかを選びます。
          </DialogDescription>
        </DialogHeader>
        {suggestionsOnly && candidates.length === 0 && (
          <p className="text-sm text-muted-foreground">
            画面名・URLと一致する分類候補はありません。
          </p>
        )}
        {candidates.length > 0 && (
          <details
            open={suggestionsOnly || undefined}
            className="min-w-0 rounded border px-3 py-2 text-sm"
          >
            <summary className="cursor-pointer">
              画面名・URLに一致する分類候補を確認
            </summary>
            <ul className="mt-1 max-h-40 divide-y overflow-auto">
              {candidates.map(({ group, matches }) => (
                <li className="grid gap-1 py-2" key={group.id}>
                  <p className="break-words font-medium">
                    {group.name} · {matches.length}画面
                  </p>
                  <span className="text-xs break-words text-muted-foreground">
                    {matches
                      .map((row) =>
                        suggestionsOnly
                          ? `${specificationCode({ id: row.id, kind: "screen" })} ${row.title}`
                          : row.title,
                      )
                      .join("、")}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="justify-self-start"
                    disabled={pending}
                    onClick={() => {
                      setUseNew(false);
                      setSearch("");
                      setGroupId(group.id);
                      setReplace(false);
                      setMatchingOnly(true);
                    }}
                  >
                    この候補を選択
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        )}
        <details className="min-w-0 rounded border px-3 py-2 text-sm">
          <summary className="cursor-pointer">
            対象の画面を確認{matchingOnly && `（候補の${targets.length}画面）`}
          </summary>
          <ul className="mt-1 max-h-32 overflow-auto">
            {targets.map((row) => (
              <li className="py-1 break-words" key={row.id}>
                {specificationCode({ id: row.id, kind: "screen" })} {row.title}
              </li>
            ))}
          </ul>
        </details>
        {matchingOnly && !suggestionsOnly && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="justify-self-start"
            disabled={pending}
            onClick={() => setMatchingOnly(false)}
          >
            選択した{rows.length}画面すべてを対象にする
          </Button>
        )}
        {!suggestionsOnly && (
          <fieldset
            className="grid min-w-0 gap-2 text-sm"
            disabled={pending || failed.length > 0}
          >
            <legend className="mb-1 font-medium">所属先</legend>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={!useNew}
                  onChange={() => setUseNew(false)}
                />
                既存のグループ
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={useNew}
                  onChange={() => {
                    setUseNew(true);
                    setMatchingOnly(false);
                  }}
                />
                新しいグループ
              </label>
            </div>
            {useNew ? (
              <label className="grid gap-1">
                グループ名
                <Input
                  value={name}
                  maxLength={200}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
            ) : (
              <>
                <Input
                  aria-label="グループを検索"
                  placeholder="グループ名で検索"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                <div className="max-h-36 overflow-auto rounded border p-1">
                  {options.length ? (
                    options.map((group) => (
                      <label
                        className="flex min-w-0 items-start gap-2 rounded px-2 py-1.5 hover:bg-muted"
                        key={group.id}
                      >
                        <input
                          type="radio"
                          name="classification-target"
                          checked={groupId === group.id}
                          onChange={() => {
                            setGroupId(group.id);
                            setMatchingOnly(false);
                          }}
                          className="mt-1"
                        />
                        <span className="break-words">{group.name}</span>
                      </label>
                    ))
                  ) : (
                    <p className="px-2 py-1 text-muted-foreground">
                      一致するグループがありません。
                    </p>
                  )}
                </div>
              </>
            )}
          </fieldset>
        )}
        <fieldset
          className="flex flex-wrap gap-4 text-sm"
          disabled={pending || failed.length > 0}
        >
          <legend className="mb-1 font-medium">現在の所属</legend>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              checked={!replace}
              onChange={() => setReplace(false)}
            />
            所属を追加
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              checked={replace}
              onChange={() => setReplace(true)}
            />
            所属を変更
          </label>
        </fieldset>
        {replace && (
          <p className="text-xs text-muted-foreground">
            対象画面の現在の所属を、選んだグループに置き換えます。
          </p>
        )}
        {tooMany && (
          <p role="status" className="text-sm">
            1画面の所属先は40グループまでです。
          </p>
        )}
        <FormApiError error={save.error ?? partial.error} />
        {failed.length > 0 && (
          <div role="alert" className="space-y-1 text-sm text-destructive">
            <p>次の画面を更新できませんでした。</p>
            <ul>
              {failed.map(({ request, message }) => (
                <li key={request.request_id}>
                  {specificationCode({
                    id: request.edits[0].id!,
                    kind: "screen",
                  })}
                  　{message}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={onClose}
          >
            キャンセル
          </Button>
          <Button
            disabled={
              pending ||
              (!failed.length &&
                (tooMany || !edits.length || (useNew ? !name.trim() : !chosen)))
            }
            onClick={() => {
              if (failed.length) {
                partial.mutate(failed.map(({ request }) => request));
                return;
              }
              if (allowPartial && !useNew) {
                partial.mutate(
                  edits.map((edit) => ({
                    request_id: crypto.randomUUID(),
                    edits: [edit],
                  })),
                );
                return;
              }
              const body = {
                edits,
                ...(useNew ? { new_group_name: name.trim() } : {}),
              };
              const previous = request.current;
              const next =
                previous &&
                JSON.stringify({ ...body, request_id: previous.request_id }) ===
                  JSON.stringify(previous)
                  ? previous
                  : { ...body, request_id: crypto.randomUUID() };
              request.current = next;
              save.mutate(next);
            }}
          >
            {pending
              ? "保存中…"
              : failed.length
                ? "失敗した画面を再試行"
                : `${edits.length}件に適用`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

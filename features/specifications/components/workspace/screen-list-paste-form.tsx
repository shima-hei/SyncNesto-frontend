"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type {
  CollectionRead,
  ScreenListEdit,
  ScreenListMember,
  ScreenListRow,
} from "@/lib/api/generated/model";
import { readScreenListPaste } from "../../lib/screen-list-clipboard";
import { specificationCode } from "../../lib/specification";

const filterInput = "h-8 min-w-0 rounded-md border bg-background px-2 text-sm";

export function ScreenPasteForm({
  text,
  setText,
  canCreate,
  groups,
  members,
  visibleRows,
  selected,
  defaultGroup,
  onStage,
}: {
  text: string;
  setText: (text: string) => void;
  canCreate: boolean;
  groups: CollectionRead[];
  members: ScreenListMember[];
  visibleRows: ScreenListRow[];
  selected: ScreenListRow[];
  defaultGroup?: string;
  onStage: (edits: ScreenListEdit[]) => boolean;
}) {
  const [mode, setMode] = useState<"create" | "update">(
    canCreate && !selected.length ? "create" : "update",
  );
  const [limitReached, setLimitReached] = useState(false);
  const { edits, errors } = readScreenListPaste(text, {
    mode,
    groups,
    members,
    visibleRows,
    selection: selected,
    defaultGroup,
  });
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (edits.length && !errors.length) setLimitReached(!onStage(edits));
      }}
    >
      <label className="flex flex-col gap-1 text-sm">
        貼り付け方法
        <select
          className={filterInput}
          value={mode}
          onChange={(event) => {
            setMode(event.target.value as typeof mode);
            setLimitReached(false);
          }}
        >
          {canCreate && <option value="create">新規画面を追加</option>}
          <option value="update">一覧の既存行を更新</option>
        </select>
      </label>
      <Textarea
        aria-label="貼り付ける表"
        placeholder={"画面名\t画面種別\tURL・識別子\t機能グループ\t担当者"}
        rows={6}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setLimitReached(false);
        }}
      />
      {limitReached && (
        <p className="text-sm text-destructive" role="alert">
          未保存の変更が100行を超えています。
        </p>
      )}
      {!!errors.length && (
        <ul
          className="max-h-32 overflow-auto rounded-md border p-2 text-sm text-destructive"
          role="alert"
        >
          {errors.map((error, index) => (
            <li key={index}>{error}</li>
          ))}
        </ul>
      )}
      {!!edits.length && (
        <div aria-label="貼り付け内容の確認" className="space-y-1 text-sm">
          <p role="status">
            {edits.length}行を{mode === "create" ? "追加" : "更新"}します。
          </p>
          <ol className="max-h-32 divide-y overflow-auto rounded border px-2">
            {edits.map((edit, index) => (
              <li key={edit.id ?? index} className="py-1 text-xs wrap-anywhere">
                <span className="mr-2 font-mono">
                  {edit.id
                    ? specificationCode({ id: edit.id, kind: "screen" })
                    : `新規 ${index + 1}`}
                </span>
                {edit.title ??
                  visibleRows.find((row) => row.id === edit.id)?.title}
                {edit.route !== undefined && (
                  <span className="ml-2 text-muted-foreground">
                    {edit.route || "URLを空欄に設定"}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
      <Button type="submit" disabled={!edits.length || !!errors.length}>
        編集内容に取り込む
      </Button>
    </form>
  );
}

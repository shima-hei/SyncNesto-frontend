"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { ApiError } from "@/lib/api/error";
import type {
  CollectionRead,
  ScreenListDuplicate,
  ScreenListMember,
  ScreenListRow,
  ScreenListSaved,
} from "@/lib/api/generated/model";
import { specificationCode } from "../../lib/specification";
import { duplicateScreenListRow, readScreenRows } from "../../lib/workspace";
import {
  isUncertainScreenSave,
  screenSaveCheckMessage,
} from "../../lib/screen-list-bulk";
import {
  ScreenDraftFields,
  type ScreenDraftValues,
} from "./screen-draft-fields";

export function ScreenDuplicateDialog({
  projectId,
  row,
  groups,
  members,
  close,
  saved,
}: {
  projectId: number;
  row: ScreenListRow;
  groups: CollectionRead[];
  members: ScreenListMember[];
  close: (refreshList?: boolean) => void;
  saved: (row: ScreenListSaved) => void;
}) {
  const [values, setValues] = useState<ScreenDraftValues>({
    title: row.title.slice(0, 193) + "（コピー）",
    route: "",
    summary: "",
    group_ids: row.groups.map((group) => group.id),
    assignee_id: null,
    screen_kind: row.screen_kind,
  });
  const [api, setApi] = useState(true);
  const [relations, setRelations] = useState(false);
  const [transitions, setTransitions] = useState(false);
  const [error, setError] = useState<Error>();
  const [pending, setPending] = useState(false);
  const uncertain = isUncertainScreenSave(error);
  const [version, setVersion] = useState(row.version);
  const request = useRef<ScreenListDuplicate>(undefined);
  const busy = useRef(false);
  const closeForm = () => {
    if (busy.current) return;
    if (
      uncertain &&
      !window.confirm(
        "複製結果が未確認です。閉じた後は、再操作の前に画面一覧で登録結果を確認してください。閉じますか？",
      )
    )
      return;
    close(uncertain);
  };
  const save = async () => {
    if (!values.title.trim() || busy.current) return;
    const body = {
      title: values.title.trim(),
      route: values.route.trim(),
      assignee_id: values.assignee_id,
      group_ids: values.group_ids,
      source_version: version,
      include_api: api,
      include_relations: relations,
      include_transitions: transitions,
    };
    const older = request.current;
    const command =
      older &&
      (uncertain ||
        Object.entries(body).every(
          ([key, value]) =>
            JSON.stringify(older[key as keyof ScreenListDuplicate]) ===
            JSON.stringify(value),
        ))
        ? older
        : { ...body, request_id: crypto.randomUUID() };
    request.current = command;
    busy.current = true;
    setPending(true);
    setError(undefined);
    try {
      saved(await duplicateScreenListRow(projectId, row.id, command));
    } catch (error) {
      setError(
        error instanceof Error ? error : new Error("処理に失敗しました。"),
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) closeForm();
      }}
    >
      <DialogContent
        showCloseButton={!pending}
        className="flex max-h-[90dvh] flex-col gap-0 p-0 sm:max-w-[480px]"
      >
        <DialogHeader className="shrink-0 border-b px-4 py-3">
          <DialogTitle>画面を複製</DialogTitle>
          <DialogDescription>
            複製元 {specificationCode({ ...row, kind: "screen" })} {row.title}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              (event.nativeEvent.isComposing || event.keyCode === 229)
            )
              event.preventDefault();
          }}
        >
          <div className="flex min-h-0 flex-col gap-3 overflow-auto p-4">
            <ScreenDraftFields
              values={values}
              duplicate
              groups={groups}
              members={members}
              busy={pending || uncertain}
              onChange={(change) =>
                setValues((previous) => ({ ...previous, ...change }))
              }
            />
            <fieldset
              disabled={pending || uncertain}
              className="flex flex-col gap-2 border-t pt-3 text-sm"
            >
              <legend className="sr-only">含める関連</legend>
              <p className="text-xs text-muted-foreground">
                項目・イベント・レイアウトと案件内の既存画像参照を引き継ぎます。
              </p>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={api}
                  onChange={(event) => setApi(event.target.checked)}
                />{" "}
                利用APIの参照
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={relations}
                  onChange={(event) => setRelations(event.target.checked)}
                />{" "}
                関連要件・タスク・テスト
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={transitions}
                  onChange={(event) => setTransitions(event.target.checked)}
                />{" "}
                他画面への遷移
              </label>
              <p className="text-xs text-muted-foreground">
                新しいIDの下書きが作成されます。レビュー・承認・固定版・公開・履歴は引き継ぎません。
              </p>
            </fieldset>
            <FormApiError error={error} />
            {uncertain && (
              <p role="status" className="text-xs text-muted-foreground">
                {screenSaveCheckMessage}
              </p>
            )}
            {error instanceof ApiError && error.status === 409 && (
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={async () => {
                  if (busy.current) return;
                  busy.current = true;
                  setPending(true);
                  try {
                    const [latest] = await readScreenRows(projectId, {
                      ids: [row.id],
                    });
                    if (!latest)
                      throw new Error("複製元を確認できませんでした。");
                    setVersion(latest.version);
                    setError(undefined);
                  } catch (error) {
                    setError(
                      error instanceof Error
                        ? error
                        : new Error("処理に失敗しました。"),
                    );
                  } finally {
                    busy.current = false;
                    setPending(false);
                  }
                }}
              >
                複製元の最新版を使用
              </Button>
            )}
          </div>
          <DialogFooter className="m-0 shrink-0 rounded-none border-t bg-background px-4 py-3">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={closeForm}
            >
              キャンセル
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={
                pending ||
                !values.title.trim() ||
                (error instanceof ApiError && error.status === 409)
              }
            >
              {uncertain ? "同じ内容で再試行" : "複製"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

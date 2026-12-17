"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import type {
  CollectionRead,
  ScreenListBatch,
  ScreenListSaved,
} from "@/lib/api/generated/model";
import {
  specificationHref,
  specificationKeys,
  screenListDetailHref,
} from "../../lib/specification";
import {
  designKey,
  readScreenListMembers,
  saveScreenListEdits,
} from "../../lib/workspace";
import {
  ScreenDraftFields,
  screenDraftEdit,
  type ScreenDraftValues,
} from "./screen-draft-fields";
import {
  isUncertainScreenSave,
  screenSaveCheckMessage,
} from "../../lib/screen-list-bulk";
import { ScreenWorkPane } from "./screen-work-pane";

type Common = {
  projectId: number;
  groups: CollectionRead[];
  groupId: string;
  canEdit: boolean;
  close: () => void;
  created: (row: ScreenListSaved, open: boolean) => void;
  guardRef?: MutableRefObject<(() => boolean) | null>;
  standalone?: boolean;
};

export function ScreenCreatePane({
  projectId,
  groups,
  groupId,
  canEdit,
  close,
  created,
  guardRef,
  standalone,
}: Common) {
  const [initial, setInitial] = useState<ScreenDraftValues>(() => ({
    title: "",
    route: "",
    summary: "",
    screen_kind: "other",
    group_ids: groupId ? [groupId] : [],
    assignee_id: null,
  }));
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();
  const request = useRef<ScreenListBatch>(undefined);
  const busy = useRef(false);
  const uncertain = isUncertainScreenSave(error);
  const dirty = JSON.stringify(initial) !== JSON.stringify(values);
  const members = useQuery({
    queryKey: [...designKey(projectId), "screen-list-members"],
    queryFn: ({ signal }) => readScreenListMembers(projectId, { signal }),
    enabled: canEdit,
    retry: false,
  });
  const confirmClose = useCallback(
    () =>
      !busy.current &&
      (!dirty || window.confirm("入力した画面の内容を破棄しますか？")),
    [dirty],
  );
  useEffect(() => {
    if (guardRef) guardRef.current = confirmClose;
    const block = (event: BeforeUnloadEvent) => {
      if (dirty || busy.current) event.preventDefault();
    };
    const historyLeave = (event: NavigateEvent) => {
      if (
        event.navigationType === "traverse" &&
        event.destination.sameDocument &&
        event.cancelable &&
        !confirmClose()
      )
        event.preventDefault();
    };
    window.navigation?.addEventListener("navigate", historyLeave);
    window.addEventListener("beforeunload", block);
    return () => {
      if (guardRef?.current === confirmClose) guardRef.current = null;
      window.navigation?.removeEventListener("navigate", historyLeave);
      window.removeEventListener("beforeunload", block);
    };
  }, [confirmClose, dirty, guardRef]);
  const cancel = () => {
    if (confirmClose()) close();
  };
  const submit = async (open: boolean) => {
    if (!values.title.trim() || busy.current) return;
    const edit = screenDraftEdit(values);
    const command =
      request.current &&
      JSON.stringify(request.current.edits[0]) === JSON.stringify(edit)
        ? request.current
        : { request_id: crypto.randomUUID(), edits: [edit] };
    request.current = command;
    busy.current = true;
    setSaving(true);
    setError(undefined);
    try {
      const [row] = await saveScreenListEdits(projectId, command);
      if (!row) throw new Error("登録結果を取得できませんでした。");
      setInitial(values);
      created(row, open);
    } catch (error) {
      setError(
        error instanceof Error ? error : new Error("処理に失敗しました。"),
      );
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const form = (
    <form
      className="flex min-h-0 min-w-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(
          (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
            "value",
          ) === "open",
        );
      }}
      onKeyDown={(event) => {
        if (
          event.key === "Enter" &&
          (event.nativeEvent.isComposing || event.keyCode === 229)
        )
          event.preventDefault();
      }}
    >
      <div className="flex-1 overflow-auto p-4">
        <ScreenDraftFields
          groups={groups}
          members={members.data ?? []}
          values={values}
          busy={saving || uncertain}
          memberStatus={
            members.isError ? "担当者候補を取得できませんでした。" : undefined
          }
          onChange={(value) => {
            setValues((previous) => ({ ...previous, ...value }));
            setError(undefined);
          }}
        />
        <div className="mt-3">
          <FormApiError error={error} />
          {uncertain && (
            <p role="status" className="text-xs text-muted-foreground">
              {screenSaveCheckMessage}
            </p>
          )}
        </div>
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t p-3">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={cancel}
          disabled={saving}
        >
          キャンセル
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={saving || !values.title.trim()}
        >
          登録
        </Button>
        <Button
          type="submit"
          value="open"
          size="sm"
          variant="outline"
          disabled={saving || !values.title.trim()}
        >
          登録して設計を開く
        </Button>
      </footer>
    </form>
  );
  return standalone ? (
    form
  ) : (
    <ScreenWorkPane
      projectId={projectId}
      preference="design:screen:create"
      title="画面を追加"
      busy={saving}
      close={cancel}
    >
      {form}
    </ScreenWorkPane>
  );
}

export function CompactScreenCreate({
  projectId,
  group,
  fromList,
  unclassified,
  canEdit,
  groups,
}: {
  projectId: number;
  group: string;
  fromList: boolean;
  unclassified: boolean;
  canEdit: boolean;
  groups: CollectionRead[];
}) {
  const router = useRouter();
  const params = useSearchParams();
  const cache = useQueryClient();
  const query = new URLSearchParams({
    kind: "screen",
    ...(fromList ? { view: "list" } : {}),
    ...(group ? { group } : {}),
    ...(unclassified ? { unclassified: "1" } : {}),
  });
  const back = `${specificationHref(projectId)}?${query}`;
  return (
    <div className="max-w-[480px] overflow-hidden rounded-md border bg-background">
      <ScreenCreatePane
        standalone
        projectId={projectId}
        groups={groups}
        groupId={group}
        canEdit={canEdit}
        close={() => router.push(back)}
        created={(row, open) => {
          void cache.invalidateQueries({ queryKey: designKey(projectId) });
          void cache.invalidateQueries({
            queryKey: specificationKeys.all(projectId),
          });
          router.push(
            open
              ? fromList
                ? screenListDetailHref(
                    projectId,
                    row.id,
                    group,
                    unclassified,
                    undefined,
                    params,
                  )
                : specificationHref(projectId, row.id)
              : back,
          );
        }}
      />
    </div>
  );
}

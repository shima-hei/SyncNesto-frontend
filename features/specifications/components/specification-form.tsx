"use client";

import { StickyFormActions } from "@/components/shared/forms/sticky-form-actions";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { SaveStatus } from "@/components/shared/forms/save-status";
import { SpecificationSaveCheck } from "./specification-save-check";
import { DraftRestoreDialog } from "@/components/shared/dialogs/draft-restore-dialog";
import { ConflictResolutionDialog } from "@/components/shared/dialogs/conflict-resolution-dialog";
import { getConflictCurrent, getConflictFields } from "@/lib/api/conflict";
import { createDraftScope } from "@/lib/draft/draft-key";
import { useFormDraft } from "@/hooks/use-form-draft";
import { useUnverifiedCreation } from "@/hooks/use-unverified-creation";
import { useDesignFormGuard } from "./workspace/use-design-form-guard";
import { useAuth } from "@/features/auth/providers/auth-provider";
import type {
  ScreenListBatch,
  SpecificationRead,
  SpecificationLinkCreate,
} from "@/lib/api/generated/model";
import {
  addLink,
  createSpecification,
  readSpecification,
  updateSpecification,
} from "../lib/api";
import {
  initialValues,
  kindLabels,
  specificationHref,
  specificationKeys,
  toCreate,
  type Kind,
  type Values,
} from "../lib/specification";
import { SpecificationFields } from "./specification-fields";
import { mergeSpecifications, describeConflict } from "../lib/merge";
import { designKey, saveScreenListEdits } from "../lib/workspace";
import { reviewPathLabel } from "../lib/specification";

export function SpecificationForm({
  projectId,
  row,
  kind,
}: {
  projectId: number;
  row?: SpecificationRead;
  kind: Kind;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const cache = useQueryClient();
  const fromScreenList =
    !row && kind === "screen" && params.get("from") === "list";
  const back = new URLSearchParams({ kind: "screen", view: "list" });
  const groupScope = params.get("group");
  if (groupScope) back.set("group", groupScope);
  if (params.get("unclassified") === "1") back.set("unclassified", "1");
  const { user } = useAuth();
  const [initial] = useState(() => initialValues(kind, row));
  const [initialVersion] = useState(row?.version);
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState<SpecificationRead | null>(null);
  const [validateTitle, setValidateTitle] = useState(false);
  const submitting = useRef(false);
  const resumeInput = useRef(false);
  const focusTitle = () =>
    requestAnimationFrame(() =>
      document.getElementById("specification-field-title-input")?.focus(),
    );
  const draftScope = createDraftScope(
    "specifications",
    kind,
    row ? "update" : "create",
    projectId,
    row?.id,
  );
  const unverified = useUnverifiedCreation(
    user?.id,
    row ? undefined : draftScope,
  );
  const draft = useFormDraft({
    userId: saved ? null : user?.id,
    scope: draftScope,
    values,
    initialValues: initial,
    onRestore: setValues,
  });
  const dirty = !saved && JSON.stringify(values) !== JSON.stringify(initial);
  useEffect(() => {
    const focus = params.get("focus");
    if (focus) {
      const element = document.getElementById(
        `specification-field-${encodeURIComponent(focus)}`,
      );
      if (!element) {
        toast.info(
          "この指摘の対象項目は削除されています。現在の設計内容と指摘を確認して修正してください。",
        );
        return;
      }
      element?.closest("details")?.setAttribute("open", "");
      element?.scrollIntoView({ block: "center" });
      element
        ?.querySelector<HTMLElement>("input,textarea,button")
        ?.focus({ preventScroll: true });
    }
  }, [params]);
  const detailRequest = useRef<{ signature: string; command: ScreenListBatch }>(
    undefined,
  );
  const save = useMutation({
    mutationFn: async ({
      data,
      version,
    }: {
      data: Values;
      version?: number;
    }) => {
      if (row)
        return updateSpecification(projectId, row.id, {
          ...toCreate(data),
          version: version ?? initialVersion!,
        });
      if (data.content.type === "screen" && fromScreenList) {
        const group = params.get("group");
        const validGroup =
          group && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(group)
            ? group
            : undefined;
        const edit = {
          title: data.title.trim(),
          draft: { summary: data.summary, content: data.content },
          ...(validGroup ? { group_ids: [validGroup] } : {}),
        };
        const signature = JSON.stringify(edit);
        if (detailRequest.current?.signature !== signature)
          detailRequest.current = {
            signature,
            command: { request_id: crypto.randomUUID(), edits: [edit] },
          };
        const [created] = await saveScreenListEdits(
          projectId,
          detailRequest.current.command,
        );
        return readSpecification(projectId, created.id);
      }
      return createSpecification(projectId, toCreate(data));
    },
    onSuccess: async (result) => {
      setSaved(true);
      draft.clearDraft();
      setConflict(null);
      cache.setQueryData(
        specificationKeys.detail(projectId, result.id),
        result,
      );
      const group = params.get("group");
      await Promise.all([
        cache.invalidateQueries({ queryKey: specificationKeys.all(projectId) }),
        cache.invalidateQueries({ queryKey: designKey(projectId) }),
      ]);
      const source = params.get("source");
      const sourceId = params.get("sourceId");
      if (
        !row &&
        sourceId &&
        (source === "requirement" ||
          source === "task" ||
          source === "test_item" ||
          source === "specification" ||
          source === "document")
      ) {
        try {
          await addLink(projectId, result.id, {
            target_type: source,
            target_id: sourceId,
          } as SpecificationLinkCreate);
        } catch {
          toast.error(
            "設計書は保存しました。関連付けは「関連」から再設定してください。",
          );
        }
      }
      toast.success(`${kindLabels[kind]}を保存しました。`);
      const fromList =
        !row && kind === "screen" && params.get("from") === "list";
      const next = new URLSearchParams({
        tab: row ? "review" : fromList ? "spec" : "links",
      });
      if (fromList) {
        next.set("from", "list");
        if (group) next.set("group", group);
        if (params.get("unclassified") === "1") next.set("unclassified", "1");
      }
      router.push(`${specificationHref(projectId, result.id)}?${next}`);
    },
    onError: (error, { data }) => {
      setConflict(getConflictCurrent<SpecificationRead>(error));
      if (!row && mutationFailure(error) === "unknown") {
        draft.flushLocalDraft();
        unverified.record(data.title.trim());
      }
    },
    onSettled: () => {
      submitting.current = false;
    },
  });
  const unknown =
    !!unverified.title ||
    (save.isError && mutationFailure(save.error) === "unknown");
  const locked = save.isPending || saved || unknown;
  useEffect(() => {
    if (locked) return;
    if (resumeInput.current) {
      resumeInput.current = false;
      document.getElementById("specification-field-title-input")?.focus();
    } else if (save.isError && !conflict) {
      document.getElementById("specification-save-error")?.focus();
    }
  }, [locked, save.isError, conflict]);
  useDesignFormGuard({
    dirty,
    busy: submitting,
    pending: save.isPending && !saved,
    message: "未保存の入力があります。この画面を離れますか？",
  });
  const current = conflict ? initialValues(kind, conflict) : null;
  const comparison = current
    ? mergeSpecifications(initial, values, current)
    : null;
  const conflictEntries = comparison
    ? Object.entries(comparison.conflicts)
    : [];
  const originalFields = Object.fromEntries(
    conflictEntries.map(([key, value]) => [key, value.original]),
  );
  const localFields = Object.fromEntries(
    conflictEntries.map(([key, value]) => [key, value.local]),
  );
  const currentFields = Object.fromEntries(
    conflictEntries.map(([key, value]) => [key, value.current]),
  );
  return (
    <>
      <form
        className="flex min-w-0 max-w-4xl flex-col gap-6"
        aria-busy={save.isPending}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            (event.nativeEvent.isComposing || event.keyCode === 229)
          ) {
            event.preventDefault();
          }
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (locked || submitting.current || conflict) return;
          if (!values.title.trim()) {
            setValidateTitle(true);
            focusTitle();
            return;
          }
          submitting.current = true;
          setValidateTitle(false);
          save.mutate({ data: values });
        }}
      >
        <Alert role="note">
          <AlertDescription>
            まず名前と目的から記入します。未確定の項目は空欄のまま保存でき、関連付けやレビューは保存後に進められます。
          </AlertDescription>
        </Alert>
        <fieldset disabled={locked} className="min-w-0">
          <legend className="sr-only">{kindLabels[kind]}の内容</legend>
          <SpecificationFields
            values={values}
            titleError={
              validateTitle && !values.title.trim()
                ? "設計書名を入力してください。"
                : undefined
            }
            onChange={(next) => {
              if (locked) return;
              if (save.isError) save.reset();
              setValues(next);
            }}
            imageProjectId={projectId}
          />
        </fieldset>
        {unverified.storageError && (
          <p role="alert" className="text-sm text-destructive">
            確認状態をこの端末に保存できません。移動前に設計一覧で登録結果を確認してください。
          </p>
        )}
        {unknown && !draft.pendingDraft ? (
          <SpecificationSaveCheck
            projectId={projectId}
            rowId={row?.id}
            kind={kind}
            title={unverified.title ?? values.title.trim()}
            onResume={() => {
              resumeInput.current = true;
              unverified.record(null);
              save.reset();
            }}
          />
        ) : save.isError && !unknown && !conflict ? (
          <div
            id="specification-save-error"
            className="scroll-mb-28"
            tabIndex={-1}
          >
            <FormApiError error={save.error} />
          </div>
        ) : null}
        <StickyFormActions className="flex flex-wrap items-center justify-end gap-3 border-t py-3">
          <div className="mr-auto flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {dirty || locked || save.isError || row ? (
              <SaveStatus
                saving={save.isPending}
                unknown={unknown}
                conflict={!!conflict}
                failed={save.isError}
                dirty={dirty}
                version={saved ? save.data?.version : initialVersion}
              />
            ) : (
              "名前だけで下書きを作成できます。"
            )}
            {dirty && draft.draftState === "error" && (
              <span role="alert" className="text-destructive">
                下書きを保存できませんでした。
              </span>
            )}
          </div>
          <Button asChild variant="outline">
            <Link
              href={
                fromScreenList
                  ? `${specificationHref(projectId)}?${back}`
                  : specificationHref(projectId, row?.id)
              }
            >
              戻る
            </Link>
          </Button>
          <Button type="submit" disabled={locked}>
            {save.isPending
              ? "保存中…"
              : row
                ? "変更を保存"
                : fromScreenList
                  ? "画面を登録"
                  : "保存して関連付けへ"}
          </Button>
        </StickyFormActions>
      </form>
      <DraftRestoreDialog
        open={Boolean(draft.pendingDraft)}
        updatedAt={draft.pendingDraft?.updatedAt}
        onRestore={draft.restoreDraft}
        onDiscard={draft.discardDraft}
      />
      {conflict && current && (
        <ConflictResolutionDialog
          open
          key={conflict.version}
          fields={getConflictFields({
            original: originalFields,
            local: localFields,
            current: currentFields,
          })}
          localValues={localFields}
          currentValues={currentFields}
          fieldLabels={Object.fromEntries(
            conflictEntries.map(([key]) => [
              key,
              key.endsWith("/@order")
                ? "項目の順番"
                : reviewPathLabel(values, key),
            ]),
          )}
          valueFormatters={Object.fromEntries(
            conflictEntries.map(([key]) => [
              key,
              (value: unknown) => describeConflict(value, [values, current]),
            ]),
          )}
          isPending={save.isPending}
          onOpenChange={(open) => !open && setConflict(null)}
          onResolve={(resolved) => {
            if (locked || submitting.current) return Promise.resolve();
            const data = mergeSpecifications(
              initial,
              values,
              current,
              Object.fromEntries(
                conflictEntries.map(([key, entry]) => [
                  key,
                  JSON.stringify(resolved[key]) ===
                  JSON.stringify(entry.current)
                    ? ("current" as const)
                    : ("local" as const),
                ]),
              ),
            ).values;
            setValues(data);
            submitting.current = true;
            return save
              .mutateAsync({
                data,
                version: conflict.version,
              })
              .catch(() => undefined);
          }}
        />
      )}
    </>
  );
}

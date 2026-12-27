"use client";

import { StickyFormActions } from "@/components/shared/forms/sticky-form-actions";
import { useEffect, useId, useState, useMemo, useRef } from "react";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { useDraftLeaveGuard } from "@/components/shared/navigation/use-draft-leave-guard";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { SaveStatus } from "@/components/shared/forms/save-status";
import { useDocumentNavigation } from "../shared/use-document-navigation";
import { DocumentSaveCheck } from "../shared/document-save-check";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { ConflictResolutionDialog } from "@/components/shared/dialogs/conflict-resolution-dialog";
import { DraftRestoreDialog } from "@/components/shared/dialogs/draft-restore-dialog";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { MarkdownTextarea } from "@/components/shared/forms/markdown-textarea";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useFormDraft } from "@/hooks/use-form-draft";
import { useUnverifiedCreation } from "@/hooks/use-unverified-creation";
import {
  createDocumentProjectsProjectIdDocumentsPost as createDocument,
  updateDocumentProjectsProjectIdDocumentsDocumentIdPatch as updateDocument,
} from "@/lib/api/generated/documents/documents";
import type { DocumentRead } from "@/lib/api/generated/model/documentRead";
import { getConflictCurrent, getConflictFields } from "@/lib/api/conflict";
import { createDraftScope } from "@/lib/draft/draft-key";
import { VALIDATION_MESSAGES } from "@/lib/messages/validation-message";
import {
  documentKeys,
  type DocumentDraft,
  documentDraftDifferences,
  mergeDocumentValues,
  type DocumentValues,
} from "../../lib/document";

const schema = z.object({
  title: z
    .string()
    .trim()
    .min(1, VALIDATION_MESSAGES.required("タイトル"))
    .max(200, VALIDATION_MESSAGES.maxLength("タイトル", 200)),
  body: z.string().max(100000, VALIDATION_MESSAGES.maxLength("本文", 100000)),
});

export function DocumentForm({
  projectId,
  document,
}: {
  projectId: number;
  document?: DocumentRead;
}) {
  const titleId = useId();
  const bodyId = useId();
  const router = useRouter();
  const cache = useQueryClient();
  const { user } = useAuth();
  const { detailHref, returnTo } = useDocumentNavigation(projectId);
  const [versionAtOpen] = useState(document?.version);
  const [draftSource, setDraftSource] = useState<number | null | undefined>(
    versionAtOpen,
  );
  const restoredOlder = Boolean(document && draftSource !== versionAtOpen);
  const submitting = useRef(false);
  const resumeInput = useRef(false);
  const [initial] = useState<DocumentValues>({
    title: document?.title ?? "",
    body: document?.body ?? "",
  });
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<
    Partial<Record<keyof DocumentValues, string>>
  >({});
  const [conflict, setConflict] = useState<DocumentRead | null>(null);
  const [saved, setSaved] = useState(false);
  const [discarded, setDiscarded] = useState(false);
  const draftValues = useMemo(
    () => ({ ...values, sourceVersion: draftSource }),
    [values, draftSource],
  );
  const draftScope = createDraftScope(
    "documents",
    "documents",
    document ? "update" : "create",
    projectId,
    document?.id,
  );
  const unverified = useUnverifiedCreation(
    user?.id,
    document ? undefined : draftScope,
  );
  const draft = useFormDraft<DocumentDraft>({
    userId: saved || discarded ? null : user?.id,
    scope: draftScope,
    values: draftValues,
    initialValues: { ...initial, sourceVersion: versionAtOpen },
    onRestore: (restored) => {
      setDraftSource(document ? (restored.sourceVersion ?? null) : undefined);
      setValues({ title: restored.title, body: restored.body });
    },
  });
  const save = useMutation({
    mutationFn: async ({
      data,
      version,
    }: {
      data: DocumentValues;
      version?: number;
    }) => {
      const parsed = schema.parse(data);
      return document
        ? updateDocument(projectId, document.id, {
            ...parsed,
            version: version ?? versionAtOpen!,
          })
        : createDocument(projectId, parsed);
    },
    onSuccess: async (saved) => {
      guard.markSaved();
      setSaved(true);
      draft.clearDraft();
      setConflict(null);
      cache.setQueryData(documentKeys.detail(projectId, saved.id), saved);
      await cache.invalidateQueries({ queryKey: documentKeys.all(projectId) });
      toast.success("ドキュメントを保存しました。");
      router.push(detailHref(saved.id));
    },
    onError: (error, { data }) => {
      submitting.current = false;
      setConflict(getConflictCurrent<DocumentRead>(error));
      if (!document && mutationFailure(error) === "unknown") {
        draft.flushLocalDraft();
        unverified.record(data.title.trim());
      }
    },
    retry: false,
  });
  const dirty = values.title !== initial.title || values.body !== initial.body;
  const guard = useDraftLeaveGuard(
    !saved && !discarded && dirty,
    "資料の入力をまだ保存していません。破棄すると、この端末の下書きも消えます。",
    save.isPending,
  );
  const unknown =
    !!unverified.title ||
    (save.error !== null && mutationFailure(save.error) === "unknown");
  useEffect(() => {
    if (unknown || !resumeInput.current) return;
    resumeInput.current = false;
    window.document.getElementById(titleId)?.focus();
  }, [unknown, titleId]);
  const handleSubmit = (
    event: React.SyntheticEvent<HTMLFormElement, SubmitEvent>,
  ) => {
    event.preventDefault();
    if (
      submitting.current ||
      saved ||
      discarded ||
      unknown ||
      save.isPending ||
      conflict
    )
      return;
    const result = schema.safeParse(values);
    if (!result.success) {
      const fields = result.error.flatten().fieldErrors;
      setErrors({ title: fields.title?.[0], body: fields.body?.[0] });
      return;
    }
    setErrors({});
    if (document && restoredOlder) {
      setConflict(document);
      return;
    }
    submitting.current = true;
    save.mutate({ data: result.data, version: versionAtOpen });
  };
  const current = conflict
    ? { title: conflict.title, body: conflict.body }
    : null;
  const preserved =
    current && !restoredOlder
      ? (["title", "body"] as const).filter(
          (k) => initial[k] !== current[k] && values[k] === initial[k],
        )
      : [];
  return (
    <>
      <form onSubmit={handleSubmit} className="min-w-0 max-w-4xl">
        <FieldGroup>
          <Field data-invalid={Boolean(errors.title)}>
            <FieldLabel htmlFor={titleId}>タイトル</FieldLabel>
            <Input
              id={titleId}
              value={values.title}
              maxLength={200}
              required
              disabled={save.isPending || saved || discarded || unknown}
              aria-invalid={Boolean(errors.title)}
              onChange={(event) =>
                setValues((previous) => ({
                  ...previous,
                  title: event.target.value,
                }))
              }
            />
            {errors.title ? <FieldError>{errors.title}</FieldError> : null}
          </Field>
          <Field data-invalid={Boolean(errors.body)}>
            <FieldLabel htmlFor={bodyId}>本文</FieldLabel>
            <MarkdownTextarea
              images={{ projectId, kind: "document" }}
              id={bodyId}
              disabled={save.isPending || saved || discarded || unknown}
              value={values.body}
              placeholder="手順、決定事項、参考情報などを記載"
              onChange={(body) =>
                setValues((previous) => ({ ...previous, body }))
              }
            />
            <FieldDescription>
              本文は10万文字まで。保存するたびに版履歴が残ります。
            </FieldDescription>
            {errors.body ? <FieldError>{errors.body}</FieldError> : null}
          </Field>
          {dirty && draft.draftState === "error" && (
            <p role="alert" className="text-sm text-destructive">
              下書きを保存できませんでした。
            </p>
          )}
          {unverified.storageError && (
            <p role="alert" className="text-sm text-destructive">
              確認状態をこの端末に保存できません。移動前に資料一覧で登録結果を確認してください。
            </p>
          )}
          {unknown && !draft.pendingDraft ? (
            <DocumentSaveCheck
              projectId={projectId}
              documentId={document?.id}
              submitted={
                unverified.title
                  ? { title: unverified.title, body: "" }
                  : (save.variables?.data ?? values)
              }
              version={save.variables?.version}
              onResume={() => {
                resumeInput.current = true;
                unverified.record(null);
                save.reset();
              }}
            />
          ) : (
            <FormApiError error={save.error} />
          )}
          <StickyFormActions className="flex flex-wrap items-center justify-end gap-3 border-t py-3">
            {document || dirty || unknown || save.isPending || save.error ? (
              <SaveStatus
                saving={save.isPending}
                conflict={
                  !saved &&
                  !unknown &&
                  (!!conflict ||
                    restoredOlder ||
                    document?.version !== versionAtOpen)
                }
                unknown={unknown}
                dirty={dirty && !saved}
                failed={!!save.error}
                version={saved ? save.data?.version : versionAtOpen}
              />
            ) : null}
            <Button
              type="submit"
              disabled={save.isPending || saved || discarded || unknown}
            >
              {save.isPending ? "保存中…" : "保存"}
            </Button>
            <Button asChild variant="outline">
              <Link href={document ? detailHref(document.id) : returnTo}>
                キャンセル
              </Link>
            </Button>
          </StickyFormActions>
        </FieldGroup>
      </form>
      <ConfirmDialog
        {...guard.dialogProps}
        onConfirm={() => {
          if (save.isPending) return;
          draft.clearDraft();
          setDiscarded(true);
          guard.dialogProps.onConfirm();
        }}
      />
      <DraftRestoreDialog
        open={Boolean(draft.pendingDraft)}
        updatedAt={draft.pendingDraft?.updatedAt}
        onRestore={draft.restoreDraft}
        onDiscard={draft.discardDraft}
      />
      {conflict && current ? (
        <ConflictResolutionDialog
          key={conflict.version}
          open
          description={
            restoredOlder
              ? "下書きと保存先の版が異なるか、元の版が未記録です。異なる項目を確認して選んでください。"
              : "編集開始は版 " +
                versionAtOpen +
                "、最新は版 " +
                conflict.version +
                "です。内容を確認してから再更新してください。"
          }
          comparison={
            preserved.length ? (
              <section className="space-y-2 rounded-lg border p-3 text-sm">
                <h3 className="font-medium">
                  未編集の項目は最新の内容を保持します
                </h3>
                {preserved.map((k) => (
                  <div key={k} className="space-y-1">
                    <p>{k === "title" ? "タイトル" : "本文"}</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          編集開始時と手元の入力
                        </p>
                        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                          {initial[k] || "（空欄）"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          サーバー最新値
                        </p>
                        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                          {current[k] || "（空欄）"}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </section>
            ) : null
          }
          fields={
            restoredOlder
              ? documentDraftDifferences(values, current, draftSource)
              : getConflictFields({
                  original: initial,
                  local: values,
                  current,
                })
          }
          localValues={
            restoredOlder
              ? values
              : mergeDocumentValues(initial, values, current)
          }
          currentValues={current}
          fieldLabels={{ title: "タイトル", body: "本文" }}
          isPending={save.isPending}
          onOpenChange={(open) => {
            if (!open) setConflict(null);
          }}
          onResolve={(data) => {
            if (submitting.current || saved || unknown || save.isPending)
              return;
            submitting.current = true;
            return save.mutateAsync({ data, version: conflict.version });
          }}
        />
      ) : null}
    </>
  );
}

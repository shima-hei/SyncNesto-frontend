"use client";

import { StickyFormActions } from "@/components/shared/forms/sticky-form-actions";
import { useId, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { useDraftLeaveGuard } from "@/components/shared/navigation/use-draft-leave-guard";
import { useListNavigation } from "@/hooks/use-list-navigation";
import { RequirementDraftStatus } from "./requirement-draft-status";
import { useProjectObjectives } from "@/features/projects/hooks/use-project-objectives";

import { ConflictResolutionDialog } from "@/components/shared/dialogs/conflict-resolution-dialog";
import { RequirementDraftRestoreDialog } from "./requirement-draft-restore-dialog";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { LinkTextarea } from "@/components/shared/smart-links/link-textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { StandardCreationAttempt } from "../../lib/standard-creation-store";
import {
  compareRequirementEdit,
  requirementDraft,
} from "../../lib/requirement-edit";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useFormDraft } from "@/hooks/use-form-draft";

import { REQUIREMENT_DOCUMENT_CONFLICT_FIELD_LABELS } from "../../constants/requirement-conflict-fields";
import { REQUIREMENT_DOCUMENT_STATUS_OPTIONS } from "../../constants/requirement-options";
import { requirementDocumentSchema } from "../../schemas/requirement-schema";
import type {
  RequirementDocumentFormErrors,
  RequirementDocumentFormValues,
} from "../../types/requirement-document-form";
import {
  RequirementDocumentUserField,
  type RequirementDocumentUserValues,
} from "./requirement-document-user-field";

type RequirementDocumentFormProps = {
  projectId: number;
  overviewHref?: string;
  mode: "create" | "update";
  creationAttempt?: StandardCreationAttempt | null;
  canUseStandardChapters?: boolean;
  canSubmit?: boolean;
  onFinishDeletedAttempt?: () => void;
  initialValues: RequirementDocumentFormValues;
  draftScope?: string;
  draftResourceId?: number | null;
  sourceVersion?: number;
  conflictVersion?: number;
  initialUsers?: RequirementDocumentUserValues;
  isPending: boolean;
  error?: Error | null;
  conflictValues?: RequirementDocumentFormValues | null;
  onCloseConflict?: () => void;
  onResolveConflict?: (
    values: RequirementDocumentFormValues,
  ) => Promise<unknown>;
  onSubmit: (values: RequirementDocumentFormValues) => Promise<unknown>;
};

export function RequirementDocumentForm({
  projectId,
  overviewHref,
  mode,
  creationAttempt = null,
  canUseStandardChapters = false,
  canSubmit = true,
  onFinishDeletedAttempt,
  initialValues,
  draftScope,
  draftResourceId = null,
  sourceVersion,
  conflictVersion,
  initialUsers = {},
  isPending,
  error,
  conflictValues,
  onCloseConflict,
  onResolveConflict,
  onSubmit,
}: RequirementDocumentFormProps) {
  const objectives = useProjectObjectives(projectId);
  const objectivesEnabled = Boolean(
    objectives.data?.enabled && objectives.data.state !== "restricted",
  );
  const goalInputId = useId();
  const prepareValues = (input: RequirementDocumentFormValues) => {
    if (objectivesEnabled) return input;
    const copy = { ...input };
    delete copy.projectGoal;
    delete copy.projectScope;
    delete copy.projectCompletionCriteria;
    return copy;
  };
  const titleId = useId();
  const standardChaptersId = useId();
  const documentCodeId = useId();
  const purposeId = useId();
  const targetSystemNameId = useId();
  const clientNameId = useId();
  const vendorNameId = useId();
  const approvedAtId = useId();
  const [values, setValues] = useState(initialValues);
  const isDirty = JSON.stringify(values) !== JSON.stringify(initialValues);
  const [errors, setErrors] = useState<RequirementDocumentFormErrors>({});
  const { user } = useAuth();
  const draftValues = requirementDraft(initialValues, values, sourceVersion);
  const draft = useFormDraft({
    userId: user?.id ?? null,
    scope: draftScope ?? "",
    values: draftValues,
    initialValues: requirementDraft(
      initialValues,
      initialValues,
      sourceVersion,
    ),
    serverDraft: draftScope
      ? {
          enabled: true,
          resourceType: "requirement_document",
          resourceId: draftResourceId,
          projectId,
        }
      : undefined,
    onRestore: setValues,
  });
  const guard = useDraftLeaveGuard(
    isDirty,
    "要件定義書にはまだ保存されていません。移動すると、下書きに反映されていない入力が失われます。",
    isPending,
  );
  const leavingForOverview =
    overviewHref && guard.destination?.pathname === overviewHref;
  const { returnTo } = useListNavigation(
    "/projects/joined/" +
      projectId +
      "/requirements" +
      (draftResourceId ? "/" + draftResourceId : ""),
  );
  const saved = () => {
    guard.markSaved();
    draft.clearDraft();
  };
  const conflict =
    conflictValues && compareRequirementEdit(conflictValues, draftValues);

  const handleSubmit = async (
    event: React.SyntheticEvent<HTMLFormElement, SubmitEvent>,
  ) => {
    event.preventDefault();
    if (!canSubmit || isPending || draft.loadingDraft) return;
    if (creationAttempt) {
      await onSubmit(creationAttempt.values)
        .then(() => {
          // 他のタブから確認した送信と入力が違う場合は、今の下書きを残す。
          if (
            JSON.stringify(prepareValues(values)) ===
            JSON.stringify(creationAttempt.values)
          )
            saved();
        })
        .catch(() => undefined);
      return;
    }

    const submittedValues =
      mode === "create" && !values.documentCode.trim()
        ? {
            ...values,
            documentCode: `REQ-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          }
        : values;
    if (submittedValues !== values) setValues(submittedValues);
    const result = requirementDocumentSchema.safeParse(submittedValues);

    if (!result.success) {
      const fieldErrors = result.error.flatten().fieldErrors;

      setErrors({
        title: fieldErrors.title?.[0],
        documentCode: fieldErrors.documentCode?.[0],
        status: fieldErrors.status?.[0],
        projectGoal: fieldErrors.projectGoal?.[0],
        projectScope: fieldErrors.projectScope?.[0],
        projectCompletionCriteria: fieldErrors.projectCompletionCriteria?.[0],
      });
      const goalError = (
        ["projectGoal", "projectScope", "projectCompletionCriteria"] as const
      ).find((key) => fieldErrors[key]?.length);
      requestAnimationFrame(() =>
        document
          .getElementById(
            fieldErrors.title
              ? titleId
              : goalError
                ? `${goalInputId}-${goalError}`
                : documentCodeId,
          )
          ?.focus(),
      );
      return;
    }

    setErrors({});
    await onSubmit(prepareValues(result.data))
      .then(saved)
      .catch(() => undefined);
  };

  const updateValue = <TKey extends keyof RequirementDocumentFormValues>(
    field: TKey,
    value: RequirementDocumentFormValues[TKey],
  ) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  return (
    <>
      {overviewHref ? (
        <Button variant="outline" size="sm" asChild className="self-start">
          <Link href={overviewHref} aria-disabled={isPending}>
            案件概要へ戻る
          </Link>
        </Button>
      ) : null}
      <ConfirmDialog
        {...guard.dialogProps}
        title={
          leavingForOverview
            ? "保存前の変更があります"
            : guard.dialogProps.title
        }
        description={
          leavingForOverview
            ? "案件の目標はまだ更新されていません。編集を続けて保存するか、保存せずに概要へ戻れます。"
            : guard.dialogProps.description
        }
        confirmLabel={
          leavingForOverview ? "保存せずに概要へ" : "保存せずに移動"
        }
        cancelLabel={
          leavingForOverview ? "編集を続ける" : guard.dialogProps.cancelLabel
        }
      />
      <form
        className="@container/document-form min-w-0 max-w-3xl"
        onSubmit={handleSubmit}
      >
        {creationAttempt ? (
          <Alert className="mb-4">
            <AlertTitle>
              {onFinishDeletedAttempt
                ? "作成結果を確認しました"
                : "作成結果を確認中"}
            </AlertTitle>
            <AlertDescription>
              {onFinishDeletedAttempt ? (
                "作成済みの文書は削除されています。この送信で再作成せず、入力を残して確認を終了できます。"
              ) : (
                <>
                  送信した「{creationAttempt.values.title}
                  」の内容を保ったまま、同じ結果を確認します。送信後の再表示でも文書と章を重複して作りません。
                </>
              )}
            </AlertDescription>
          </Alert>
        ) : null}
        <fieldset
          disabled={
            draft.loadingDraft ||
            isPending ||
            (mode === "create" && Boolean(creationAttempt))
          }
          className="min-w-0"
        >
          <FieldGroup>
            <Field data-invalid={errors.title ? true : undefined}>
              <FieldLabel htmlFor={titleId}>
                要件定義書の名前（必須）
              </FieldLabel>
              <Input
                id={titleId}
                name="title"
                placeholder="例: 会員サービスの要件定義…"
                value={values.title}
                onChange={(event) => updateValue("title", event.target.value)}
                aria-invalid={Boolean(errors.title)}
              />
              {errors.title ? <FieldError>{errors.title}</FieldError> : null}
            </Field>

            <Field>
              <FieldLabel htmlFor={purposeId}>
                目的・チームで実現したいこと
              </FieldLabel>
              <LinkTextarea
                id={purposeId}
                images={{ projectId, kind: "requirement" }}
                placeholder="誰の、どの困りごとを解決するかを書きます…"
                value={values.purpose}
                onValueChange={(value) => updateValue("purpose", value)}
              />
            </Field>

            {objectivesEnabled ? (
              <details
                className="border-t pt-3"
                open={
                  errors.projectGoal ||
                  errors.projectScope ||
                  errors.projectCompletionCriteria
                    ? true
                    : undefined
                }
              >
                <summary className="cursor-pointer rounded-sm text-sm font-medium focus-visible:outline-2">
                  案件のゴール・範囲・完了条件（任意）
                </summary>
                <FieldGroup className="mt-4">
                  <FieldDescription>
                    この文書に保存した内容を案件概要から参照できます。既存の文書の目的とは別に、必要な項目だけ追記します。
                  </FieldDescription>
                  {(
                    [
                      ["projectGoal", "ゴール・実現すること"],
                      ["projectScope", "対象範囲・対象外"],
                      ["projectCompletionCriteria", "案件の完了条件"],
                    ] as const
                  ).map(([key, label]) => (
                    <Field key={key} data-invalid={Boolean(errors[key])}>
                      <FieldLabel htmlFor={`${goalInputId}-${key}`}>
                        {label}
                      </FieldLabel>
                      <Textarea
                        id={`${goalInputId}-${key}`}
                        name={key}
                        value={values[key] ?? ""}
                        maxLength={20000}
                        aria-invalid={Boolean(errors[key])}
                        onChange={(event) =>
                          updateValue(key, event.target.value)
                        }
                      />
                      {errors[key] ? (
                        <FieldError>{errors[key]}</FieldError>
                      ) : null}
                    </Field>
                  ))}
                </FieldGroup>
              </details>
            ) : null}

            <p className="text-sm text-muted-foreground">
              名前だけで始められます。保存後に要件を書き、まだ決まっていないことは未決事項として相談できます。
            </p>
            {mode === "create" ? (
              <Field>
                <div className="flex items-start gap-3">
                  <Checkbox
                    id={standardChaptersId}
                    checked={
                      canUseStandardChapters &&
                      values.standardChapters !== false
                    }
                    disabled={!canUseStandardChapters}
                    onCheckedChange={(checked) =>
                      updateValue("standardChapters", checked === true)
                    }
                  />
                  <FieldLabel htmlFor={standardChaptersId}>
                    標準7章も作成（本文は空）
                  </FieldLabel>
                </div>
                <FieldDescription>
                  {canUseStandardChapters
                    ? "背景・目的／対象範囲／利用者・業務／機能要件／非機能要件／受け入れ条件／未決事項・制約。案内文は本文に保存しません。外すと章なしで作成します。"
                    : "標準章を作るには文書の作成・編集権限が必要です。現在は章なしで文書を作成します。"}
                </FieldDescription>
              </Field>
            ) : null}
            <details
              className="border-t pt-3"
              open={errors.documentCode || errors.status ? true : undefined}
            >
              <summary className="cursor-pointer rounded-sm text-sm font-medium focus-visible:outline-2">
                分類・担当・承認情報（後から設定できます）
              </summary>
              <FieldGroup className="mt-4">
                <div className="grid gap-4 @min-[24rem]/document-form:grid-cols-2">
                  <Field data-invalid={errors.documentCode ? true : undefined}>
                    <FieldLabel htmlFor={documentCodeId}>
                      {mode === "create"
                        ? "ドキュメントコード（任意）"
                        : "ドキュメントコード"}
                    </FieldLabel>
                    <Input
                      id={documentCodeId}
                      value={values.documentCode}
                      onChange={(event) =>
                        updateValue("documentCode", event.target.value)
                      }
                      aria-invalid={Boolean(errors.documentCode)}
                    />
                    {errors.documentCode ? (
                      <FieldError>{errors.documentCode}</FieldError>
                    ) : null}
                    {mode === "create" && (
                      <FieldDescription>
                        空欄なら保存時に自動で付与します。
                      </FieldDescription>
                    )}
                  </Field>

                  <Field data-invalid={errors.status ? true : undefined}>
                    <FieldLabel>ステータス</FieldLabel>
                    <Select
                      value={values.status}
                      onValueChange={(value) => updateValue("status", value)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="ステータスを選択" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {REQUIREMENT_DOCUMENT_STATUS_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    {errors.status ? (
                      <FieldError>{errors.status}</FieldError>
                    ) : null}
                  </Field>
                </div>

                <div className="grid gap-4 @min-[24rem]/document-form:grid-cols-2 @min-[42rem]/document-form:grid-cols-3">
                  <Field>
                    <FieldLabel htmlFor={targetSystemNameId}>
                      対象システム
                    </FieldLabel>
                    <Input
                      id={targetSystemNameId}
                      value={values.targetSystemName}
                      onChange={(event) =>
                        updateValue("targetSystemName", event.target.value)
                      }
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={clientNameId}>クライアント</FieldLabel>
                    <Input
                      id={clientNameId}
                      value={values.clientName}
                      onChange={(event) =>
                        updateValue("clientName", event.target.value)
                      }
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={vendorNameId}>ベンダー</FieldLabel>
                    <Input
                      id={vendorNameId}
                      value={values.vendorName}
                      onChange={(event) =>
                        updateValue("vendorName", event.target.value)
                      }
                    />
                  </Field>
                </div>

                <div className="grid gap-4 @min-[24rem]/document-form:grid-cols-2">
                  <RequirementDocumentUserField
                    projectId={projectId}
                    label="作成者"
                    value={values.authorId}
                    initialUser={initialUsers.author ?? null}
                    onChange={(value) => updateValue("authorId", value)}
                  />
                  <RequirementDocumentUserField
                    projectId={projectId}
                    label="レビュー担当"
                    value={values.reviewerId}
                    initialUser={initialUsers.reviewer ?? null}
                    onChange={(value) => updateValue("reviewerId", value)}
                  />
                  <RequirementDocumentUserField
                    projectId={projectId}
                    label="承認者"
                    value={values.approverId}
                    initialUser={initialUsers.approver ?? null}
                    onChange={(value) => updateValue("approverId", value)}
                  />
                  <Field>
                    <FieldLabel htmlFor={approvedAtId}>承認日時</FieldLabel>
                    <Input
                      id={approvedAtId}
                      type="datetime-local"
                      value={values.approvedAt}
                      onChange={(event) =>
                        updateValue("approvedAt", event.target.value)
                      }
                    />
                  </Field>
                </div>
              </FieldGroup>
            </details>
          </FieldGroup>
        </fieldset>
        {!onFinishDeletedAttempt ? <FormApiError error={error} /> : null}
        <StickyFormActions className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t py-3">
          <RequirementDraftStatus
            dirty={isDirty}
            saving={isPending}
            draft={draft}
          />
          <Button type="button" asChild variant="outline">
            <Link href={returnTo} aria-disabled={isPending}>
              {mode === "create" ? "一覧へ戻る" : "詳細へ戻る"}
            </Link>
          </Button>
          {onFinishDeletedAttempt ? (
            <Button
              type="button"
              variant="outline"
              onClick={onFinishDeletedAttempt}
            >
              入力を残して確認を終了
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={draft.loadingDraft || isPending || !canSubmit}
            >
              {creationAttempt
                ? "同じ内容で作成結果を確認"
                : mode === "create"
                  ? "保存して要件を書く"
                  : "変更を保存"}
            </Button>
          )}
        </StickyFormActions>
      </form>

      {conflict && conflictValues && onCloseConflict && onResolveConflict ? (
        <ConflictResolutionDialog
          key={conflictVersion}
          open
          requireChoice
          description={
            conflict.fields.length
              ? "両方で編集した項目を選んでください。自分が編集していない項目は最新の内容を残します。"
              : "自分が編集していない項目は最新の内容を残します。"
          }
          fields={conflict.fields}
          localValues={conflict.local}
          currentValues={conflictValues}
          fieldLabels={REQUIREMENT_DOCUMENT_CONFLICT_FIELD_LABELS}
          isPending={isPending}
          onOpenChange={(open) => !open && onCloseConflict()}
          onResolve={async (resolvedValues) => {
            await onResolveConflict(prepareValues(resolvedValues));
            saved();
          }}
        />
      ) : null}
      {!creationAttempt && (
        <RequirementDraftRestoreDialog
          draft={draft}
          current={mode === "update" ? initialValues : undefined}
          fieldLabels={REQUIREMENT_DOCUMENT_CONFLICT_FIELD_LABELS}
        />
      )}
    </>
  );
}

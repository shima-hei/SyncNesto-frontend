"use client";

import { useRef, useState } from "react";

import { useInspectorFormState } from "@/components/shared/detail/inspector-form-guard";
import { ConflictResolutionDialog } from "@/components/shared/dialogs/conflict-resolution-dialog";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { SaveStatus } from "@/components/shared/forms/save-status";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  getConflictCurrent,
  getConflictFields,
  isVersionConflictError,
} from "@/lib/api/conflict";
import { updateQaItemProjectsProjectIdQaItemsQaIdPatch as updateQaItem } from "@/lib/api/generated/qa/qa";
import type { QaItemRead } from "@/lib/api/generated/model";

import { QA_CHANGE_FIELD_LABELS } from "../../lib/qa";
import {
  type QaFieldPermissions,
  qaUpdatePayload,
  qaValuesChanged,
} from "../../lib/qa-payload";
import {
  QaItemFields,
  type QaItemErrors,
  type QaItemValues,
  qaItemValues,
  validateQaItem,
} from "./qa-item-fields";

const FIELD_LABELS: Partial<Record<keyof QaItemValues, string>> = {
  title: QA_CHANGE_FIELD_LABELS.title,
  question: QA_CHANGE_FIELD_LABELS.question,
  answerer: QA_CHANGE_FIELD_LABELS.answerer_id,
  dueDate: QA_CHANGE_FIELD_LABELS.due_date,
  categoryId: QA_CHANGE_FIELD_LABELS.category_id,
  visibility: QA_CHANGE_FIELD_LABELS.visibility,
  requirementDocumentId: QA_CHANGE_FIELD_LABELS.requirement_document_id,
  blocksApproval: QA_CHANGE_FIELD_LABELS.blocks_approval,
  impactScope: QA_CHANGE_FIELD_LABELS.impact_scope,
};

// 質問の項目の編集。後から保存した側は上書きせず、競合として両方の値を比べて選ぶ。
export function QaEditForm({
  projectId,
  item,
  permissions,
  onSaved,
  onCancel,
}: {
  projectId: number;
  item: QaItemRead;
  permissions: QaFieldPermissions;
  onSaved: (item: QaItemRead) => void;
  onCancel: () => void;
}) {
  // 編集開始時点の値を基準にし、再取得で入力を消さない。
  const [base, setBase] = useState(() => ({
    values: qaItemValues(item),
    version: item.version,
  }));
  const [values, setValues] = useState(base.values);
  const [errors, setErrors] = useState<QaItemErrors>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [unknown, setUnknown] = useState(false);
  const [conflict, setConflict] = useState<QaItemRead | null>(null);
  const inFlight = useRef(false);
  const dirty = qaValuesChanged(values, base.values);
  useInspectorFormState(dirty, pending);

  async function save(
    next: QaItemValues,
    original: QaItemValues,
    version: number,
  ) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    setUnknown(false);
    try {
      const saved = await updateQaItem(
        projectId,
        item.id,
        qaUpdatePayload(original, next, version, permissions),
      );
      setConflict(null);
      onSaved(saved);
    } catch (caught) {
      const current = getConflictCurrent<QaItemRead>(caught);
      if (isVersionConflictError(caught) && current) {
        setConflict(current);
      } else if (mutationFailure(caught) === "unknown") {
        // 通信が切れた場合は保存されたか分からないため、最新を確認してもらう。
        setUnknown(true);
      } else {
        setError(caught instanceof Error ? caught : new Error(String(caught)));
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  const currentValues = conflict ? qaItemValues(conflict) : null;
  return (
    <form
      noValidate
      className="@container grid min-w-0 grid-cols-1 gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const found = validateQaItem(values);
        setErrors(found);
        if (Object.keys(found).length) return;
        void save(values, base.values, base.version);
      }}
    >
      <QaItemFields
        projectId={projectId}
        values={values}
        errors={errors}
        disabled={pending}
        canEditQuestion={permissions.canEditQuestion}
        canManage={permissions.canManage}
        canLinkRequirement={permissions.canLinkRequirement}
        onChange={(next) => {
          setValues(next);
          setErrors({});
        }}
      />
      <FormApiError error={error} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <SaveStatus
          saving={pending}
          dirty={dirty}
          failed={Boolean(error)}
          conflict={Boolean(conflict)}
          unknown={
            unknown
              ? "保存できたか確認できませんでした。最新の内容を確認してください。"
              : undefined
          }
        />
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onCancel}
        >
          キャンセル
        </Button>
        <Button type="submit" disabled={pending || !dirty}>
          {pending ? <Spinner data-icon="inline-start" /> : null}
          保存
        </Button>
      </div>
      {conflict && currentValues ? (
        <ConflictResolutionDialog<QaItemValues>
          open
          fields={getConflictFields({
            original: base.values,
            local: values,
            current: currentValues,
          })}
          localValues={values}
          currentValues={currentValues}
          fieldLabels={FIELD_LABELS}
          valueFormatters={{
            answerer: (value) =>
              (value as QaItemValues["answerer"])?.name ?? "未割り当て",
          }}
          isPending={pending}
          description="ほかの人がこのQ&Aを更新しました。項目ごとに残す値を選んでください。"
          onOpenChange={(open) => !open && setConflict(null)}
          onResolve={async (resolved) => {
            const next = { values: currentValues, version: conflict.version };
            setBase(next);
            setValues(resolved);
            await save(resolved, next.values, next.version);
          }}
        />
      ) : null}
    </form>
  );
}

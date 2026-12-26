"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { FormApiError } from "@/components/shared/forms/form-api-error";
import { FormSubmitButton } from "@/components/shared/forms/form-submit-button";
import { useInspectorFormState } from "@/components/shared/detail/inspector-form-guard";
import { createQaItemProjectsProjectIdQaItemsPost as createQaItem } from "@/lib/api/generated/qa/qa";
import type { QaItemRead, QaLinkCreate } from "@/lib/api/generated/model";

import { qaDetailHref } from "../../lib/qa";
import {
  type QaFieldPermissions,
  qaCreatePayload,
  qaValuesChanged,
} from "../../lib/qa-payload";
import {
  emptyQaItemValues,
  QaItemFields,
  type QaItemErrors,
  type QaItemValues,
  validateQaItem,
} from "./qa-item-fields";

// 詳細登録。登録後は同じペインで続けて入力でき、登録した質問の詳細へ移動できる。
// 設計画面などの「質問する」からは、その項目を関連付けた状態で登録する（QA-005）。
export function QaCreateForm({
  projectId,
  permissions,
  link,
  initialValues = emptyQaItemValues,
  onCreated,
}: {
  projectId: number;
  permissions: QaFieldPermissions;
  link?: { target: QaLinkCreate; label: string };
  // 要件定義書の未決事項欄からは、その要件定義書を選んだ状態で始める（OI-002）。
  initialValues?: QaItemValues;
  onCreated: (item: QaItemRead) => void | Promise<void>;
}) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<QaItemErrors>({});
  const [error, setError] = useState<Error | null>(null);
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState<QaItemRead | null>(null);
  const inFlight = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  useInspectorFormState(qaValuesChanged(values, initialValues), pending);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const found = validateQaItem(values);
    setErrors(found);
    if (Object.keys(found).length) {
      // エラー表示が描画されてから、最初の誤りへ移る。
      requestAnimationFrame(() =>
        form.current
          ?.querySelector<HTMLElement>("[aria-invalid='true']")
          ?.focus(),
      );
      return;
    }
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      const item = await createQaItem(projectId, {
        ...qaCreatePayload(values, permissions),
        ...(link ? { link: link.target } : {}),
      });
      setCreated(item);
      setValues(initialValues);
      // 続けて登録できるよう、完了表示の見える先頭へ戻して件名へ移る。
      requestAnimationFrame(() => {
        form.current?.scrollTo({ top: 0 });
        form.current?.querySelector<HTMLElement>("input")?.focus();
      });
      await onCreated(item);
    } catch (caught) {
      // 失敗時は入力を残す。
      setError(caught instanceof Error ? caught : new Error(String(caught)));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={submit}
      className="@container grid min-h-0 min-w-0 grid-cols-1 content-start gap-4 overflow-y-auto p-4 pt-12"
    >
      <h2 className="text-base font-semibold">Q&Aを登録</h2>
      {link ? (
        <p className="text-sm text-muted-foreground">
          関連付ける項目：
          <span className="font-medium text-foreground">{link.label}</span>
        </p>
      ) : null}
      {created ? (
        <p role="status" className="text-sm">
          {created.qa_code} を登録しました。
          <Link
            className="ms-2 font-medium text-primary underline-offset-4 hover:underline"
            href={qaDetailHref(projectId, created.id)}
          >
            詳細を開く
          </Link>
        </p>
      ) : null}
      <QaItemFields
        projectId={projectId}
        values={values}
        errors={errors}
        disabled={pending}
        canManage={permissions.canManage}
        canLinkRequirement={permissions.canLinkRequirement}
        onChange={(next) => {
          setValues(next);
          setErrors({});
        }}
      />
      <FormApiError error={error} />
      <div className="flex justify-end">
        <FormSubmitButton isPending={pending}>登録</FormSubmitButton>
      </div>
    </form>
  );
}

"use client";

import { useId } from "react";

import { MarkdownTextarea } from "@/components/shared/forms/markdown-textarea";
import { Checkbox } from "@/components/ui/checkbox";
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
import type {
  QaItemRead,
  QaItemReadVisibility,
  QaUserRead,
} from "@/lib/api/generated/model";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { pendingBodyImages } from "@/lib/markdown-body-images";

import {
  useQaCategories,
  useRequirementDocumentOptions,
} from "../../hooks/use-qa-options";
import { PENDING_IMAGE_MESSAGE, QA_VISIBILITY_LABELS } from "../../lib/qa";
import { QaAnswererField } from "./qa-answerer-field";

export type QaItemValues = {
  title: string;
  question: string;
  answerer: QaUserRead | null;
  dueDate: string;
  categoryId: number | null;
  visibility: QaItemReadVisibility;
  requirementDocumentId: number | null;
  blocksApproval: boolean;
  impactScope: string;
};

export type QaItemErrors = Partial<Record<keyof QaItemValues, string>>;

export const emptyQaItemValues: QaItemValues = {
  title: "",
  question: "",
  answerer: null,
  dueDate: "",
  categoryId: null,
  visibility: "internal",
  requirementDocumentId: null,
  blocksApproval: false,
  impactScope: "",
};

export function qaItemValues(item: QaItemRead): QaItemValues {
  return {
    title: item.title,
    question: item.question,
    answerer: item.answerer,
    dueDate: item.due_date ?? "",
    categoryId: item.category?.id ?? null,
    visibility: item.visibility,
    requirementDocumentId: item.requirement_document_id,
    blocksApproval: item.blocks_approval,
    impactScope: item.impact_scope ?? "",
  };
}

export function validateQaItem(values: QaItemValues): QaItemErrors {
  const errors: QaItemErrors = {};
  if (!values.title.trim()) errors.title = "件名を入力してください";
  else if (values.title.length > 255)
    errors.title = "件名は255文字以内で入力してください";
  if (values.question.length > 20000)
    errors.question = "質問内容は20,000文字以内で入力してください";
  else if (pendingBodyImages(values.question).length)
    errors.question = PENDING_IMAGE_MESSAGE;
  if (values.impactScope.length > 2000)
    errors.impactScope = "影響範囲は2,000文字以内で入力してください";
  if (values.blocksApproval && values.requirementDocumentId === null)
    errors.blocksApproval =
      "承認前に解決が必要にするには要件定義書を選んでください";
  return errors;
}

const NONE = "__none";

// 質問の項目。権限のない項目は表示だけにし、APIへも送らない。
export function QaItemFields({
  projectId,
  values,
  errors,
  disabled,
  canEditQuestion = true,
  canManage,
  canLinkRequirement,
  onChange,
}: {
  projectId: number;
  values: QaItemValues;
  errors: QaItemErrors;
  disabled?: boolean;
  canEditQuestion?: boolean;
  canManage: boolean;
  canLinkRequirement: boolean;
  onChange: (values: QaItemValues) => void;
}) {
  const id = useId();
  // 画像の添付は社内ユーザーだけ（APIでも拒否する）。
  const internal = useAuth().user?.user_type === "internal";
  const { categories } = useQaCategories(projectId);
  const { documents } = useRequirementDocumentOptions(
    projectId,
    canLinkRequirement || values.requirementDocumentId !== null,
  );
  const set = <K extends keyof QaItemValues>(key: K, value: QaItemValues[K]) =>
    onChange({ ...values, [key]: value });
  const locked = disabled || !canEditQuestion;
  const errorId = (key: string) => `${id}-${key}-error`;
  return (
    <FieldGroup className="gap-4">
      <Field data-invalid={errors.title ? true : undefined}>
        <FieldLabel htmlFor={`${id}-title`}>
          件名<span className="text-destructive">*</span>
        </FieldLabel>
        <Input
          id={`${id}-title`}
          value={values.title}
          maxLength={255}
          required
          disabled={locked}
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? errorId("title") : undefined}
          onChange={(event) => set("title", event.target.value)}
        />
        {errors.title ? (
          <FieldError id={errorId("title")}>{errors.title}</FieldError>
        ) : null}
      </Field>
      <Field data-invalid={errors.question ? true : undefined}>
        <FieldLabel htmlFor={`${id}-question`}>質問内容</FieldLabel>
        <MarkdownTextarea
          id={`${id}-question`}
          value={values.question}
          disabled={locked}
          placeholder="確認したいこと、背景、選択肢などを書きます"
          images={internal ? { projectId, kind: "qa" } : undefined}
          onChange={(question) => set("question", question)}
        />
        {errors.question ? <FieldError>{errors.question}</FieldError> : null}
      </Field>
      <div className="grid grid-cols-1 gap-4 @md:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={`${id}-answerer`}>回答者</FieldLabel>
          <QaAnswererField
            customer={values.visibility === "customer"}
            projectId={projectId}
            id={`${id}-answerer`}
            value={values.answerer?.id ?? null}
            current={values.answerer}
            disabled={locked}
            onChange={(user) =>
              set("answerer", user ? { id: user.id, name: user.name } : null)
            }
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-due`}>回答希望日</FieldLabel>
          <Input
            id={`${id}-due`}
            type="date"
            value={values.dueDate}
            disabled={locked}
            onChange={(event) => set("dueDate", event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-category`}>分類</FieldLabel>
          <Select
            value={
              values.categoryId === null ? NONE : String(values.categoryId)
            }
            disabled={locked}
            onValueChange={(value) =>
              set("categoryId", value === NONE ? null : Number(value))
            }
          >
            <SelectTrigger id={`${id}-category`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value={NONE}>分類なし</SelectItem>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={String(category.id)}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-visibility`}>公開範囲</FieldLabel>
          <Select
            value={values.visibility}
            disabled={disabled || !canManage}
            onValueChange={(value) =>
              set("visibility", value as QaItemReadVisibility)
            }
          >
            <SelectTrigger id={`${id}-visibility`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {Object.entries(QA_VISIBILITY_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {!canManage ? (
            <FieldDescription>公開範囲は管理者が変更します。</FieldDescription>
          ) : null}
        </Field>
      </div>
      {canLinkRequirement ? (
        <fieldset className="grid min-w-0 grid-cols-1 gap-4 border-t pt-4">
          <legend className="text-sm font-medium">未決事項として扱う</legend>
          <Field>
            <FieldLabel htmlFor={`${id}-document`}>要件定義書</FieldLabel>
            <Select
              value={
                values.requirementDocumentId === null
                  ? NONE
                  : String(values.requirementDocumentId)
              }
              disabled={disabled}
              onValueChange={(value) =>
                onChange({
                  ...values,
                  requirementDocumentId: value === NONE ? null : Number(value),
                  blocksApproval:
                    value === NONE ? false : values.blocksApproval,
                })
              }
            >
              <SelectTrigger id={`${id}-document`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={NONE}>紐付けない</SelectItem>
                  {documents.map((document) => (
                    <SelectItem key={document.id} value={String(document.id)}>
                      {document.title}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
          <Field
            orientation="horizontal"
            data-invalid={errors.blocksApproval ? true : undefined}
          >
            <Checkbox
              id={`${id}-blocks`}
              checked={values.blocksApproval}
              disabled={disabled || values.requirementDocumentId === null}
              onCheckedChange={(checked) =>
                set("blocksApproval", checked === true)
              }
            />
            <FieldLabel htmlFor={`${id}-blocks`} className="font-normal">
              正式承認の前に解決が必要
            </FieldLabel>
          </Field>
          {errors.blocksApproval ? (
            <FieldError>{errors.blocksApproval}</FieldError>
          ) : null}
          <Field data-invalid={errors.impactScope ? true : undefined}>
            <FieldLabel htmlFor={`${id}-impact`}>影響範囲</FieldLabel>
            <Textarea
              id={`${id}-impact`}
              value={values.impactScope}
              maxLength={2000}
              rows={2}
              disabled={disabled}
              onChange={(event) => set("impactScope", event.target.value)}
            />
            {errors.impactScope ? (
              <FieldError>{errors.impactScope}</FieldError>
            ) : null}
          </Field>
        </fieldset>
      ) : null}
    </FieldGroup>
  );
}

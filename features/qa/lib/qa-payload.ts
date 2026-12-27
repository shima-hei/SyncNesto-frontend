import type { QaItemCreate, QaItemUpdate } from "@/lib/api/generated/model";

import type { QaItemValues } from "../components/forms/qa-item-fields";

// 権限のない項目は送らない。送るとAPIが403を返すため。
export function qaCreatePayload(
  values: QaItemValues,
  { canManage, canLinkRequirement }: QaFieldPermissions,
): QaItemCreate {
  return {
    title: values.title.trim(),
    question: values.question,
    answerer_id: values.answerer?.id ?? null,
    due_date: values.dueDate || null,
    category_id: values.categoryId,
    ...(canManage ? { visibility: values.visibility } : {}),
    ...(canLinkRequirement
      ? {
          requirement_document_id: values.requirementDocumentId,
          blocks_approval: values.blocksApproval,
          impact_scope: values.impactScope.trim() || null,
        }
      : {}),
  };
}

export type QaFieldPermissions = {
  canEditQuestion: boolean;
  canManage: boolean;
  canLinkRequirement: boolean;
};

// 変更した項目だけを送る。サーバー側も変わらない項目を無視する。
export function qaUpdatePayload(
  original: QaItemValues,
  values: QaItemValues,
  version: number,
  { canEditQuestion, canManage, canLinkRequirement }: QaFieldPermissions,
): QaItemUpdate {
  const body: QaItemUpdate = { version };
  if (canEditQuestion) {
    if (values.title !== original.title) body.title = values.title.trim();
    if (values.question !== original.question) body.question = values.question;
    if (values.answerer?.id !== original.answerer?.id)
      body.answerer_id = values.answerer?.id ?? null;
    if (values.dueDate !== original.dueDate)
      body.due_date = values.dueDate || null;
    if (values.categoryId !== original.categoryId)
      body.category_id = values.categoryId;
  }
  if (canManage && values.visibility !== original.visibility)
    body.visibility = values.visibility;
  if (canLinkRequirement) {
    if (values.requirementDocumentId !== original.requirementDocumentId)
      body.requirement_document_id = values.requirementDocumentId;
    if (values.blocksApproval !== original.blocksApproval)
      body.blocks_approval = values.blocksApproval;
    if (values.impactScope !== original.impactScope)
      body.impact_scope = values.impactScope.trim() || null;
  }
  return body;
}

export const qaValuesChanged = (a: QaItemValues, b: QaItemValues) =>
  JSON.stringify(a) !== JSON.stringify(b);

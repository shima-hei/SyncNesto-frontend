import {
  kindLabels,
  statusLabels,
} from "@/features/specifications/lib/specification";
import { getRequirementSectionTypeLabel } from "@/features/requirements/constants/requirement-options";
import {
  getRequirementDetailFieldLabel,
  getRequirementDetailTypeLabel,
} from "@/features/requirements/lib/requirement-detail-metadata";
import {
  getRequirementDocumentStatusLabel,
  getRequirementPriorityLabel,
  getRequirementStatusLabel,
  getRequirementTypeLabel,
} from "@/lib/requirements/requirement-labels";

const specificationLabel = (labels: Record<string, string>, value: string) =>
  Object.hasOwn(labels, value) ? labels[value] : value;

const statusLabel = (nodeKind: string, value: string) => {
  if (nodeKind === "specification")
    return specificationLabel(statusLabels, value);
  return nodeKind === "requirement"
    ? getRequirementStatusLabel(value)
    : getRequirementDocumentStatusLabel(value);
};

/** 固定版の保存値のうち、選択肢の値だけを画面用の名前へ置き換える。本文は変えない。 */
export function publicationValue(
  nodeKind: string,
  key: string,
  value: unknown,
): unknown {
  if (key === "detail_json" && value && typeof value === "object")
    return Object.entries(value)
      .map(
        ([field, item]) =>
          `${getRequirementDetailFieldLabel(field)}：${
            typeof item === "string" ? item : JSON.stringify(item)
          }`,
      )
      .join("\n");
  if (typeof value !== "string") return value;
  switch (key) {
    case "status":
      return statusLabel(nodeKind, value);
    case "priority":
      return getRequirementPriorityLabel(value);
    case "requirement_type":
      return getRequirementTypeLabel(value);
    case "section_type":
      return getRequirementSectionTypeLabel(value);
    case "detail_type":
      return getRequirementDetailTypeLabel(value);
    case "kind":
      return specificationLabel(kindLabels, value);
    default:
      return value;
  }
}

/** 固定した全項目を「項目名：値」の形で書き出す。 */
export const publicationText = (
  nodeKind: string,
  payload: Record<string, unknown>,
  labels: Record<string, string>,
) =>
  Object.entries(payload)
    .map(([key, raw]) => {
      const value = publicationValue(nodeKind, key, raw);
      const text =
        value === null || value === undefined || value === ""
          ? "記載なし"
          : typeof value === "string"
            ? value
            : JSON.stringify(value, null, 2);
      return `${labels[key] ?? key}：${text.includes("\n") ? "\n" : ""}${text}`;
    })
    .join("\n\n");

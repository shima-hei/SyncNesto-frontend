import type {
  ApiSpecification,
  DatabaseSpecification,
  ScreenSpecification,
  SpecificationRead,
  SpecificationLinkRead,
  SpecificationCreate,
  SpecificationListItem,
} from "@/lib/api/generated/model";
import { screenListLocationKeys } from "./screen-list-location";

export type Kind = "api" | "screen" | "database";
export type Content =
  | (ApiSpecification & { type: "api" })
  | (ScreenSpecification & { type: "screen" })
  | (DatabaseSpecification & { type: "database" });
export type Values = { title: string; summary: string; content: Content };
export const specificationKeys = {
  all: (projectId: number) => ["specifications", projectId] as const,
  detail: (projectId: number, id: number) =>
    ["specifications", projectId, id] as const,
};
export const specificationHref = (projectId: number, id?: number) =>
  `/projects/joined/${projectId}/specifications${id ? `/${id}` : ""}`;
export function screenListDetailHref(
  projectId: number,
  id: number,
  groupId: string,
  unclassified: boolean,
  tab?: string,
  current?: Pick<URLSearchParams, "get">,
) {
  const query = new URLSearchParams({ from: "list", kind: "screen" });
  for (const key of screenListLocationKeys) {
    const value = current?.get(key);
    if (value != null) query.set(key, value);
  }
  if (groupId) query.set("group", groupId);
  if (unclassified) query.set("unclassified", "1");
  if (tab) query.set("tab", tab);
  return `${specificationHref(projectId, id)}?${query}`;
}
export const kindLabels = {
  api: "API設計",
  screen: "画面設計",
  database: "DB設計",
} as const;
export const statusLabels = {
  draft: "下書き",
  in_review: "レビュー待ち",
  changes_requested: "修正依頼あり",
  approved: "承認済み",
} as const;
export const targetLabels = {
  requirement: "要件",
  task: "タスク",
  test_item: "テスト項目",
  specification: "設計対象",
  document: "参考ドキュメント",
} as const;

export function initialValues(kind: Kind, row?: SpecificationRead): Values {
  if (row)
    return {
      title: row.title,
      summary: row.summary ?? "",
      content:
        row.kind === "api"
          ? { ...(row.content as ApiSpecification), type: "api" }
          : row.kind === "screen"
            ? { ...(row.content as ScreenSpecification), type: "screen" }
            : { ...(row.content as DatabaseSpecification), type: "database" },
    };
  return {
    title: "",
    summary: "",
    content:
      kind === "api"
        ? {
            type: "api",
            method: null,
            path: "",
            request_fields: [],
            response_fields: [],
            responses: [],
          }
        : kind === "screen"
          ? { type: "screen", route: "", fields: [], actions: [], states: [] }
          : {
              type: "database",
              namespace: "public",
              columns: [],
              constraints: [],
            },
  };
}

export function toCreate(values: Values): SpecificationCreate {
  return { ...values, title: values.title.trim() };
}

export function relatedHref(projectId: number, target: SpecificationLinkRead) {
  const base = `/projects/joined/${projectId}`;
  const id = encodeURIComponent(target.target_id);
  switch (target.target_type) {
    case "requirement":
      return `${base}/requirements/${target.container_id}/items/${id}`;
    case "task":
      return `${base}/tasks/${id}`;
    case "test_item":
      return `${base}/test-designs/${target.container_id}?item=${id}`;
    case "specification":
      return specificationHref(projectId, Number(id));
    case "document":
      return `${base}/documents/${id}`;
  }
}

export const specificationCode = (
  row: Pick<SpecificationListItem, "kind" | "id">,
) =>
  `${{ api: "API", screen: "SCR", database: "DB" }[row.kind]}-${String(row.id).padStart(4, "0")}`;
export const reviewElementId = (path: string) =>
  `specification-field-${encodeURIComponent(path)}`;

export type DesignReviewQuote = { quote: string; quote_start: number };
export type DesignReviewTarget = { path: string; quote?: DesignReviewQuote };

export function reviewPathLabel(values: Values, path: string): string {
  if (path === "content" && values.content.type === "database")
    return "テーブル全体";
  const labels: Record<string, string> = {
    title: "設計書名",
    screen: "画面全体",
    summary: "目的",
    path: "APIパス",
    method: "HTTPメソッド",
    authentication: "認証方法",
    authorization: "操作権限",
    route: "画面URL",
    audience: "利用者・権限",
    reference_url: "参考URL",
    notes: "補足",
    transitions: "画面遷移",
    columns: "カラム",
    constraints: "制約",
    indexes: "インデックス",
    relationships: "論理リレーション",
    artboards: "ワイヤーフレーム",
    area: "範囲",
    mockups: "HTMLモックアップ",
    html: "HTML",
    css: "CSS",
    processing_steps: "処理ステップ",
    physical_name: "物理名",
    screen_kind: "画面種別",
    request_fields: "リクエスト項目",
    response_fields: "レスポンス項目",
    fields: "画面項目",
    actions: "操作・遷移",
    states: "状態・権限",
    mappings: "項目の対応・変換",
    responses: "成功・エラー時の応答",
    name: "項目名",
    data_type: "データ型",
    required: "必須条件",
    location: "項目の役割",
    description: "内容・条件",
    validation: "入力規則",
    example: "記入例",
    destination: "遷移先・応答例",
  };
  const parts = path.split("/");
  if (
    values.content.type === "api" &&
    parts[1] === "operation" &&
    parts[2] === "responses" &&
    parts[4] === "description"
  ) {
    return `${parts[3]}のレスポンス説明`;
  }
  if (parts[1] === "annotations" && values.content.type === "screen") {
    const content = values.content;
    const annotation = content.annotations?.find(
      (item) => item.id === parts[2],
    );
    const field = content.fields?.find(
      (item) => item.id === annotation?.field_id,
    );
    return field?.name
      ? `レイアウトの領域 / ${field.name}`
      : "レイアウトの領域";
  }
  if (
    values.content.type === "screen" &&
    parts[1] === "actions" &&
    parts[5] === "api_use" &&
    parts[6] === "items"
  ) {
    const step = values.content.actions
      ?.find((event) => event.id === parts[2])
      ?.steps?.find((entry) => entry.id === parts[4]);
    const name = step?.api_use?.items?.find(
      (item) => item.id === parts[7],
    )?.name;
    const subject =
      parts[8] === "contract_path"
        ? "API利用要求の契約マッピング"
        : "API利用要求";
    return name ? `${subject} / ${name}` : subject;
  }
  if (parts.length <= 2) return labels[parts.at(-1) ?? ""] ?? "設計内容";
  const content = values.content as unknown as Record<string, unknown>;
  const rows = content[parts[1]];
  const item = Array.isArray(rows)
    ? rows.find((row: { id?: string }) => row.id === parts[2])
    : undefined;
  return `${labels[parts[1]] ?? "設計内容"} / ${item?.name || "名称未設定・削除済みの項目"}${parts[3] ? ` / ${labels[parts[3]] ?? "内容"}` : ""}`;
}

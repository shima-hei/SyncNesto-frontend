import type { SpecificationUpdateChangeKind } from "@/lib/api/generated/model";
import type { Kind, Values } from "./specification";

export type EditPurpose = SpecificationUpdateChangeKind;

/** 改修予定のときに、同じ場所で切り替える表示。 */
export const revisionViews = {
  after: "改修後",
  live: "今の実装",
  diff: "変更点",
} as const;
export type RevisionView = keyof typeof revisionViews;
export const revisionView = (value: string | null | undefined): RevisionView =>
  value === "live" || value === "diff" ? value : "after";

type Json = Record<string, unknown>;
type Item = Json & { id?: string };

/** 一覧として比べる本文の項目。BEの変更点と同じ順に並べる。 */
const listSections: Record<Kind, readonly string[]> = {
  screen: [
    "mockups",
    "artboards",
    "layout_images",
    "fields",
    "actions",
    "states",
    "transitions",
    "mappings",
    "shared_layouts",
  ],
  api: [
    "request_fields",
    "response_fields",
    "responses",
    "processing_steps",
    "mappings",
  ],
  database: ["columns", "constraints", "indexes", "relationships", "mappings"],
};
export const layoutSections = ["mockups", "artboards", "layout_images"];
/** 実装する内容ではない、確認や代表表示の管理情報。BEと同じものを除く。 */
const ignored = new Set([
  "type",
  "collection_id",
  "annotations",
  "representative_preview",
  "superseded_by_id",
  "detail_confirmed",
]);

export type EditChange = {
  /** basicは一覧ではない1つの値で、itemにその項目名を持つ。 */
  section: string;
  item: string;
  name: string;
  kind: "added" | "changed" | "removed";
  /** 変更した項目の中で、値が違う最上位の項目名。 */
  keys: string[];
  /** 見本が表す状態。HTMLとワイヤーフレームを1件にまとめるために使う。 */
  group?: string;
};
/** 並び順だけの変更を表すitem。 */
const order = "@order";
/** 保存のたびに変わる管理用の値。 */
const nestedIgnored = [
  "x-syncnesto-id",
  "x-syncnesto-property-order",
  "contract_version",
];

const blank = (value: unknown) =>
  value === null ||
  value === undefined ||
  value === false ||
  value === "" ||
  (typeof value === "object" && !Object.keys(value).length);

/** 未入力と既定の空は同じとみなす。0は値として扱う。 */
function equal(left: unknown, right: unknown): boolean {
  if (left === right || (blank(left) && blank(right))) return true;
  if (
    !left ||
    !right ||
    typeof left !== "object" ||
    typeof right !== "object" ||
    Array.isArray(left) !== Array.isArray(right)
  )
    return false;
  if (Array.isArray(left) && Array.isArray(right))
    return (
      left.length === right.length &&
      left.every((value, index) => equal(value, right[index]))
    );
  const a = left as Json;
  const b = right as Json;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every(
    (key) => nestedIgnored.includes(key) || equal(a[key], b[key]),
  );
}

const json = (values: Values) => values.content as unknown as Json;
const itemName = (item: Item) =>
  String(item.name || item.physical_name || "") || "名称未設定";
const list = (content: Json, section: string) =>
  (content[section] as Item[] | undefined) ?? [];
const differentKeys = (left: Json, right: Json) =>
  [...new Set([...Object.keys(right), ...Object.keys(left)])].filter(
    (key) => key !== "id" && !equal(left[key], right[key]),
  );

/** 両方に残った項目を、それぞれの並びで返す。 */
const keptOrder = (items: Item[], other: Item[]) =>
  items.flatMap(({ id }) =>
    id && other.some((entry) => entry.id === id) ? [id] : [],
  );
const parameterKey = (item: Json) =>
  `parameters/${item.in ?? ""}:${item.name || item.$ref || ""}`;
/** OpenAPI定義を、パラメータ・応答・そのほかの項目ごとに分ける。 */
function operationParts(values: Values) {
  const parts = new Map<string, unknown>();
  for (const [key, value] of Object.entries(
    (json(values).operation as Json | null) ?? {},
  ))
    if (key === "parameters" && Array.isArray(value))
      for (const item of value) parts.set(parameterKey(item), item);
    else if (key === "responses" && value && typeof value === "object")
      for (const [status, item] of Object.entries(value))
        parts.set(`responses/${status}`, item);
    else if (!nestedIgnored.includes(key)) parts.set(key, value);
  return parts;
}

/** 編集中の内容を比べる相手（今の実装または編集前）から変わった項目を返す。 */
export function editChanges(base: Values, current: Values): EditChange[] {
  const old = json(base);
  const next = json(current);
  const sections = listSections[current.content.type];
  const changes: EditChange[] = [];
  const basic = (item: string, left: unknown, right: unknown) => {
    if (!equal(left, right))
      changes.push({
        section: "basic",
        item,
        name: "",
        kind: "changed",
        keys: [item],
      });
  };
  basic("title", base.title, current.title);
  basic("summary", base.summary, current.summary);
  for (const key of new Set([...Object.keys(next), ...Object.keys(old)]))
    if (!ignored.has(key) && !sections.includes(key) && key !== "operation")
      basic(key, old[key], next[key]);
  const before = operationParts(base);
  const after = operationParts(current);
  for (const key of new Set([...after.keys(), ...before.keys()]))
    if (!equal(before.get(key), after.get(key)))
      changes.push({
        section: "operation",
        item: key,
        name: key.replace(/^[^/]*\/[^:/]*:/, "").replace(/^responses\//, ""),
        kind: !before.has(key)
          ? "added"
          : !after.has(key)
            ? "removed"
            : "changed",
        keys: [],
      });
  for (const section of sections) {
    const before = new Map(list(old, section).map((item) => [item.id, item]));
    const after = new Map(list(next, section).map((item) => [item.id, item]));
    for (const id of new Set([...after.keys(), ...before.keys()])) {
      const left = before.get(id);
      const right = after.get(id);
      if (!id || equal(left, right)) continue;
      changes.push({
        section,
        item: id,
        name: itemName((right ?? left)!),
        kind: !left ? "added" : !right ? "removed" : "changed",
        keys: left && right ? differentKeys(left, right) : [],
        ...(layoutSections.includes(section) && {
          group: `${(right ?? left)!.state_id || ""}|${(right ?? left)!.name ?? ""}`,
        }),
      });
    }
    const [was, now] = [list(old, section), list(next, section)];
    if (
      !layoutSections.includes(section) &&
      !equal(keptOrder(was, now), keptOrder(now, was))
    )
      changes.push({
        section,
        item: order,
        name: "",
        kind: "changed",
        keys: [order],
      });
  }
  return changes;
}

/** 同じ状態を表すHTML・ワイヤーフレーム・画像の変更を、保存後の件数と同じく1件にまとめる。 */
export function groupChanges(changes: EditChange[]): EditChange[][] {
  const groups = new Map<string, EditChange[]>();
  for (const change of changes) {
    const key = change.group ?? `${change.section}/${change.item}`;
    groups.set(key, [...(groups.get(key) ?? []), change]);
  }
  return [...groups.values()];
}

/** 左の一覧で印を付ける項目と、変更した場所。見本と一覧以外の値は区分でまとめる。 */
export function changedTargets(base: Values, current: Values) {
  const marks = new Map<string, "added" | "changed">();
  const paths = new Set<string>();
  for (const { section, item, kind } of editChanges(base, current)) {
    const top = item === "title" || item === "summary";
    paths.add(
      section === "basic"
        ? top
          ? item
          : `content/${item}`
        : `content/${section}/${item}`,
    );
    if (section === "fields" || section === "actions") {
      if (kind !== "removed" && item !== order) marks.set(item, kind);
    } else if (layoutSections.includes(section)) marks.set("layout", "changed");
    else if (section === "states" || section === "basic")
      marks.set(section, "changed");
  }
  return { marks, paths };
}

/** 1項目だけを比べる相手の内容に戻す。追加した項目は削除し、削除した項目は戻す。 */
export function revertChange(
  base: Values,
  current: Values,
  change: Pick<EditChange, "section" | "item">,
): Values {
  const { section, item } = change;
  if (section === "basic")
    return item === "title" || item === "summary"
      ? { ...current, [item]: base[item] }
      : ({
          ...current,
          content: {
            ...current.content,
            [item]: json(base)[item],
          },
        } as Values);
  if (section === "operation") {
    const before = operationParts(base).get(item);
    const operation = { ...(json(current).operation as Json | null) };
    const [group, name] = [
      item.split("/")[0],
      item.slice(item.indexOf("/") + 1),
    ];
    if (group === item) {
      if (before === undefined) delete operation[item];
      else operation[item] = before;
    } else if (group === "parameters") {
      const items = (operation.parameters as Json[] | undefined) ?? [];
      const rest = items.filter((entry) => parameterKey(entry) !== item);
      operation.parameters = items.some((entry) => parameterKey(entry) === item)
        ? items.flatMap((entry) =>
            parameterKey(entry) !== item ? [entry] : before ? [before] : [],
          )
        : [...rest, before];
    } else {
      const entries = { ...(operation.responses as Json | undefined) };
      if (before === undefined) delete entries[name];
      else entries[name] = before;
      operation.responses = entries;
    }
    return {
      ...current,
      content: { ...current.content, operation },
    } as Values;
  }
  const before = list(json(base), section);
  const after = list(json(current), section);
  if (item === order) {
    // 追加した項目の位置は変えず、残っている項目だけを元の順に並べ直す。
    const kept = keptOrder(before, after).map((id) =>
      after.find((entry) => entry.id === id)!,
    );
    return {
      ...current,
      content: {
        ...current.content,
        [section]: after
          .map((entry) =>
            kept.some(({ id }) => id === entry.id) ? undefined : entry,
          )
          .map((entry) => entry ?? kept.shift()),
      },
    } as Values;
  }
  const index = before.findIndex((entry) => entry.id === item);
  let items: Item[];
  if (index < 0) items = after.filter((entry) => entry.id !== item);
  else if (after.some((entry) => entry.id === item))
    items = after.map((entry) => (entry.id === item ? before[index] : entry));
  else {
    // 元の並びで直前にあった項目の後ろへ戻す。
    const previous = before
      .slice(0, index)
      .findLast((entry) => after.some((other) => other.id === entry.id));
    const at = previous
      ? after.findIndex((entry) => entry.id === previous.id) + 1
      : 0;
    items = [...after.slice(0, at), before[index], ...after.slice(at)];
  }
  return {
    ...current,
    content: { ...current.content, [section]: items },
  } as Values;
}

/** `content/fields/項目ID/name` の形の場所にある値。見つからなければundefined。 */
export function valueAt(values: Values, path: string): unknown {
  let value: unknown = values;
  for (const part of path.split("/")) {
    if (Array.isArray(value))
      value = value.find((entry: Item) => entry?.id === part);
    else if (value && typeof value === "object") value = (value as Json)[part];
    else return undefined;
  }
  return value;
}

/** 比べる相手に同じ項目があるときだけ、変わった値を返す。 */
export function changedValue(
  base: Values,
  current: Values,
  path: string,
): { before: unknown } | undefined {
  const parent = path.split("/").slice(0, -1).join("/");
  if (parent && valueAt(base, parent) === undefined) return undefined;
  const before = valueAt(base, path);
  return equal(before, valueAt(current, path)) ? undefined : { before };
}

/** 1つの欄だけを、比べる相手の値に戻す。 */
export function restoreValue(
  base: Values,
  current: Values,
  path: string,
): Values {
  const before = valueAt(base, path);
  const write = (value: unknown, parts: string[]): unknown => {
    if (!parts.length) return before;
    const [head, ...rest] = parts;
    if (Array.isArray(value))
      return value.map((entry: Item) =>
        entry?.id === head ? write(entry, rest) : entry,
      );
    const record = (value ?? {}) as Json;
    return { ...record, [head]: write(record[head], rest) };
  };
  return write(current, path.split("/")) as Values;
}

/** 記載の編集でも、実物が変わったとみられる変更を文章で返す。 */
export function wordingConcerns(base: Values, current: Values): string[] {
  const changes = editChanges(base, current);
  const concerns: string[] = [];
  const quote = (value: unknown) => `「${String(value ?? "") || "未入力"}」`;
  const nameKeys =
    current.content.type === "database"
      ? ["physical_name", "data_type", "nullable"]
      : ["name"];
  for (const change of changes) {
    const { section, item, kind } = change;
    if (section === "basic") {
      const keys =
        current.content.type === "screen"
          ? ["title"]
          : current.content.type === "api"
            ? ["method", "path"]
            : ["physical_name", "namespace"];
      const path = item === "title" ? item : `content/${item}`;
      if (keys.includes(item))
        concerns.push(
          `${fieldLabel(item)}が${quote(valueAt(base, path))}から${quote(valueAt(current, path))}に変わっています。`,
        );
      continue;
    }
    if (section === "operation") {
      // 説明の直しかどうかは区別できないため、定義全体で1回だけ確かめる。
      const concern = "リクエストかレスポンスの定義が変わっています。";
      if (!concerns.includes(concern)) concerns.push(concern);
      continue;
    }
    if (section === "mappings" || item === order) continue;
    if (layoutSections.includes(section)) {
      const concern = `見本「${change.name}」が変わっています。`;
      if (!concerns.includes(concern)) concerns.push(concern);
      continue;
    }
    const label = sectionLabels[section];
    if (kind !== "changed") {
      concerns.push(
        `${label}の「${change.name}」を${kind === "added" ? "追加" : "削除"}しています。`,
      );
      continue;
    }
    for (const key of change.keys.filter((name) => nameKeys.includes(name))) {
      const path = `content/${section}/${item}/${key}`;
      concerns.push(
        `${label}の${fieldLabel(key)}が${quote(formatValue(key, valueAt(base, path)))}から${quote(formatValue(key, valueAt(current, path)))}に変わっています。`,
      );
    }
    if (section === "actions") {
      const apis = (values: Values) =>
        (
          (valueAt(values, `content/actions/${item}/steps`) as
            { specification_id?: number | null }[] | undefined) ?? []
        )
          .flatMap((step) => step.specification_id ?? [])
          .sort();
      if (!equal(apis(base), apis(current)))
        concerns.push(`「${change.name}」で利用するAPIが変わっています。`);
    }
  }
  return concerns;
}

export const sectionLabels: Record<string, string> = {
  basic: "基本情報",
  layouts: "画面レイアウト",
  mockups: "HTML",
  artboards: "ワイヤーフレーム",
  layout_images: "参考画像",
  fields: "項目",
  actions: "操作・イベント",
  states: "状態・権限",
  transitions: "画面遷移",
  mappings: "項目の対応・変換",
  shared_layouts: "共通レイアウト",
  operation: "リクエスト・レスポンス",
  request_fields: "リクエスト項目",
  response_fields: "レスポンス項目",
  responses: "応答",
  processing_steps: "処理",
  columns: "カラム",
  constraints: "制約",
  indexes: "インデックス",
  relationships: "関係",
};

const fieldLabels: Record<string, string> = {
  "@order": "並び順",
  title: "名前",
  summary: "目的",
  notes: "補足",
  route: "URL・識別子",
  audience: "利用者・権限",
  reference_url: "参考URL",
  screen_kind: "画面種別",
  method: "HTTPメソッド",
  path: "APIパス",
  provisional: "仮のAPI",
  authentication: "認証方法",
  authorization: "操作権限",
  operation: "リクエスト・レスポンス",
  physical_name: "物理名",
  namespace: "スキーマ",
  name: "名前",
  logical_id: "論理ID",
  description: "説明",
  category: "分類",
  location: "項目の役割",
  ui_component: "UI種別",
  data_type: "型",
  required: "必須",
  choices: "選択肢",
  options_api_id: "選択肢の取得元API",
  default_value: "初期値",
  format: "入力形式",
  pattern: "正規表現",
  validation: "入力規則",
  constraints: "制約",
  visibility: "表示条件",
  enabled_when: "活性条件",
  error_message: "エラーメッセージ",
  example: "例",
  minimum: "最小値",
  maximum: "最大値",
  min_length: "最小文字数",
  max_length: "最大文字数",
  parent_id: "親項目",
  trigger: "実行のきっかけ",
  field_id: "対象項目",
  event_id: "対象の操作",
  destination: "遷移先・応答",
  steps: "処理",
  kind: "種類",
  condition: "条件",
  on_success: "成功時",
  on_failure: "失敗時",
  specification_id: "利用API",
  transition_id: "画面遷移",
  api_use: "APIの利用要求",
  items: "やり取りする項目",
  rules: "補足のルール",
  expected: "期待する結果",
  binding: "対応する画面項目",
  contract_path: "API項目",
  direction: "向き",
  field_ids: "画面項目",
  transform: "変換",
  display: "表示",
  access: "操作",
  message: "メッセージ",
  value: "値",
  audience_id: "対象者",
  target_id: "遷移先・参照先",
  mode: "開き方",
  parameters: "受け渡す値",
  source_path: "対応元",
  target_path: "対応先",
  meaning: "意味",
  hidden_component_ids: "使わない共通部品",
  version: "版",
  nullable: "空を許可",
  length: "長さ",
  precision: "桁数",
  scale: "小数の桁数",
  identity: "自動採番",
  generated_expression: "生成式",
  logical_type: "論理型",
  logical_constraint: "論理制約",
  column_ids: "カラム",
  target_column_ids: "参照先カラム",
  expression: "条件式",
  on_delete: "削除時",
  on_update: "更新時",
  unique: "重複を禁止",
  descending: "降順のカラム",
  predicate: "対象の条件",
  cardinality: "多重度",
  optional: "任意",
  constraint_id: "対応する制約",
  schema: "スキーマ",
  content: "内容",
  requestBody: "リクエスト本文",
  responses: "応答",
  parameters_in: "場所",
  in: "場所",
  tags: "タグ",
  operationId: "操作ID",
  deprecated: "非推奨",
  security: "認証",
  type: "型",
  properties: "項目",
  enum: "選択肢",
  html: "HTML",
  css: "CSS",
  width: "幅",
  height: "高さ",
  components: "部品",
  state_id: "表示する状態",
  image_id: "画像",
};

/** 保存形式の名前を、画面の言葉に直す。未知の名前はそのまま見せる。 */
export const fieldLabel = (key: string) =>
  Object.hasOwn(fieldLabels, key) ? fieldLabels[key] : key;

export const stepKinds = {
  validation: "入力検証",
  condition: "条件判定",
  api: "API呼び出し",
  set_value: "値の設定",
  message: "メッセージ",
  state: "状態変更",
  transition: "画面遷移",
  db_read: "DB参照",
  db_write: "DB更新",
  auth: "認証・認可",
  transaction: "トランザクション",
  other: "その他",
} as const;

const valueLabels: Record<string, Record<string, string>> = {
  category: {
    input: "入力",
    select: "選択",
    display: "表示",
    action: "操作",
    list: "一覧",
    decoration: "装飾",
  },
  location: { body: "入力", display: "表示", action: "操作" },
  screen_kind: {
    list: "一覧",
    detail: "詳細",
    create: "登録",
    edit: "編集",
    dashboard: "ダッシュボード",
    modal: "モーダル",
    drawer: "ドロワー",
    layout: "共通レイアウト",
    other: "その他",
  },
  kind: stepKinds,
  mode: {
    page: "ページ",
    modal: "モーダル",
    drawer: "ドロワー",
    new_tab: "別タブ",
    back: "戻る",
  },
  display: { visible: "表示", hidden: "非表示" },
  access: { enabled: "操作可", disabled: "操作不可", read_only: "読取専用" },
  cardinality: {
    one_to_one: "1 対 1",
    one_to_many: "1 対 多",
    many_to_one: "多 対 1",
    many_to_many: "多 対 多",
  },
};

const targetCodes: Record<string, string> = {
  transitions: "SCR",
  shared_layouts: "SCR",
  constraints: "DB",
  relationships: "DB",
};

/** IDを画面に出る名前へ直すための対応。両方の版から集める。 */
export function referenceNames(...documents: unknown[]): Map<string, string> {
  const names = new Map<string, string>();
  const visit = (value: unknown, section: string) => {
    if (Array.isArray(value)) value.forEach((entry) => visit(entry, section));
    else if (value && typeof value === "object") {
      const item = value as Item;
      if (typeof item.id === "string" && !names.has(item.id))
        names.set(item.id, itemName(item));
      if (Object.hasOwn(targetCodes, section) && item.target_id)
        names.set(
          `#${item.target_id}`,
          `${targetCodes[section]}-${String(item.target_id).padStart(4, "0")}`,
        );
      for (const [key, child] of Object.entries(item)) visit(child, key);
    }
  };
  for (const document of documents) visit(document, "");
  return names;
}

const hiddenKeys = new Set(["id", "x-syncnesto-id"]);

/** 値を、利用者が読む文章に直す。未入力は「なし」とする。 */
export function formatValue(
  key: string,
  value: unknown,
  names: ReadonlyMap<string, string> = new Map(),
): string {
  if (typeof value === "boolean") return value ? "はい" : "いいえ";
  if (blank(value)) return "なし";
  if (Array.isArray(value)) {
    const simple = value.every((entry) => typeof entry !== "object");
    return value
      .map((entry) => formatValue(key, entry, names))
      .join(simple ? "、" : "\n");
  }
  if (typeof value === "object") return describeItem(value as Json, names);
  const text = String(value);
  const labels = Object.hasOwn(valueLabels, key) ? valueLabels[key] : undefined;
  if (labels && Object.hasOwn(labels, text)) return labels[text];
  if (/^(specification|options_api)_id$/.test(key))
    return `API-${text.padStart(4, "0")}`;
  if (key === "target_id") return names.get(`#${text}`) ?? `設計ID ${text}`;
  return names.get(text) ?? text;
}

/** 追加・削除した項目の中身を、入力のある値だけの1つの文章にする。 */
export function describeItem(
  item: Json,
  names: ReadonlyMap<string, string> = new Map(),
  skipName = false,
): string {
  const parts = Object.entries(item)
    .filter(
      ([key, value]) =>
        !hiddenKeys.has(key) &&
        !(skipName && (key === "name" || key === "physical_name")) &&
        !blank(value),
    )
    .map(
      ([key, value]) =>
        `${fieldLabel(key)}：${formatValue(key, value, names).replaceAll("\n", "、")}`,
    );
  return parts.join("\n");
}

/** OpenAPIの要素は、名前だけでは種類が分からないため補う。 */
export function operationLabel(item: string, name?: string | null) {
  const [part, rest = ""] = item.split("/");
  if (part === "parameters") return `パラメータ「${name}」`;
  if (part === "responses") return `応答 ${rest}`;
  return fieldLabel(part);
}

/** 変更点の場所を「処理「在庫を検索」の条件」のように示す。 */
export function changePathLabel(
  path: string,
  names: ReadonlyMap<string, string>,
): string {
  let label = "";
  for (const part of path.split("/")) {
    const name = names.get(part);
    if (name) label += `「${name}」`;
    else label += `${label ? "の" : ""}${fieldLabel(part)}`;
  }
  return label;
}

export type SamplePair<T> = {
  before?: T;
  after?: T;
};
export type LayoutSample = {
  id?: string;
  name?: string;
  state_id?: string | null;
};
export type SampleGroup = {
  key: string;
  name: string;
  /** mockups・artboards・layout_imagesごとの、変更前後の組。 */
  pairs: Partial<Record<string, SamplePair<LayoutSample>>>;
  changed: boolean;
};

/** 同じ状態を表す見本を、変更前後とHTML・ワイヤーフレームで組にする。 */
export function sampleGroups(before: Values, after: Values): SampleGroup[] {
  const groups = new Map<string, SampleGroup>();
  for (const section of layoutSections) {
    const old = list(json(before), section) as LayoutSample[];
    const next = list(json(after), section) as LayoutSample[];
    const same = (left: LayoutSample, right: LayoutSample) =>
      left.name === right.name &&
      (left.state_id || null) === (right.state_id || null);
    const used = new Set<LayoutSample>();
    const pairs: SamplePair<LayoutSample>[] = next.map((item) => {
      const match =
        old.find((other) => other.id === item.id && !used.has(other)) ??
        old.find(
          (other) =>
            same(other, item) &&
            !used.has(other) &&
            !next.some((entry) => entry.id === other.id),
        );
      if (match) used.add(match);
      return { before: match, after: item };
    });
    for (const item of old)
      if (!used.has(item)) pairs.push({ before: item, after: undefined });
    for (const pair of pairs) {
      const item = (pair.after ?? pair.before)!;
      const base = `${item.state_id || ""}|${item.name ?? ""}`;
      let key = base;
      // 同じ状態に同じ種類が複数あるときは、上書きせず別の見本として並べる。
      for (let index = 2; groups.get(key)?.pairs[section]; index++)
        key = `${base}|${index}`;
      const group = groups.get(key) ?? {
        key,
        name: item.name || "見本",
        pairs: {},
        changed: false,
      };
      group.pairs[section] = pair;
      group.changed ||= !equal(
        { ...pair.before, id: undefined },
        { ...pair.after, id: undefined },
      );
      groups.set(key, group);
    }
  }
  return [...groups.values()];
}

export const sameSample = (pair: SamplePair<LayoutSample>) =>
  equal({ ...pair.before, id: undefined }, { ...pair.after, id: undefined });

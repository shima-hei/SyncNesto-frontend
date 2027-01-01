import { implementationLabel } from "./implementation-status";
import type {
  CollectionRead,
  ScreenListEdit,
  ScreenListMember,
  ScreenListRow,
} from "@/lib/api/generated/model";
import {
  parseDelimitedText,
  toSpreadsheetTsv,
  type TableDelimiter,
  type TableTextRow,
} from "@/lib/tables/tabular-text";
import { formatDateTime } from "@/lib/format/date";
import { screenColumns, type ScreenColumn } from "./screen-list-columns";
import { statusLabels } from "./specification";
import { screenKinds } from "./screen-kinds";

export const screenImportLimit = { rows: 100, bytes: 2 * 1024 * 1024 };
export const screenFieldLabels = {
  title: "画面名",
  screen_kind: "画面種別",
  route: "URL・識別子",
  groups: "機能グループ",
  assignee: "担当者",
  summary: "目的",
} as const;
export type ScreenImportField = keyof typeof screenFieldLabels;
export type ScreenMapping = ScreenImportField | "id" | "";
export type ScreenDelimiter = TableDelimiter;
export type ScreenTextRow = TableTextRow;
export const screenUpdateFields = new Set<ScreenColumn>([
  "title",
  "screen_kind",
  "route",
  "groups",
  "assignee",
]);

export function screenCellValue(
  row: ScreenListRow,
  column: ScreenColumn,
): string {
  switch (column) {
    case "id":
      return `SCR-${String(row.id).padStart(4, "0")}`;
    case "title":
      return row.title;
    case "route":
      return row.route;
    case "screen_kind":
      return screenKinds[row.screen_kind];
    case "groups":
      return row.groups.map((group) => group.name).join("、");
    case "assignee":
      return row.assignee?.name ?? "未割り当て";
    case "related_apis":
      return row.related_apis.length ? `${row.related_apis.length}件` : "—";
    case "related_requirements":
      return row.related_requirements_available === false
        ? "閲覧不可"
        : row.related_requirements.length
          ? `${row.related_requirements.length}件`
          : "—";
    case "status":
      return statusLabels[row.status];
    case "implementation_status":
      return implementationLabel(row.implementation_status);
    case "updated_at":
      return formatDateTime(row.updated_at);
    case "field_count":
      return String(row.field_count ?? 0);
    case "pending_count":
      return row.pending_count ? `${row.pending_count}件` : "—";
  }
}

export function copyScreenList(
  rows: ScreenListRow[],
  columns: ScreenColumn[],
  headers: boolean,
) {
  return toSpreadsheetTsv([
    ...(headers ? [columns.map((id) => screenColumns[id].label)] : []),
    ...rows.map((row) => columns.map((id) => screenCellValue(row, id))),
  ]);
}

export function parseScreenText(
  input: string,
  delimiter: ScreenDelimiter,
  trimTrailing = true,
): ScreenTextRow[] {
  return parseDelimitedText(input, delimiter, screenImportLimit, trimTrailing);
}

export function guessScreenDelimiter(
  text: string,
): ScreenDelimiter | undefined {
  // A separator inside quotes is part of the field.
  const record = text.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0];
  const candidates = record.replace(/"(?:[^"]|"")*"/g, "");
  if (candidates.includes(",") && candidates.includes("\t")) return;
  return candidates.includes(",") ? "," : "\t";
}

const aliases: Record<string, ScreenMapping> = {
  id: "id",
  screen_id: "id",
  画面id: "id",
  name: "title",
  title: "title",
  screen_kind: "screen_kind",
  route: "route",
  url: "route",
  groups: "groups",
  group: "groups",
  group_ids: "groups",
  assignee: "assignee",
  assignee_id: "assignee",
  summary: "summary",
  purpose: "summary",
  種別: "screen_kind",
  所属: "groups",
};
export function mapScreenHeaders(
  values: string[],
  create: boolean,
): ScreenMapping[] {
  const labels = new Map<string, ScreenImportField>(
    Object.entries(screenFieldLabels).map(([id, title]) => [
      title,
      id as ScreenImportField,
    ]),
  );
  const seen = new Set<ScreenMapping>();
  return values.map((header) => {
    const value = header.trim();
    const alias = value.toLowerCase();
    const id =
      labels.get(value) ??
      (Object.hasOwn(aliases, alias) ? aliases[alias] : "");
    if (seen.has(id) || (!create && id === "summary")) return "";
    seen.add(id);
    return id;
  });
}
export function screenPasteId(value: string) {
  const raw = value.trim().match(/^(?:SCR-)?(\d{1,10})$/i);
  const id = Number(raw?.[1]);
  return id > 0 && id <= 2_147_483_647 ? id : undefined;
}

export function screenGroupPaths(groups: CollectionRead[]) {
  const lookup = new Map(groups.map((group) => [group.id, group]));
  return new Map(
    groups.map((group) => {
      const names = [group.name];
      const seen = new Set([group.id]);
      let parent = group.parent_id;
      while (parent && !seen.has(parent)) {
        const entry = lookup.get(parent);
        if (!entry) break;
        names.unshift(entry.name);
        seen.add(parent);
        parent = entry.parent_id;
      }
      return [group.id, names.join(" / ")];
    }),
  );
}

type Lookup = {
  groups: CollectionRead[];
  members: ScreenListMember[];
  blanks: "keep" | "clear";
  membership: "add" | "replace" | "";
  defaultGroup?: string;
};
export type ScreenCellChange = {
  field: ScreenImportField;
  before: string;
  after: string;
};

export function mapScreenValues(
  row: ScreenTextRow,
  columns: ScreenMapping[],
  lookup: Lookup,
  target?: ScreenListRow,
) {
  const { groups, members, blanks, membership, defaultGroup } = lookup;
  const data: ScreenListEdit = target
    ? { id: target.id, version: target.version }
    : {};
  if (!target && defaultGroup) data.group_ids = [defaultGroup];
  const changes: ScreenCellChange[] = [];
  const errors: string[] = [];
  const input: Partial<Record<ScreenImportField, string>> = {};
  const paths = screenGroupPaths(groups);
  const kindValues = Object.entries(screenKinds) as [
    ScreenListRow["screen_kind"],
    string,
  ][];
  if (row.values.length > columns.length)
    errors.push("対応する列がない値があります。");
  columns.forEach((field, index) => {
    if (field === "" || field === "id") return;
    const raw = row.values[index] ?? "";
    const value = raw.trim().replace(/^'(?=[\s\uFEFF]*[=+@＝＋＠－-])/u, "");
    input[field] = value;
    if (target && !value && blanks === "keep") return;
    let display = value;
    let different = true;
    switch (field) {
      case "title":
        if (!value || value.length > 200) {
          errors.push("画面名は1〜200文字で入力してください。");
          return;
        }
        if (target?.title === value) return;
        data.title = value;
        break;
      case "route":
        if (value.length > 1000) {
          errors.push("URL・識別子は1000文字以内で入力してください。");
          return;
        }
        if (target?.route === value) return;
        data.route = value;
        break;
      case "screen_kind": {
        const kind = kindValues.find(
          ([key, label]) => key === value || label === value,
        )?.[0];
        if (!value && !target) return;
        if (!kind) {
          errors.push("画面種別を指定してください。");
          return;
        }
        if (target?.screen_kind === kind) return;
        data.screen_kind = kind;
        display = screenKinds[kind];
        break;
      }
      case "assignee": {
        const clear = !value || value === "未割り当て";
        const options = clear
          ? []
          : members.filter(
              (item) =>
                item.name === value ||
                String(item.id) === value ||
                `${item.name} (#${item.id})` === value,
            );
        if (!clear && options.length !== 1) {
          errors.push("担当者を候補の名前または一意のIDで指定してください。");
          return;
        }
        const owner = options[0];
        if (target && (target.assignee?.id ?? null) === (owner?.id ?? null))
          return;
        data.assignee_id = owner?.id ?? null;
        display = owner?.name ?? "未割り当て";
        break;
      }
      case "groups": {
        if (!value && !target) return;
        const exact = groups.filter(
          (group) =>
            paths.get(group.id) === value ||
            group.name === value ||
            group.id === value,
        );
        const names =
          exact.length || !value
            ? []
            : value.split("、").map((name) => name.trim());
        const matches = exact.length
          ? [exact]
          : names.map((name) =>
              groups.filter(
                (group) =>
                  group.name === name ||
                  paths.get(group.id) === name ||
                  group.id === name,
              ),
            );
        if (
          matches.some((items) => items.length !== 1) ||
          (value && !matches.length)
        ) {
          errors.push(
            "所属を候補の階層パスまたは一意の名前で指定してください。複数は「、」で区切ります。",
          );
          return;
        }
        if (target && !membership) {
          errors.push("既存の所属に追加するか置き換えるかを選択してください。");
          return;
        }
        if (target && !value && membership === "add") {
          errors.push("所属を空欄にするには置き換えを選択してください。");
          return;
        }
        const existing = target?.groups.map((group) => group.id) ?? [];
        const ids = [
          ...new Set([
            ...(membership === "add" ? existing : []),
            ...matches.map(([item]) => item.id),
          ]),
        ];
        if (ids.length > 40) {
          errors.push("所属は40グループまでです。");
          return;
        }
        if (
          target &&
          ids.length === existing.length &&
          ids.every((id) => existing.includes(id))
        )
          return;
        data.group_ids = ids;
        display = ids.map((id) => paths.get(id)).join("、");
        break;
      }
      case "summary":
        if (value.length > 10_000)
          errors.push("目的は10000文字以内で入力してください。");
        different = false;
        break;
    }
    if (target && field !== "summary" && different)
      changes.push({
        field,
        before: screenCellValue(target, field),
        after: display,
      });
  });
  if (!target) {
    if (!data.title && !errors.some((error) => error.startsWith("画面名")))
      errors.push("画面名を入力してください。");
    if (input.summary) {
      data.draft = {
        summary: input.summary,
        content: {
          type: "screen",
          route: data.route ?? "",
          screen_kind: data.screen_kind ?? "other",
        },
      };
      delete data.route;
      delete data.screen_kind;
    }
  }
  return { line: row.line, data, changes, errors, input };
}

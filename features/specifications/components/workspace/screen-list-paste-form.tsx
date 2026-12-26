"use client";

import { useMemo, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/error";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import type {
  CollectionRead,
  ScreenListBatch,
  ScreenListMember,
  ScreenListImport,
  ScreenListRow,
  ScreenListSaved,
} from "@/lib/api/generated/model";
import {
  guessScreenDelimiter,
  mapScreenHeaders,
  mapScreenValues,
  parseScreenText,
  screenFieldLabels,
  screenGroupPaths,
  screenImportLimit,
  screenPasteId,
  screenUpdateFields,
  type ScreenDelimiter,
  type ScreenMapping,
  type ScreenTextRow,
} from "../../lib/screen-list-clipboard";
import type { ScreenColumn } from "../../lib/screen-list-columns";
import {
  designKey,
  downloadDesign,
  importScreenList,
  readScreenRows,
  saveScreenListEdits,
  screenKinds,
} from "../../lib/workspace";
import {
  isUncertainScreenSave,
  screenSaveCheckMessage,
} from "../../lib/screen-list-bulk";
import { ScreenWorkPane } from "./screen-work-pane";
import { useDesignFormGuard } from "./use-design-form-guard";

export type ScreenPasteSource = {
  mode: "create" | "id" | "range";
  text?: string;
  rows?: ScreenListRow[];
  columns?: ScreenColumn[];
  size?: [number, number];
};

const selectClass = "h-8 min-w-0 rounded-md border bg-background px-2 text-sm";
const template =
  "\uFEFF画面名,画面種別,URL・識別子,機能グループ,担当者,目的\r\n";
type Preview = {
  rows: ScreenTextRow[];
  columns: ScreenMapping[];
  lines: string[];
};
type Props = {
  projectId: number;
  source: ScreenPasteSource;
  guardRef: RefObject<(() => boolean) | null>;
  groups: CollectionRead[];
  members: ScreenListMember[];
  group?: string;
  close: () => void;
  href: (id: number) => string;
  saved: (rows: ScreenListSaved[], create: boolean) => void;
  onBusy: (busy: boolean) => void;
};
export function ScreenPasteForm({
  projectId,
  source,
  guardRef,
  groups,
  members,
  group,
  close,
  href,
  saved,
  onBusy,
}: Props) {
  const create = source.mode === "create";
  const positional = source.mode === "range";
  const [text, setText] = useState(source.text ?? "");
  const [delimiter, setDelimiter] = useState<ScreenDelimiter | "">(
    positional
      ? "\t"
      : source.text
        ? (guessScreenDelimiter(source.text) ?? "")
        : "",
  );
  const [hasHeader, setHasHeader] = useState(!positional);
  const [preview, setPreview] = useState<Preview>();
  const [targets, setTargets] = useState(source.rows ?? []);
  const [includeIgnored, setIncludeIgnored] = useState(false);
  const [blanks, setBlanks] = useState<"keep" | "clear">("keep");
  const [membership, setMembership] = useState<"add" | "replace" | "">("");
  const [excluded, setExcluded] = useState(new Set<number>());
  const [override, setOverride] = useState<Record<number, string[]>>({});
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<Error>();
  const [checkId] = useState(() => crypto.randomUUID());
  const [results, setResults] = useState<ScreenListSaved[]>();
  const [retryConflict, setRetryConflict] = useState(false);
  const request = useRef<ScreenListBatch>(undefined);
  const busy = useRef(false);
  const [uncertain, setUncertain] = useState(false);
  const paths = useMemo(() => screenGroupPaths(groups), [groups]);
  const allow = useDesignFormGuard({
    dirty: !results && Boolean(preview || text.trim()),
    busy,
    pending: working,
    guardRef,
    message: "取り込み内容を破棄しますか？",
  });
  const closeForm = () => {
    if (allow()) close();
  };
  const [rangeData] = useState(() => {
    if (!positional) return undefined;
    try {
      const data = parseScreenText(source.text ?? "", "\t", false);
      const width = data[0]?.values.length ?? 0;
      if (
        !data.length ||
        !width ||
        data.some((row) => row.values.length !== width) ||
        (source.size &&
          (source.size[0] !== data.length || source.size[1] !== width))
      )
        throw new Error(
          "選択範囲と貼り付けるデータの行数・列数を揃えてください。",
        );
      if (
        data.length > (source.rows?.length ?? 0) ||
        width > (source.columns?.length ?? 0)
      )
        throw new Error(
          "ページまたは列の末尾を超えています。新しい画面は「一括登録」から追加してください。",
        );
      const columns = source.columns!.slice(0, width);
      if (columns.some((column) => !screenUpdateFields.has(column)))
        throw new Error(
          "読み取り専用の列が含まれています。対象の列を選び直してください。",
        );
      return {
        rows: data,
        columns: columns as ScreenMapping[],
        lines: columns,
      };
    } catch (error) {
      return error instanceof Error
        ? error
        : new Error("貼り付けを確認できませんでした。");
    }
  });
  const input =
    positional && rangeData && !(rangeData instanceof Error)
      ? rangeData
      : preview;
  const applyText = (value: string) => {
    setText(value);
    setDelimiter(guessScreenDelimiter(value) ?? "");
    setError(undefined);
  };
  const readFile = async (file: File) => {
    try {
      if (file.size > screenImportLimit.bytes)
        throw new Error("CSVファイルは2 MiBまでです。");
      const value = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      applyText(value);
      setDelimiter(guessScreenDelimiter(value) ?? "");
    } catch (error) {
      setError(
        error instanceof TypeError
          ? new Error(
              "UTF-8（BOM付きUTF-8を含む）で保存したCSVを選んでください。",
            )
          : error instanceof Error
            ? error
            : new Error("CSVを読み込めませんでした。"),
      );
    }
  };
  const next = () => {
    if (!delimiter) return;
    try {
      const parsed = parseScreenText(text, delimiter);
      const rows = hasHeader ? parsed.slice(1) : parsed;
      if (!rows.length) throw new Error("取り込む行を入力してください。");
      if (rows.length > screenImportLimit.rows)
        throw new Error("一度に取り込めるのは100行までです。");
      const width = Math.max(...parsed.map((row) => row.values.length));
      const lines = Array.from({ length: width }, (_, index) =>
        hasHeader ? (parsed[0]?.values[index] ?? "") : `列 ${index + 1}`,
      );
      const columns = hasHeader
        ? mapScreenHeaders(lines, create)
        : lines.map(() => "" as const);
      setPreview({ rows, columns, lines });
      setError(undefined);
      setIncludeIgnored(false);
    } catch (error) {
      setError(
        error instanceof Error ? error : new Error("処理に失敗しました。"),
      );
    }
  };
  const idColumn = input?.columns.indexOf("id") ?? -1;
  const ids =
    idColumn < 0
      ? []
      : input!.rows.map((row) => screenPasteId(row.values[idColumn] ?? ""));
  const idsKey = ids.join(",");
  const [resolvedKey, setResolvedKey] = useState("");
  const resolve = async (conflict = false) => {
    const idsToRead = positional
      ? targets.slice(0, input?.rows.length).map((row) => row.id)
      : ids;
    if (
      !idsToRead.length ||
      idsToRead.some((id) => !id) ||
      new Set(idsToRead).size !== idsToRead.length
    ) {
      setError(new Error("各行に一意の画面IDを指定してください。"));
      return;
    }
    busy.current = true;
    setWorking(true);
    onBusy(true);
    setError(undefined);
    try {
      const latest = await readScreenRows(projectId, {
        ids: idsToRead as number[],
      });
      const byId = new Map(latest.map((row) => [row.id, row]));
      if (idsToRead.some((id) => !byId.has(id!)))
        throw new Error(
          "見つからない画面IDがあります。対象の案件と閲覧権限を確認してください。",
        );
      setTargets(idsToRead.map((id) => byId.get(id!)!));
      setResolvedKey(idsKey);
      if (conflict) request.current = undefined;
      setRetryConflict(false);
    } catch (error) {
      setError(
        error instanceof Error ? error : new Error("処理に失敗しました。"),
      );
    } finally {
      busy.current = false;
      setWorking(false);
      onBusy(false);
    }
  };
  const lookup = { groups, members, blanks, membership, defaultGroup: group };
  const previewRows =
    input?.rows
      .map((row, index) => {
        const target = create ? undefined : targets[index];
        if (!create && (!target || (!positional && resolvedKey !== idsKey)))
          return null;
        return mapScreenValues(
          { ...row, values: override[row.line] ?? row.values },
          input.columns,
          lookup,
          target,
        );
      })
      .filter((item) => item !== null) ?? [];
  const ignored = input?.columns.some(
    (column) => !column || (create && column === "id"),
  );
  const mapped =
    input?.columns.filter((column) => column && (column !== "id" || !create)) ??
    [];
  const mappingValid =
    new Set(mapped).size === mapped.length &&
    (create ? mapped.includes("title") : positional || idColumn >= 0);
  const rowsToSave = previewRows.filter(
    (row) => !excluded.has(row.line) && (create || row.changes.length),
  );
  const invalid = previewRows.filter(
    (row) => !excluded.has(row.line) && row.errors.length,
  );
  const valid = rowsToSave.filter((row) => !row.errors.length);
  const updates = valid.reduce((count, row) => count + row.changes.length, 0);
  const importRows: ScreenListImport["rows"] = create
    ? valid.map((row) => ({
        title: row.data.title!,
        route: row.data.draft?.content.route ?? row.data.route ?? "",
        summary: row.data.draft?.summary ?? "",
        screen_kind:
          row.data.draft?.content.screen_kind ??
          row.data.screen_kind ??
          "other",
        assignee_id: row.data.assignee_id,
        group_ids: row.data.group_ids ?? undefined,
      }))
    : [];
  const importCheckRows = importRows.map(({ title, route }) => ({
    title,
    route,
  }));
  const duplicateCheck = useQuery({
    queryKey: [...designKey(projectId), "screen-import-check", importCheckRows],
    queryFn: ({ signal }) =>
      importScreenList(
        projectId,
        { request_id: checkId, rows: importCheckRows },
        { check_only: true },
        { signal },
      ),
    enabled: create && mappingValid && importCheckRows.length > 0 && !results,
    retry: false,
  });
  const checking =
    create &&
    importCheckRows.length > 0 &&
    (!duplicateCheck.data || duplicateCheck.isError);
  const knownNames = new Set(duplicateCheck.data?.matching_names);
  const knownRoutes = new Set(duplicateCheck.data?.matching_routes);
  const repeated = (value: string, field: "title" | "route") =>
    Boolean(value) &&
    ((field === "title" ? knownNames : knownRoutes).has(value.toLowerCase()) ||
      previewRows.filter(
        (row) =>
          !excluded.has(row.line) &&
          row.input[field]?.toLowerCase() === value.toLowerCase(),
      ).length > 1);
  const submit = async () => {
    if (
      busy.current ||
      !valid.length ||
      invalid.length ||
      !mappingValid ||
      (ignored && !includeIgnored) ||
      retryConflict ||
      checking
    )
      return;
    const edits = valid.map((row) => row.data);
    if (
      !request.current ||
      JSON.stringify(request.current.edits) !== JSON.stringify(edits)
    )
      request.current = { request_id: crypto.randomUUID(), edits };
    busy.current = true;
    setWorking(true);
    onBusy(true);
    setError(undefined);
    setUncertain(false);
    try {
      const result = create
        ? ((
            await importScreenList(
              projectId,
              { request_id: request.current.request_id, rows: importRows },
              {},
            )
          ).saved ?? [])
        : await saveScreenListEdits(projectId, request.current);
      setResults(result);
      saved(result, create);
      if (!create) close();
    } catch (error) {
      setError(
        error instanceof Error ? error : new Error("処理に失敗しました。"),
      );
      setUncertain(
        isUncertainScreenSave(error instanceof Error ? error : new Error()),
      );
      if (error instanceof ApiError && error.status === 409 && !create)
        setRetryConflict(true);
    } finally {
      busy.current = false;
      setWorking(false);
      onBusy(false);
    }
  };

  const content = (
    <>
      <div className="min-h-0 flex-1 overflow-auto px-4 py-3">
        {create && !results && (
          <p className="mb-3 text-xs text-muted-foreground">
            <span
              className={!input ? "font-semibold text-foreground" : undefined}
            >
              1 データ入力
            </span>
            {"　›　"}
            <span
              className={input ? "font-semibold text-foreground" : undefined}
            >
              2 列対応・確認
            </span>
          </p>
        )}
        {!input && !positional && (
          <div className="flex flex-col gap-3">
            {create && (
              <div className="grid justify-items-center gap-2 rounded-md border border-dashed bg-muted/30 p-5">
                <span className="text-sm font-medium">
                  Excelなどから表を貼り付け
                </span>
                <label className="text-xs">
                  CSVファイルを選択
                  <Input
                    className="mt-1 max-w-full"
                    type="file"
                    accept=".csv,text/csv"
                    aria-label="CSVファイルを選択"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void readFile(file);
                    }}
                  />
                </label>
              </div>
            )}
            <Textarea
              autoFocus
              rows={5}
              value={text}
              aria-label="貼り付ける表"
              placeholder={
                create
                  ? "画面名　画面種別　URL・識別子"
                  : "画面ID　画面名　URL・識別子"
              }
              onChange={(event) => applyText(event.target.value)}
            />
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label>
                区切り文字{" "}
                <select
                  className={selectClass}
                  value={delimiter}
                  onChange={(event) =>
                    setDelimiter(event.target.value as typeof delimiter)
                  }
                >
                  <option value="">区切り文字を選択</option>
                  <option value="\t">タブ（TSV）</option>
                  <option value=",">カンマ（CSV）</option>
                </select>
              </label>
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={hasHeader}
                  onChange={(event) => setHasHeader(event.target.checked)}
                />{" "}
                先頭行は見出し
              </label>
            </div>
            {create && (
              <div className="text-xs text-muted-foreground">
                新規下書きを一度に100行、2 MiBまで登録できます。
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => downloadDesign("画面一括登録.csv", template)}
                >
                  CSVテンプレート
                </Button>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() =>
                    downloadDesign(
                      "画面一括登録.tsv",
                      template.replaceAll(",", "\t"),
                    )
                  }
                >
                  TSVテンプレート
                </Button>
              </div>
            )}
          </div>
        )}
        {input && !results && (
          <fieldset
            disabled={working || uncertain}
            className="flex min-w-0 flex-col gap-3 text-sm"
          >
            {!positional && (
              <details
                open={!mappingValid || undefined}
                className="rounded-md border px-3 py-2"
              >
                <summary className="cursor-pointer font-medium">列対応</summary>
                <div className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-1.5">
                  {input.columns.map((value, index) => (
                    <label key={index} className="contents">
                      <span className="truncate">
                        {input.lines[index] || `列 ${index + 1}`}
                      </span>
                      <select
                        className={selectClass}
                        value={value}
                        aria-label={`入力列 ${index + 1} の割り当て`}
                        disabled={working}
                        onChange={(event) => {
                          const next = event.target.value as ScreenMapping;
                          setPreview(
                            (previous) =>
                              previous && {
                                ...previous,
                                columns: previous.columns.map((item, i) =>
                                  i === index ? next : item,
                                ),
                              },
                          );
                          setIncludeIgnored(false);
                        }}
                      >
                        <option value="">取り込まない</option>
                        {!create && <option value="id">画面ID</option>}
                        {create && value === "id" && (
                          <option value="id">
                            画面ID（採番のため取り込まない）
                          </option>
                        )}
                        {Object.entries(screenFieldLabels)
                          .filter(([field]) => create || field !== "summary")
                          .map(([key, label]) => (
                            <option value={key} key={key}>
                              {label}
                            </option>
                          ))}
                      </select>
                    </label>
                  ))}
                </div>
              </details>
            )}
            {ignored && (
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={includeIgnored}
                  onChange={(event) => setIncludeIgnored(event.target.checked)}
                />{" "}
                画面ID・未対応の列を除外することを確認した
              </label>
            )}
            {!create && input.columns.includes("groups") && (
              <label>
                既存の所属{" "}
                <select
                  value={membership}
                  className={selectClass}
                  onChange={(event) =>
                    setMembership(event.target.value as typeof membership)
                  }
                >
                  <option value="">操作を選択</option>
                  <option value="add">追加</option>
                  <option value="replace">置き換え</option>
                </select>
              </label>
            )}
            {!create && (
              <label>
                空欄の扱い{" "}
                <select
                  className={selectClass}
                  value={blanks}
                  onChange={(event) =>
                    setBlanks(event.target.value as typeof blanks)
                  }
                >
                  <option value="keep">変更しない</option>
                  <option value="clear">値をクリア</option>
                </select>
              </label>
            )}
            {create && group && (
              <p className="text-xs text-muted-foreground">
                所属の指定がない行は「{paths.get(group)}」へ追加します。
              </p>
            )}
            {!create && !positional && resolvedKey !== idsKey && (
              <Button
                className="self-start"
                variant="outline"
                onClick={() => void resolve()}
                disabled={working || !mappingValid}
              >
                画面IDを確認
              </Button>
            )}
            {positional && (
              <p className="text-xs text-muted-foreground">
                {input.rows.length}行 × {input.columns.length}
                列を対象にします。確定後に更新します。
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">
                {create ? "取り込みプレビュー" : "変更内容"}
              </h3>
              <p role="status" className="text-xs">
                {create
                  ? `登録可能 ${valid.length}件 / 要修正 ${invalid.length}件`
                  : `${valid.length}画面 / ${updates}セルの更新`}
              </p>
            </div>
            {create &&
              mappingValid &&
              checking &&
              (duplicateCheck.isError ? (
                <div className="flex items-center gap-2 text-xs" role="alert">
                  既存画面との照合に失敗しました。
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={duplicateCheck.isFetching}
                    onClick={() => void duplicateCheck.refetch()}
                  >
                    照合を再試行
                  </Button>
                </div>
              ) : (
                <p role="status" className="text-xs text-muted-foreground">
                  既存画面との重複を確認中…
                </p>
              ))}
            <ol className="divide-y rounded-md border">
              {previewRows.map((row) => (
                <li
                  key={row.line}
                  className="flex min-w-0 flex-col gap-1.5 px-3 py-2 text-xs wrap-anywhere"
                  data-import-line={row.line}
                >
                  <div className="flex flex-wrap items-baseline gap-2">
                    <strong>
                      {create
                        ? `${row.line}行目 · ${row.data.title ?? "画面名なし"}`
                        : `SCR-${String(row.data.id).padStart(4, "0")}`}
                    </strong>
                    {create && !excluded.has(row.line) && (
                      <span className="text-muted-foreground">
                        {
                          screenKinds[
                            row.data.draft?.content.screen_kind ??
                              row.data.screen_kind ??
                              "other"
                          ]
                        }{" "}
                        · {row.input.route || "URL未設定"} ·{" "}
                        {(row.data.group_ids ?? [])
                          .map((id) => paths.get(id))
                          .join("、") || "未分類"}{" "}
                        ·{" "}
                        {members.find(
                          (member) => member.id === row.data.assignee_id,
                        )?.name ?? "未割り当て"}
                      </span>
                    )}
                    {excluded.has(row.line) && (
                      <span>
                        除外 · {row.errors.join("／") || "利用者が除外"}
                      </span>
                    )}
                  </div>
                  {!excluded.has(row.line) &&
                    row.changes.map((change) => (
                      <p key={change.field}>
                        {screenFieldLabels[change.field]}{" "}
                        <span className="text-muted-foreground">
                          {change.before || "空欄"}
                        </span>{" "}
                        → {change.after || "空欄"}
                      </p>
                    ))}
                  {!excluded.has(row.line) &&
                    row.errors.map((message) => (
                      <p key={message} className="text-destructive">
                        {message}
                      </p>
                    ))}
                  {create &&
                    !excluded.has(row.line) &&
                    (repeated(row.input.title ?? "", "title") ||
                      repeated(row.input.route ?? "", "route")) && (
                      <p className="text-(--status-warning-fg)">
                        入力内または案件内に同じ名前かURLがあります。新規下書きとして登録されます。
                      </p>
                    )}
                  {create && (
                    <div className="flex flex-wrap items-start gap-2">
                      {row.errors.length > 0 && !excluded.has(row.line) && (
                        <details className="min-w-0 flex-1">
                          <summary className="cursor-pointer">
                            この行を修正
                          </summary>
                          <div className="mt-2 grid gap-2">
                            {input.columns.map(
                              (field, index) =>
                                field &&
                                field !== "id" && (
                                  <label className="grid gap-1" key={index}>
                                    {screenFieldLabels[field]}
                                    <Input
                                      value={
                                        (override[row.line] ??
                                          input.rows.find(
                                            (item) => item.line === row.line,
                                          )?.values)?.[index] ?? ""
                                      }
                                      onChange={(event) => {
                                        const value = event.target.value;
                                        setOverride((previous) => {
                                          const cells = [
                                            ...(previous[row.line] ??
                                              input.rows.find(
                                                (item) =>
                                                  item.line === row.line,
                                              )!.values),
                                          ];
                                          cells[index] = value;
                                          return {
                                            ...previous,
                                            [row.line]: cells,
                                          };
                                        });
                                      }}
                                    />
                                  </label>
                                ),
                            )}
                          </div>
                        </details>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6"
                        disabled={working}
                        onClick={() =>
                          setExcluded((previous) => {
                            const next = new Set(previous);
                            if (next.has(row.line)) next.delete(row.line);
                            else next.add(row.line);
                            return next;
                          })
                        }
                      >
                        {excluded.has(row.line)
                          ? "除外を取り消す"
                          : "この行を除外"}
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </fieldset>
        )}
        {results && (
          <div className="text-sm" role="status">
            <p>{results.length}画面を下書きに登録しました。</p>
            <ul className="mt-2 divide-y">
              {results.map((row) => (
                <li key={row.id} className="py-1">
                  <Link href={href(row.id)} className="text-primary underline">
                    {row.title} · SCR-{String(row.id).padStart(4, "0")}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-2">
          <FormApiError
            error={rangeData instanceof Error ? rangeData : error}
            fallbackMessage={
              rangeData instanceof Error ? rangeData.message : error?.message
            }
          />
        </div>
        {uncertain && (
          <p role="status" className="text-xs text-muted-foreground">
            {screenSaveCheckMessage}
          </p>
        )}
        {retryConflict && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void resolve(true)}
            disabled={working}
          >
            最新版を読み込んで比較
          </Button>
        )}
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t px-4 py-3">
        {!positional && preview && !results && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={working || uncertain}
            onClick={() => {
              setPreview(undefined);
              setOverride({});
              setExcluded(new Set());
              setResolvedKey("");
            }}
          >
            戻る
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={working}
          onClick={closeForm}
        >
          {results ? "閉じる" : "キャンセル"}
        </Button>
        {!results &&
          (!input && !positional ? (
            <Button
              type="button"
              size="sm"
              disabled={!text.trim() || !delimiter}
              onClick={next}
            >
              次へ・列対応を確認
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={
                working ||
                !valid.length ||
                !!invalid.length ||
                !mappingValid ||
                (ignored && !includeIgnored) ||
                retryConflict ||
                checking
              }
              onClick={() => void submit()}
            >
              {create ? `${valid.length}画面を登録` : `${updates}セルを更新`}
            </Button>
          ))}
      </footer>
    </>
  );
  const title = create
    ? "画面の一括登録"
    : positional
      ? "貼り付け内容を確認"
      : "ID指定で一括更新";
  return positional ? (
    <ScreenWorkPane
      projectId={projectId}
      preference="design:screen:paste"
      title={title}
      busy={working}
      close={closeForm}
    >
      {content}
    </ScreenWorkPane>
  ) : (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) closeForm();
      }}
    >
      <DialogContent
        showCloseButton={!working}
        className="flex max-h-[min(90dvh,48rem)] w-[calc(100%-2rem)] flex-col gap-0 p-0 sm:max-w-[960px]"
      >
        <header className="shrink-0 border-b px-4 py-3">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">
            {create
              ? "新規画面のデータを入力し、列対応と内容を確認します。"
              : "画面IDと変更内容を確認し、既存の画面に反映します。"}
          </DialogDescription>
        </header>
        {content}
      </DialogContent>
    </Dialog>
  );
}

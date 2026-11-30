"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PlusIcon, SearchIcon } from "lucide-react";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
  ApiCandidate,
  ApiRequirementItem,
  ApiSpecification,
  ApiUse,
  ApiUseRead,
  RelatedDraftCreate,
  ScreenSpecification,
} from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";
import {
  reviewElementId,
  specificationHref,
  specificationKeys,
} from "../../lib/specification";
import { readSpecification, updateSpecification } from "../../lib/api";
import {
  asObject,
  asString,
  orderedProperties,
} from "../../lib/openapi-schema";
import {
  designKey,
  readDesignApiUses,
  readDesignCollections,
  readScreenListMembers,
  searchDesignApis,
} from "../../lib/workspace";

export type RegisterRelatedApi = (
  input: Omit<RelatedDraftCreate, "source_id" | "source" | "kind">,
) => Promise<unknown>;
type ApiLocation = { event_id: string; step_id: string } | { field_id: string };
const selectClass = "h-8 rounded-md border bg-background px-2 text-sm";
const maturityLabels: Record<ApiCandidate["maturity"], string> = {
  provisional: "仮登録",
  requested: "利用要求あり・契約未定",
  contract: "契約定義あり",
  detailed: "詳細設計済み",
};

type ContractChoice = { path: string; title: string };
const pointer = (key: string) =>
  key.replaceAll("~", "~0").replaceAll("/", "~1");

function contractChoices(
  operation: NonNullable<ApiSpecification["operation"]>,
  direction: ApiRequirementItem["direction"],
): ContractChoice[] {
  const choices: ContractChoice[] = [];
  function properties(
    candidate: unknown,
    path: string,
    title: string,
    depth = 0,
  ) {
    if (depth > 10 || path.length > 300 || choices.length >= 200) return;
    const schema = asObject(candidate);
    if (Object.keys(schema).length === 0) return;
    choices.push({ path, title });
    for (const name of orderedProperties(schema)) {
      const child = asObject(schema.properties)[name];
      properties(
        child,
        `${path}/properties/${pointer(asString(asObject(child)["x-syncnesto-id"]) || name)}`,
        `${title} / ${name}`,
        depth + 1,
      );
    }
    if (schema.items)
      properties(
        schema.items,
        `${path}/items`,
        `${title} / 一覧の要素`,
        depth + 1,
      );
  }
  if (direction === "input" && Array.isArray(operation.parameters)) {
    const parameters = operation.parameters.map(asObject);
    for (const parameter of parameters) {
      const location = asString(parameter.in);
      const name = asString(parameter.name);
      const unique =
        location &&
        name &&
        parameters.filter((item) => item.in === location && item.name === name)
          .length === 1;
      const id =
        asString(parameter.id ?? parameter["x-syncnesto-id"]) ||
        (unique ? `@${location}:${name}` : "");
      if (id)
        properties(
          parameter.schema,
          `content/operation/parameters/${pointer(id)}/schema`,
          `${location} / ${name}`,
        );
    }
  }
  const containers =
    direction === "input"
      ? ([["requestBody", operation.requestBody]] as const)
      : Object.entries(asObject(operation.responses)).map(
          ([key, value]) => [`responses/${pointer(key)}`, value] as const,
        );
  for (const [base, container] of containers) {
    for (const [media, value] of Object.entries(
      asObject(asObject(container).content),
    )) {
      properties(
        asObject(value).schema,
        `content/operation/${base}/content/${pointer(media)}/schema`,
        `${base} / ${media}`,
      );
    }
  }
  return choices;
}

export function ScreenApiPicker({
  projectId,
  groupId,
  location,
  currentId,
  requirementCount = 0,
  onSelect,
  onRegister,
  onClose,
}: {
  projectId: number;
  groupId?: string;
  location: ApiLocation;
  currentId?: number | null;
  requirementCount?: number;
  onSelect: (id: number) => boolean | void;
  onRegister?: RegisterRelatedApi;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<"all" | "provisional" | "contract">(
    "all",
  );
  const [selected, setSelected] = useState(currentId);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [method, setMethod] = useState<ApiSpecification["method"]>(null);
  const [path, setPath] = useState("");
  const [group, setGroup] = useState(groupId ?? "");
  const [setId, setSetId] = useState("");
  const [assignee, setAssignee] = useState("");
  const request = useRef<{ payload: string; id: string }>(null);
  const term = useDeferredValue(creating ? title : q);
  const result = useQuery({
    queryKey: [
      ...designKey(projectId),
      "api-candidates",
      term,
      filter,
      groupId,
      page,
    ],
    queryFn: () =>
      searchDesignApis(projectId, {
        q: term,
        maturity: filter,
        group_id: groupId,
        page,
        page_size: 12,
      }),
  });
  const collections = useQuery({
    queryKey: [...designKey(projectId), "collections"],
    queryFn: () => readDesignCollections(projectId),
  });
  const members = useQuery({
    queryKey: [...designKey(projectId), "screen-list-members"],
    queryFn: () => readScreenListMembers(projectId),
    enabled: creating,
  });
  const groupName = (id: string) =>
    collections.data?.find((collection) => collection.id === id)?.name;
  const save = useMutation({
    mutationFn: async () => {
      const command = {
        ...location,
        title: title.trim(),
        summary,
        assignee_id: assignee ? Number(assignee) : undefined,
        group_ids: group ? [group] : [],
        api: { method, path, collection_id: setId || null },
      };
      const payload = JSON.stringify(command);
      if (request.current?.payload !== payload)
        request.current = { payload, id: crypto.randomUUID() };
      await onRegister?.({ ...command, request_id: request.current.id });
    },
    onSuccess: onClose,
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"
        showCloseButton={!save.isPending}
      >
        <DialogHeader>
          <DialogTitle>
            {creating ? "APIを仮登録" : "利用するAPIを選択"}
          </DialogTitle>
          <DialogDescription>
            {creating
              ? "名称だけで登録できます。同じAPIを他の画面からも使えます。"
              : "すべての機能グループとAPI仕様セットを検索します。"}
          </DialogDescription>
          {creating && currentId && requirementCount > 0 && (
            <p className="text-sm text-muted-foreground">
              {`利用要求${requirementCount}件を新しいAPIに移し、従来の正式契約との対応を解除します。`}
            </p>
          )}
        </DialogHeader>
        {creating ? (
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (title.trim()) save.mutate();
            }}
          >
            <label className="grid gap-1">
              API名称
              <Input
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="grid gap-1">
              目的
              <Textarea
                maxLength={10000}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="grid gap-1">
                HTTPメソッド
                <select
                  className={selectClass}
                  value={method ?? ""}
                  onChange={(e) =>
                    setMethod(
                      (e.target.value || null) as ApiSpecification["method"],
                    )
                  }
                >
                  <option value="">未定</option>
                  {[
                    "GET",
                    "POST",
                    "PUT",
                    "PATCH",
                    "DELETE",
                    "HEAD",
                    "OPTIONS",
                    "TRACE",
                  ].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1">
                パス
                <Input
                  maxLength={1000}
                  value={path}
                  onChange={(e) => setPath(e.target.value)}
                  placeholder="未定"
                />
              </label>
              <label className="grid gap-1">
                機能グループ
                <select
                  className={selectClass}
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                >
                  <option value="">未分類</option>
                  {collections.data
                    ?.filter((row) => row.kind === "group")
                    .map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                </select>
              </label>
              <label className="grid gap-1">
                API仕様セット
                <select
                  className={selectClass}
                  value={setId}
                  onChange={(e) => setSetId(e.target.value)}
                >
                  <option value="">既定</option>
                  {collections.data
                    ?.filter((row) => row.kind === "api_set")
                    .map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                </select>
              </label>
              <label className="grid gap-1">
                担当者
                <select
                  className={selectClass}
                  value={assignee}
                  onChange={(event) => setAssignee(event.target.value)}
                >
                  <option value="">未割当</option>
                  {members.data?.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {title.trim() && !!result.data?.items.length && (
              <div className="rounded-md border p-2 text-sm">
                <p className="pb-1 font-medium">名前や目的の似たAPI</p>
                {result.data.items.slice(0, 3).map((api) => (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    key={api.id}
                    onClick={() => {
                      if (onSelect(api.id) !== false) onClose();
                    }}
                  >
                    {api.title}を使う
                  </Button>
                ))}
              </div>
            )}
            <FormApiError error={save.error ?? members.error} />
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={save.isPending}
                onClick={() => setCreating(false)}
              >
                検索へ戻る
              </Button>
              <Button type="submit" disabled={save.isPending || !title.trim()}>
                {save.isPending
                  ? "保存中…"
                  : currentId
                    ? "作成して付け替え"
                    : "作成して関連付け"}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <>
            <div className="relative">
              <SearchIcon className="absolute top-2.5 left-2 size-4 text-muted-foreground" />
              <Input
                className="pl-8"
                aria-label="APIを検索"
                placeholder="名称、ID、目的、パス、タグで検索"
                value={q}
                maxLength={200}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ["all", "すべて"],
                  ["provisional", "仮API"],
                  ["contract", "契約定義あり"],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  size="sm"
                  variant={filter === value ? "secondary" : "ghost"}
                  aria-pressed={filter === value}
                  onClick={() => {
                    setFilter(value);
                    setPage(1);
                  }}
                >
                  {label}
                </Button>
              ))}
              <span
                className="ml-auto text-xs text-muted-foreground"
                role="status"
              >
                {result.isPending ? "検索中…" : `${result.data?.total ?? 0}件`}
              </span>
            </div>
            <FormApiError error={result.error} />
            <fieldset
              className="max-h-[45dvh] space-y-2 overflow-auto pr-1"
              aria-label="API検索結果"
            >
              {result.data?.items.map((api) => (
                <label
                  key={api.id}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-md border p-3 hover:bg-muted",
                    selected === api.id && "border-primary bg-accent",
                  )}
                >
                  <input
                    type="radio"
                    name="api"
                    checked={selected === api.id}
                    onChange={() => setSelected(api.id)}
                    className="mt-1"
                  />
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                      <strong>{api.title}</strong>
                      <span className="text-xs text-muted-foreground">
                        {maturityLabels[api.maturity]}
                      </span>
                    </span>
                    <span className="block break-all text-xs text-muted-foreground">
                      API-{api.id} ・ {api.method ?? "メソッド未定"}{" "}
                      {api.path || "パス未定"} ・ 利用画面 {api.screen_count}件
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {api.group_ids
                        .map(groupName)
                        .filter(Boolean)
                        .join("、") || "未分類"}
                      {api.summary && ` ・ ${api.summary}`}
                    </span>
                  </span>
                </label>
              ))}
              {result.data?.total === 0 && (
                <p className="py-4 text-sm text-muted-foreground">
                  一致するAPIがありません。
                </p>
              )}
            </fieldset>
            {(result.data?.total ?? 0) > 12 && (
              <div className="flex items-center gap-2 text-xs">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  前へ
                </Button>
                {page}ページ
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page * 12 >= (result.data?.total ?? 0)}
                  onClick={() => setPage(page + 1)}
                >
                  次へ
                </Button>
              </div>
            )}
            <DialogFooter>
              {onRegister && (
                <Button
                  variant="ghost"
                  className="sm:mr-auto"
                  onClick={() => {
                    setTitle(q);
                    setPage(1);
                    setFilter("all");
                    setCreating(true);
                  }}
                >
                  <PlusIcon />
                  新しいAPIを仮登録
                </Button>
              )}
              <Button variant="ghost" onClick={onClose}>
                取消
              </Button>
              <Button
                disabled={!selected}
                onClick={() => {
                  if (selected) {
                    if (onSelect(selected) !== false) onClose();
                  }
                }}
              >
                選択して関連付け
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ScreenApiRequirementEditor({
  projectId,
  apiId,
  usage,
  fields,
  readOnly,
  onChange,
  path,
  focusPath,
  onReview,
  mappingOnly = false,
}: {
  projectId: number;
  apiId: number;
  usage: ApiUse;
  fields: NonNullable<ScreenSpecification["fields"]>;
  readOnly: boolean;
  onChange: (value: ApiUse) => void;
  path?: string;
  focusPath?: string | null;
  onReview?: (path: string) => void;
  mappingOnly?: boolean;
}) {
  const api = useQuery({
    queryKey: specificationKeys.detail(projectId, apiId),
    queryFn: () => readSpecification(projectId, apiId),
  });
  const current =
    api.data?.content.type === "api" ? api.data.content : undefined;
  const contract = current?.operation
    ? {
        input: contractChoices(current.operation, "input"),
        output: contractChoices(current.operation, "output"),
      }
    : undefined;
  const items = usage.items ?? [];
  useEffect(() => {
    if (!path || !focusPath?.startsWith(`${path}/`)) return;
    const frame = requestAnimationFrame(() => {
      const element = document.getElementById(reviewElementId(focusPath));
      element?.scrollIntoView({ block: "center" });
      element?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusPath, path]);
  const update = (
    id: string | undefined,
    change: Partial<ApiRequirementItem>,
  ) =>
    onChange({
      ...usage,
      items: items.map((item) =>
        item.id === id ? { ...item, ...change } : item,
      ),
    });
  if (mappingOnly)
    return (
      <div className="min-w-0 space-y-3">
        <FormApiError error={api.error} />
        {api.isPending && (
          <p role="status" className="text-sm text-muted-foreground">
            API契約を読み込み中…
          </p>
        )}
        {!contract && !api.isPending && (
          <p className="text-sm text-muted-foreground">
            正式契約が未確定です。利用要求はイベントから編集できます。
          </p>
        )}
        {(["input", "output"] as const).map((direction) => {
          const rows = items.filter((item) => item.direction === direction);
          const input = direction === "input";
          return (
            <section
              key={direction}
              className="space-y-1"
              aria-label={
                input ? "リクエストマッピング" : "レスポンスマッピング"
              }
            >
              <h3 className="text-sm font-semibold">
                {input
                  ? "リクエスト · 画面からAPIへ"
                  : "レスポンス · APIから画面へ"}
              </h3>
              {!rows.length ? (
                <p className="text-xs text-muted-foreground">利用要求なし</p>
              ) : (
                <div className="overflow-x-auto rounded border">
                  <table className="w-full min-w-100 text-left text-xs">
                    <thead className="bg-muted/70">
                      <tr>
                        <th className="p-2" scope="col">
                          {input ? "画面の要求項目" : "正式API項目"}
                        </th>
                        <th className="p-2" scope="col">
                          {input ? "正式API項目" : "画面の要求項目"}
                        </th>
                        <th className="p-2" scope="col">
                          変換・固定値
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {rows.map((item) => {
                        const contractSelect = (
                          <>
                            <select
                              className={selectClass}
                              aria-label={`${item.name || "名称未定"}の正式契約`}
                              value={item.contract_path ?? ""}
                              disabled={readOnly || !contract}
                              onChange={(event) =>
                                update(item.id, {
                                  contract_path: event.target.value,
                                  contract_version: event.target.value
                                    ? api.data?.version
                                    : null,
                                })
                              }
                            >
                              <option value="">対応未確定</option>
                              {item.contract_path &&
                                !contract?.[direction].some(
                                  ({ path }) => path === item.contract_path,
                                ) && (
                                  <option value={item.contract_path}>
                                    旧契約の対応先
                                  </option>
                                )}
                              {contract?.[direction].map(({ path, title }) => (
                                <option value={path} key={path}>
                                  {title}
                                </option>
                              ))}
                            </select>
                            {api.data &&
                              item.contract_version &&
                              item.contract_version !== api.data?.version && (
                                <p className="mt-1 text-muted-foreground">
                                  旧版の対応先を確認してください。
                                </p>
                              )}
                          </>
                        );
                        const name = (
                          <>
                            <p className="font-medium break-words">
                              {item.name || "名称未定"}
                            </p>
                            {!!item.field_ids?.length && (
                              <p className="break-words text-muted-foreground">
                                {fields
                                  .filter(
                                    (field) =>
                                      field.id &&
                                      item.field_ids?.includes(field.id),
                                  )
                                  .map((field) => field.name)
                                  .join("、")}
                              </p>
                            )}
                            {item.binding && (
                              <p className="break-words text-muted-foreground">
                                {item.binding}
                              </p>
                            )}
                          </>
                        );
                        return (
                          <tr key={item.id}>
                            <td className="p-2 align-top">
                              {input ? name : contractSelect}
                            </td>
                            <td className="p-2 align-top">
                              {input ? contractSelect : name}
                            </td>
                            <td className="p-2 align-top">
                              <Input
                                aria-label={`${item.name || "要求項目"}の変換・固定値`}
                                className="h-8 min-w-24"
                                readOnly={readOnly}
                                maxLength={2000}
                                value={item.transform ?? ""}
                                onChange={(event) =>
                                  update(item.id, {
                                    transform: event.target.value,
                                  })
                                }
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
      </div>
    );
  return (
    <section
      className="space-y-3 rounded-md border p-3"
      aria-label="API利用要求"
    >
      <div className="flex justify-between gap-2">
        <h3 className="font-medium">API利用要求</h3>
        <Link
          href={specificationHref(projectId, apiId)}
          className="text-xs text-primary underline"
        >
          {api.data?.title ?? `API-${apiId}`}
        </Link>
      </div>
      <label className="grid gap-1 text-xs">
        利用目的
        <Input
          value={usage.name ?? ""}
          readOnly={readOnly}
          maxLength={200}
          onChange={(e) => onChange({ ...usage, name: e.target.value })}
        />
      </label>
      <div className="grid gap-2 lg:grid-cols-2">
        {(
          [
            ["input", "渡したい情報", "画面からAPIへ"],
            ["output", "受け取りたい情報", "APIから画面へ"],
          ] as const
        ).map(([direction, label, hint]) => (
          <div key={direction} className="space-y-2 rounded-md border p-2">
            <h4 className="text-xs font-semibold">{label}</h4>
            {items
              .filter((item) => item.direction === direction)
              .map((item) => {
                const target =
                  path && item.id ? `${path}/${item.id}` : undefined;
                return (
                  <div
                    key={item.id}
                    id={target ? reviewElementId(target) : undefined}
                    tabIndex={target ? -1 : undefined}
                    className="space-y-2 rounded-md bg-muted/30 p-2"
                  >
                    <label className="grid gap-1 text-xs">
                      名称
                      <Input
                        value={item.name ?? ""}
                        readOnly={readOnly}
                        maxLength={200}
                        onChange={(e) =>
                          update(item.id, { name: e.target.value })
                        }
                      />
                    </label>
                    <label className="grid gap-1 text-xs">
                      {direction === "input"
                        ? "取得元・固定値・変換"
                        : "利用先・変換"}
                      <Input
                        value={item.binding ?? ""}
                        readOnly={readOnly}
                        maxLength={1500}
                        onChange={(e) =>
                          update(item.id, { binding: e.target.value })
                        }
                        placeholder="未定"
                      />
                    </label>
                    {!!fields.length && (
                      <details className="text-xs">
                        <summary>
                          関連する画面項目
                          {item.field_ids?.length
                            ? `（${item.field_ids.length}件）`
                            : ""}
                        </summary>
                        <div className="max-h-28 overflow-auto">
                          {fields.map(
                            (field) =>
                              field.id && (
                                <label
                                  className="flex items-center gap-1"
                                  key={field.id}
                                >
                                  <input
                                    type="checkbox"
                                    disabled={readOnly}
                                    checked={
                                      item.field_ids?.includes(field.id) ??
                                      false
                                    }
                                    onChange={(e) =>
                                      update(item.id, {
                                        field_ids: e.target.checked
                                          ? [
                                              ...(item.field_ids ?? []),
                                              field.id!,
                                            ]
                                          : item.field_ids?.filter(
                                              (id) => id !== field.id,
                                            ),
                                      })
                                    }
                                  />
                                  {field.name}
                                </label>
                              ),
                          )}
                        </div>
                      </details>
                    )}
                    <label className="grid gap-1 text-xs">
                      型
                      <Input
                        value={item.data_type ?? ""}
                        readOnly={readOnly}
                        maxLength={100}
                        onChange={(e) =>
                          update(item.id, { data_type: e.target.value })
                        }
                        placeholder="未定"
                      />
                    </label>
                    {(current?.operation || item.contract_path) && (
                      <label
                        className="grid gap-1 text-xs"
                        id={
                          target
                            ? reviewElementId(`${target}/contract_path`)
                            : undefined
                        }
                        tabIndex={target ? -1 : undefined}
                      >
                        契約マッピング（{hint}）
                        <select
                          className={selectClass}
                          value={item.contract_path ?? ""}
                          disabled={readOnly || !current?.operation}
                          onChange={(e) =>
                            update(item.id, {
                              contract_path: e.target.value,
                              contract_version: e.target.value
                                ? api.data?.version
                                : null,
                            })
                          }
                        >
                          <option value="">未対応</option>
                          {item.contract_path &&
                            !contract?.[direction].some(
                              ({ path }) => path === item.contract_path,
                            ) && (
                              <option value={item.contract_path}>
                                旧契約の対応先
                              </option>
                            )}
                          {contract?.[direction].map(({ path, title }) => (
                            <option key={path} value={path}>
                              {title}
                            </option>
                          ))}
                        </select>
                        {item.contract_version &&
                          item.contract_version !== api.data?.version && (
                            <span role="status">
                              APIの版が変わりました。対応先を確認してください。
                              {!readOnly &&
                                contract?.[direction].some(
                                  ({ path }) => path === item.contract_path,
                                ) && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      update(item.id, {
                                        contract_version: api.data?.version,
                                      })
                                    }
                                  >
                                    現在の契約で再確認
                                  </Button>
                                )}
                            </span>
                          )}
                      </label>
                    )}
                    {onReview && target && (
                      <div className="flex flex-wrap gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => onReview(target)}
                        >
                          要求に指摘
                        </Button>
                        {item.contract_path && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => onReview(`${target}/contract_path`)}
                          >
                            契約との対応に指摘
                          </Button>
                        )}
                      </div>
                    )}
                    {!readOnly && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (
                            window.confirm(
                              "この利用要求項目とマッピングを削除しますか？",
                            )
                          )
                            onChange({
                              ...usage,
                              items: items.filter(
                                (entry) => entry.id !== item.id,
                              ),
                            });
                        }}
                      >
                        要求項目を削除
                      </Button>
                    )}
                  </div>
                );
              })}
            {!readOnly && (
              <Button
                size="sm"
                variant="outline"
                disabled={items.length >= 80}
                onClick={() =>
                  onChange({
                    ...usage,
                    items: [...items, { id: crypto.randomUUID(), direction }],
                  })
                }
              >
                <PlusIcon />
                {direction === "input" ? "入力要求を追加" : "出力要求を追加"}
              </Button>
            )}
          </div>
        ))}
      </div>
      <label className="grid gap-1 text-xs">
        業務制約
        <Textarea
          value={usage.rules ?? ""}
          readOnly={readOnly}
          maxLength={3000}
          onChange={(e) => onChange({ ...usage, rules: e.target.value })}
        />
      </label>
      <label className="grid gap-1 text-xs">
        期待結果
        <Textarea
          value={usage.expected ?? ""}
          readOnly={readOnly}
          maxLength={3000}
          placeholder="正常・0件・異常時の期待結果"
          onChange={(e) => onChange({ ...usage, expected: e.target.value })}
        />
      </label>
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={usage.status === "checked"}
          disabled={readOnly}
          onChange={(e) =>
            onChange({
              ...usage,
              status: e.target.checked ? "checked" : "pending",
            })
          }
        />
        利用要求の確認済み
      </label>
    </section>
  );
}

export function ApiUseSummary({
  projectId,
  apiId,
  onContract,
  canEdit,
}: {
  projectId: number;
  apiId: number;
  onContract: () => void;
  canEdit: boolean;
}) {
  const [page, setPage] = useState(1);
  const [mappingRow, setMappingRow] = useState<ApiUseRead>();
  const results = useQuery({
    queryKey: [...designKey(projectId), "api-uses", apiId, page],
    queryFn: () => readDesignApiUses(projectId, apiId, { page, page_size: 20 }),
  });
  const result = results.data;
  return (
    <section className="space-y-3" aria-label="利用元・要求">
      <FormApiError error={results.error} />
      {!result ? (
        <p role="status">API利用元を読み込み中…</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
            <div>
              <p className="font-semibold">
                {maturityLabels[result.api.maturity]}
              </p>
              <p className="text-sm text-muted-foreground">
                利用画面 {result.screen_count}件 ・ 呼び出し {result.total}件 ・
                対応を確認する要求 {result.pending_count}件
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={onContract}>
              契約を開く
            </Button>
          </div>
          {result.items.length === 0 && (
            <p className="text-sm text-muted-foreground">
              イベント処理からの利用は登録されていません。
            </p>
          )}
          {result.items.map((row) => (
            <details
              key={`${row.screen_id}:${row.step_id}`}
              className="rounded-md border px-3 py-2"
            >
              <summary className="cursor-pointer text-sm font-medium">
                {row.screen_title} / {row.event_name || "名称未定のイベント"} /{" "}
                {row.step_name || "API呼び出し"}
              </summary>
              <div className="mt-2 space-y-2 text-sm">
                <p>{row.use?.name || "利用目的は未登録です。"}</p>
                {row.use?.rules && <p>制約　{row.use.rules}</p>}
                {row.use?.expected && <p>期待結果　{row.use.expected}</p>}
                {(row.use?.items ?? []).map((item) => (
                  <div
                    className="grid gap-x-2 border-t py-1 text-xs sm:grid-cols-[4rem_1fr_1fr]"
                    key={item.id}
                  >
                    <span>
                      {item.direction === "input" ? "入力 →" : "出力 ←"}
                    </span>
                    <span>
                      {item.name || "名称未定"} {item.data_type}
                    </span>
                    <span className="break-all text-muted-foreground">
                      {item.contract_path || "未対応"}
                    </span>
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    className="text-primary underline"
                    href={`${specificationHref(projectId, row.screen_id)}?tab=spec&focus=${encodeURIComponent(`content/actions/${row.event_id}/steps/${row.step_id}`)}`}
                  >
                    利用元で要求を開く
                  </Link>
                  {canEdit &&
                    (result.api.maturity === "contract" ||
                      result.api.maturity === "detailed") &&
                    !!row.use?.items?.length && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setMappingRow(row)}
                      >
                        正式契約との対応を編集
                      </Button>
                    )}
                </div>
              </div>
            </details>
          ))}
          {result.total > 20 && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                前へ
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page * 20 >= result.total}
                onClick={() => setPage(page + 1)}
              >
                次へ
              </Button>
            </div>
          )}
        </>
      )}
      {mappingRow && (
        <ApiUseMappingDialog
          projectId={projectId}
          apiId={apiId}
          row={mappingRow}
          onClose={() => setMappingRow(undefined)}
        />
      )}
    </section>
  );
}

function ApiUseMappingDialog({
  projectId,
  apiId,
  row,
  onClose,
}: {
  projectId: number;
  apiId: number;
  row: ApiUseRead;
  onClose: () => void;
}) {
  const cache = useQueryClient();
  const [paths, setPaths] = useState<
    Record<string, { path: string; contractVersion: number }>
  >({});
  const [sourceVersion, setSourceVersion] = useState<number>();
  const api = useQuery({
    queryKey: specificationKeys.detail(projectId, apiId),
    queryFn: () => readSpecification(projectId, apiId),
  });
  const source = useQuery({
    queryKey: specificationKeys.detail(projectId, row.screen_id),
    queryFn: () => readSpecification(projectId, row.screen_id),
  });
  const operation =
    api.data?.content.type === "api" ? api.data.content.operation : undefined;
  const choices = operation
    ? {
        input: contractChoices(operation, "input"),
        output: contractChoices(operation, "output"),
      }
    : undefined;
  const action =
    source.data?.content.type === "screen"
      ? source.data.content.actions?.find((event) => event.id === row.event_id)
      : undefined;
  const step = action?.steps?.find(
    (item) => item.id === row.step_id && item.specification_id === apiId,
  );
  const items =
    step?.api_use?.id === row.use?.id ? (step?.api_use?.items ?? []) : [];
  const dirty = Object.keys(paths).length > 0;
  const save = useMutation({
    mutationFn: async () => {
      const screen = source.data;
      if (
        screen?.content.type !== "screen" ||
        !step?.api_use ||
        !action ||
        !api.data ||
        !choices ||
        sourceVersion === undefined
      )
        throw new Error("利用元・API契約を読み直してください。");
      if (
        Object.values(paths).some(
          ({ contractVersion }) => contractVersion !== api.data?.version,
        )
      )
        throw new Error("APIの版が変わりました。対応先を選び直してください。");
      const usage = {
        ...step.api_use,
        items: items.map((item) => {
          const edit = item.id ? paths[item.id] : undefined;
          return edit
            ? {
                ...item,
                contract_path: edit.path,
                contract_version: edit.path ? edit.contractVersion : null,
              }
            : item;
        }),
      };
      const updatedAction = {
        ...action,
        steps: action.steps?.map((item) =>
          item.id === step.id ? { ...item, api_use: usage } : item,
        ),
      };
      return updateSpecification(projectId, screen.id, {
        title: screen.title,
        summary: screen.summary,
        version: sourceVersion,
        content: {
          ...screen.content,
          type: "screen",
          actions: screen.content.actions?.map((item) =>
            item.id === action.id ? updatedAction : item,
          ),
        },
      });
    },
    onSuccess: async (screen) => {
      cache.setQueryData(
        specificationKeys.detail(projectId, screen.id),
        screen,
      );
      await cache.invalidateQueries({ queryKey: designKey(projectId) });
      onClose();
    },
  });
  const close = () => {
    if (
      !save.isPending &&
      (!dirty ||
        window.confirm("保存していない対応付けがあります。閉じますか？"))
    )
      onClose();
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-auto sm:max-w-2xl"
        showCloseButton={!save.isPending}
      >
        <DialogHeader>
          <DialogTitle>正式契約との対応</DialogTitle>
          <DialogDescription>
            {row.screen_title} / {row.event_name} / {row.step_name}
          </DialogDescription>
        </DialogHeader>
        {source.data &&
          ["approved", "in_review"].includes(source.data.status) && (
            <p className="text-xs text-muted-foreground">
              対応の変更を画面の次版の下書きに保存します。
            </p>
          )}
        <FormApiError error={source.error ?? api.error ?? save.error} />
        {!source.isPending && !items.length && (
          <p className="text-sm text-muted-foreground">
            利用元が更新されました。現在の要求を確認してください。
          </p>
        )}
        {items.map(
          (item) =>
            item.id && (
              <label
                key={item.id}
                className="grid gap-1 text-xs sm:grid-cols-[1fr_1.5fr] sm:items-center"
              >
                <span className="font-medium">
                  {item.direction === "input" ? "入力 →" : "出力 ←"}{" "}
                  {item.name || "名称未定"}
                </span>
                <select
                  className={selectClass}
                  aria-label={`${item.name || "名称未定"}の正式契約`}
                  disabled={!choices || save.isPending}
                  value={paths[item.id]?.path ?? item.contract_path ?? ""}
                  onChange={(event) => {
                    if (!api.data || !source.data) return;
                    setSourceVersion((value) => value ?? source.data?.version);
                    setPaths({
                      ...paths,
                      [item.id!]: {
                        path: event.target.value,
                        contractVersion: api.data.version,
                      },
                    });
                  }}
                >
                  <option value="">未対応</option>
                  {item.contract_path &&
                    !choices?.[item.direction].some(
                      ({ path }) => path === item.contract_path,
                    ) && (
                      <option value={item.contract_path}>旧契約の対応先</option>
                    )}
                  {choices?.[item.direction].map(({ path, title }) => (
                    <option key={path} value={path}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
            ),
        )}
        <DialogFooter>
          <Button variant="ghost" disabled={save.isPending} onClick={close}>
            取消
          </Button>
          <Button
            disabled={!dirty || !choices || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? "保存中…" : "対応を保存"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

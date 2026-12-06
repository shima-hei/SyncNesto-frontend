"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import type {
  ScreenSpecification,
  ScreenState,
} from "@/lib/api/generated/model";
import {
  createDesignCollection,
  designKey,
  readDesignCollections,
} from "../../lib/workspace";
import { reviewElementId } from "../../lib/specification";

const displayLabels = {
  unchanged: "継承",
  visible: "表示",
  hidden: "非表示",
} as const;
const accessLabels = {
  unchanged: "継承",
  enabled: "有効",
  disabled: "無効",
  read_only: "読取専用",
} as const;

const targetKey = (rule: ScreenState) =>
  rule.event_id
    ? `event:${rule.event_id}`
    : rule.field_id
      ? `field:${rule.field_id}`
      : "screen";

export function ScreenStateMatrix({
  projectId,
  values,
  readOnly,
  canCreateAudience,
  onChange,
  focusPath,
  onReview,
}: {
  projectId: number;
  values: ScreenSpecification;
  readOnly: boolean;
  canCreateAudience: boolean;
  onChange: (states: ScreenState[]) => void;
  focusPath?: string | null;
  onReview?: (path: string) => void;
}) {
  const valuesList = values.states ?? [];
  const focusedId = focusPath?.match(/^content\/states\/([^/]+)$/)?.[1];
  const focusedRule = focusedId
    ? valuesList.find((item) => item.id === focusedId)
    : undefined;
  const [mode, setMode] = useState<"states" | "permissions">(
    focusedRule?.audience ? "permissions" : "states",
  );
  const [name, setName] = useState("");
  const [context, setContext] = useState(focusedRule?.name ?? "");
  const [cell, setCell] = useState<
    { group: string; target: string } | undefined
  >(() => {
    const group =
      focusedRule?.audience_id ?? focusedRule?.audience ?? focusedRule?.name;
    return focusedRule && group
      ? { group, target: targetKey(focusedRule) }
      : undefined;
  });
  useEffect(() => {
    if (!focusedId || !focusPath) return;
    const frame = requestAnimationFrame(() => {
      const anchor = document.getElementById(reviewElementId(focusPath));
      anchor?.scrollIntoView({ block: "nearest", inline: "nearest" });
      anchor?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusedId, focusPath]);
  const client = useQueryClient();
  const queryKey = [...designKey(projectId), "screen-audiences"];
  const audiences = useQuery({
    queryKey,
    queryFn: () =>
      readDesignCollections(projectId, { kind: "screen_audience" }),
    enabled: mode === "permissions" && !readOnly,
  });
  const create = useMutation({
    mutationFn: (name: string) =>
      createDesignCollection(projectId, { kind: "screen_audience", name }),
    onSuccess: () => {
      setName("");
      void client.invalidateQueries({ queryKey });
    },
  });
  const groupKey = (rule: ScreenState) =>
    mode === "states" ? rule.name : (rule.audience_id ?? rule.audience);
  const rules = valuesList.filter((state) =>
    mode === "states"
      ? !state.audience && state.name && !state.event_id
      : state.audience && (state.name ?? "") === context,
  );
  const stateNames = [
    ...new Set(valuesList.flatMap((state) => (state.name ? [state.name] : []))),
  ];
  const headers = new Map<string, { label: string; audienceId?: string }>();
  for (const state of mode === "states" ? rules : valuesList) {
    const key = groupKey(state);
    const label = mode === "states" ? state.name : state.audience;
    if (key && label)
      headers.set(key, { label, audienceId: state.audience_id ?? undefined });
  }
  if (mode === "permissions" && !readOnly) {
    for (const audience of audiences.data ?? [])
      headers.set(audience.id, {
        label: audience.name,
        audienceId: audience.id,
      });
  }
  const targets = [
    { key: "screen", name: "画面全体" },
    ...(values.fields ?? [])
      .filter((field) => field.id)
      .map((field) => ({
        key: `field:${field.id}`,
        name: field.name || "名称未定の項目",
      })),
    ...(mode === "permissions"
      ? (values.actions ?? [])
          .filter((event) => event.id)
          .map((event) => ({
            key: `event:${event.id}`,
            name: `イベント · ${event.name || "名称未定"}`,
          }))
      : []),
  ];
  const lookup = (group: string, target: string) =>
    rules.find(
      (rule) => groupKey(rule) === group && targetKey(rule) === target,
    );
  const current = cell && lookup(cell.group, cell.target);
  const measure = (rule?: ScreenState) => {
    if (!rule) return "継承";
    const labels = [
      rule.display && displayLabels[rule.display],
      rule.access && accessLabels[rule.access],
    ].filter((label) => label && label !== "継承");
    return (
      labels.join(" / ") ||
      (rule.value || rule.message ? "値・メッセージ" : "継承")
    );
  };
  const update = (patch: Partial<ScreenState>) => {
    if (!cell) return;
    const header = headers.get(cell.group);
    if (!header) return;
    const [targetKind, targetId] = cell.target.split(":");
    const next = {
      ...(current ?? {
        id: crypto.randomUUID(),
        name: mode === "states" ? header.label : context,
        audience: mode === "permissions" ? header.label : undefined,
        audience_id: header.audienceId,
        field_id: targetKind === "field" ? targetId : null,
        event_id: targetKind === "event" ? targetId : undefined,
      }),
      ...patch,
    };
    onChange(
      current
        ? valuesList.map((item) => (item.id === current.id ? next : item))
        : [...valuesList, next],
    );
  };
  return (
    <section
      className="space-y-3 border-b pb-4"
      aria-label="状態・権限マトリクス"
    >
      <div className="flex items-center gap-1">
        {(
          [
            ["states", "画面状態"],
            ["permissions", "対象システムの権限"],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            size="sm"
            variant={mode === value ? "secondary" : "ghost"}
            aria-pressed={mode === value}
            onClick={() => {
              setMode(value);
              setName("");
              setCell(undefined);
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      {mode === "permissions" && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1">
            適用する状態
            <select
              className="h-8 max-w-48 rounded border bg-background px-2"
              value={context}
              onChange={(event) => {
                setContext(event.target.value);
                setCell(undefined);
              }}
            >
              <option value="">全状態の共通ルール</option>
              {stateNames.map((state) => (
                <option key={state}>{state}</option>
              ))}
            </select>
          </label>
          <span className="text-muted-foreground">
            画面と対象のルールが重なる場合は、非表示・無効・読取専用を優先します。
          </span>
          <FormApiError error={audiences.error ?? create.error} />
        </div>
      )}
      {!readOnly && (mode === "states" || canCreateAudience) && (
        <form
          className="flex max-w-md items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (
              !name.trim() ||
              [...headers.values()].some(
                (header) => header.label === name.trim(),
              ) ||
              create.isPending ||
              (mode === "states" && valuesList.length >= 100)
            )
              return;
            if (mode === "permissions") {
              create.mutate(name.trim());
              return;
            }
            onChange([
              ...valuesList,
              {
                id: crypto.randomUUID(),
                name: name.trim(),
                field_id: null,
              },
            ]);
            setName("");
          }}
        >
          <Input
            placeholder={
              mode === "states"
                ? "例　処理中、空、エラー"
                : "例　担当者、閲覧者"
            }
            aria-label={mode === "states" ? "状態名" : "利用者区分名"}
            maxLength={200}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={
              !name.trim() ||
              [...headers.values()].some(
                (header) => header.label === name.trim(),
              ) ||
              create.isPending ||
              (mode === "states" && valuesList.length >= 100)
            }
          >
            {mode === "states" ? "状態を追加" : "案件共通の利用者区分を登録"}
          </Button>
        </form>
      )}
      {headers.size ? (
        <div className="overflow-x-auto rounded-md border">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-muted">
              <tr>
                <th className="p-2" scope="col">
                  対象
                </th>
                {[...headers].map(([value, header]) => (
                  <th scope="col" className="p-2" key={value}>
                    {header.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {targets.map((field) => (
                <tr className="border-t" key={field.key}>
                  <th scope="row" className="p-2 font-medium">
                    {field.name}
                  </th>
                  {[...headers].map(([value, header]) => {
                    const rule = lookup(value, field.key);
                    return (
                      <td key={value} className="min-w-20 p-1">
                        <button
                          type="button"
                          id={
                            rule?.id
                              ? reviewElementId(`content/states/${rule.id}`)
                              : undefined
                          }
                          className="w-full rounded px-2 py-1 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                          onClick={() =>
                            setCell({ group: value, target: field.key })
                          }
                          aria-label={`${field.name}、${header.label}、${measure(rule)}`}
                        >
                          {measure(rule)}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {mode === "states"
            ? "状態を追加すると、項目ごとの表示や操作を設定できます。"
            : "案件共通の利用者区分ごとに、設計対象システムの操作条件を設定できます。"}
        </p>
      )}
      {cell && (
        <fieldset className="flex flex-wrap items-end gap-2 rounded-md border p-2 text-xs">
          <legend className="px-1 font-medium">
            {targets.find((field) => field.key === cell.target)?.name} /{" "}
            {headers.get(cell.group)?.label}
          </legend>
          <label className="grid gap-1">
            表示
            <select
              className="h-8 rounded border bg-background"
              value={current?.display ?? "unchanged"}
              disabled={readOnly || (!current && valuesList.length >= 100)}
              onChange={(e) =>
                update({ display: e.target.value as ScreenState["display"] })
              }
            >
              {Object.entries(displayLabels).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            操作
            <select
              className="h-8 rounded border bg-background"
              value={current?.access ?? "unchanged"}
              disabled={readOnly || (!current && valuesList.length >= 100)}
              onChange={(e) =>
                update({ access: e.target.value as ScreenState["access"] })
              }
            >
              {Object.entries(accessLabels).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            値
            <Input
              value={current?.value ?? ""}
              readOnly={readOnly || (!current && valuesList.length >= 100)}
              maxLength={1000}
              onChange={(e) => update({ value: e.target.value })}
            />
          </label>
          <label className="grid gap-1">
            メッセージ
            <Input
              value={current?.message ?? ""}
              readOnly={readOnly || (!current && valuesList.length >= 100)}
              maxLength={1000}
              onChange={(e) => update({ message: e.target.value })}
            />
          </label>
          {mode === "permissions" && (
            <label className="grid gap-1">
              適用条件
              <Input
                value={current?.description ?? ""}
                readOnly={readOnly || (!current && valuesList.length >= 100)}
                maxLength={5000}
                onChange={(event) =>
                  update({ description: event.target.value })
                }
              />
            </label>
          )}
          {onReview && current?.id && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onReview(`content/states/${current.id}`)}
            >
              このセルに指摘
            </Button>
          )}
        </fieldset>
      )}
    </section>
  );
}

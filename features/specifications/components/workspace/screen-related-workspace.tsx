"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import type {
  ScreenSpecification,
  SpecificationLinkRead,
} from "@/lib/api/generated/model";
import { addLink, listCandidates, listLinks, removeLink } from "../../lib/api";
import {
  relatedHref,
  specificationHref,
  specificationKeys,
} from "../../lib/specification";
import { designKey, readDesignImpact } from "../../lib/workspace";
import { DesignImpactPanel, DesignMappings } from "./design-impact";
import { ScreenApiRequirementEditor } from "./screen-api-use";

const categories = {
  requirement: "要件",
  screen: "画面",
  api: "API",
  database: "DB",
  task: "タスク",
  test_item: "テスト",
  document: "資料",
} as const;
type Category = keyof typeof categories;
type RelatedRow = {
  target: SpecificationLinkRead;
  manual?: number;
  paths: string[];
  through: { id: number; title: string }[];
};
const kindOf = (target: SpecificationLinkRead): Category =>
  target.target_type === "specification"
    ? (target.target_kind ?? "screen")
    : target.target_type;
const keyOf = (target: SpecificationLinkRead) =>
  `${target.target_type}:${target.target_id}`;
const pathLabel = (path: string) =>
  ({
    actions: "イベント",
    transitions: "画面遷移",
    fields: "項目の取得元",
    shared_layouts: "共通レイアウト",
    mappings: "項目の対応",
  })[path.split("/")[1]] ?? "設計内容";

export function ScreenRelatedWorkspace({
  projectId,
  id,
  content,
  canEdit,
  canEditContent,
  onChange,
  onFocus,
  defaultView = "related",
  onReview,
}: {
  projectId: number;
  id: number;
  content: ScreenSpecification;
  canEdit: boolean;
  /** 関連の登録と違い、設計の本文を変える操作だけに使う。 */
  canEditContent: boolean;
  onChange: (content: ScreenSpecification) => void;
  onFocus: (path: string) => void;
  defaultView?: "related" | "impact";
  onReview?: (path: string) => void;
}) {
  const [view, setView] = useState(
    defaultView as "related" | "impact" | "pending",
  );
  const [kind, setKind] = useState<Category>();
  const [removing, setRemoving] = useState<RelatedRow>();
  const cache = useQueryClient();
  const linkKey = [...specificationKeys.detail(projectId, id), "links"];
  const impactKey = [...specificationKeys.detail(projectId, id), "impact"];
  const links = useQuery({
    queryKey: linkKey,
    queryFn: () => listLinks(projectId, id),
  });
  const derived = useQuery({
    queryKey: impactKey,
    queryFn: () => readDesignImpact(projectId, id),
    enabled: view !== "pending",
  });
  const entries = new Map<string, RelatedRow>();
  function entry(target: SpecificationLinkRead) {
    const key = keyOf(target);
    const current = entries.get(key) ?? { target, paths: [], through: [] };
    entries.set(key, current);
    return current;
  }
  for (const link of links.data ?? [])
    entry(link).manual = link.id ?? undefined;
  for (const row of derived.data?.related_designs ?? []) {
    const related = entry({
      target_type: "specification",
      target_id: String(row.id),
      target_kind: row.kind,
      title: row.title,
    });
    related.paths = row.paths;
  }
  for (const row of derived.data?.database_uses ?? []) {
    const related = entry({
      target_type: "specification",
      target_id: String(row.database_id),
      target_kind: "database",
      title: row.database_title,
    });
    if (!related.through.some((item) => item.id === row.api_id))
      related.through.push({ id: row.api_id, title: row.api_title });
  }
  const remove = useMutation({
    mutationFn: (linkId: number) => removeLink(projectId, id, linkId),
    onSuccess: async () => {
      setRemoving(undefined);
      await cache.invalidateQueries({ queryKey: linkKey });
    },
  });
  const pending = [
    ...(content.actions ?? []).flatMap((event) =>
      event.steps?.length
        ? []
        : [
            {
              label: `${event.name || "名称未定のイベント"}の処理が未定義`,
              path: `content/actions/${event.id}/name`,
            },
          ],
    ),
    ...(content.transitions ?? []).flatMap((edge) =>
      edge.event_id ||
      content.actions?.some((event) =>
        event.steps?.some((step) => step.transition_id === edge.id),
      )
        ? []
        : [
            {
              label: `${edge.name || "画面遷移"}のイベントが未割当`,
              path: `content/transitions/${edge.id}/name`,
            },
          ],
    ),
    ...(content.actions ?? []).flatMap((event) =>
      (event.steps ?? []).flatMap((step) =>
        (step.api_use?.items ?? [])
          .filter((item) => !item.contract_path)
          .map((item) => ({
            label: `${item.name || "利用要求"}の契約対応が未確定`,
            path: `content/actions/${event.id}/steps/${step.id}/api_use/items/${item.id}`,
          })),
      ),
    ),
  ];
  return (
    <div className="min-w-0 space-y-4">
      <Tabs
        value={view}
        onValueChange={(value) => setView(value as typeof view)}
      >
        <TabsList
          className="flex h-auto max-w-full flex-wrap"
          aria-label="関連と影響の表示切替"
        >
          <TabsTrigger value="related">関連情報</TabsTrigger>
          <TabsTrigger value="impact">変更影響</TabsTrigger>
          <TabsTrigger value="pending">未確定事項</TabsTrigger>
        </TabsList>
      </Tabs>
      {view === "related" && (
        <>
          <FormApiError error={links.error ?? derived.error ?? remove.error} />
          {(links.isPending || derived.isPending) && (
            <p role="status">関連を読み込み中…</p>
          )}
          <div className="divide-y border-y">
            {(Object.keys(categories) as Category[]).map((type) => {
              const rows = [...entries.values()].filter(
                ({ target }) => kindOf(target) === type,
              );
              return (
                <section
                  className="grid min-w-0 gap-2 py-3 md:grid-cols-[minmax(6rem,0.4fr)_minmax(0,2fr)_auto] md:items-start"
                  key={type}
                  aria-label={categories[type]}
                >
                  <h3 className="text-sm font-semibold">
                    {categories[type]}{" "}
                    <span className="font-normal text-muted-foreground">
                      {rows.length}件
                    </span>
                  </h3>
                  <ul className="min-w-0 space-y-2">
                    {rows.map((row) => (
                      <li
                        key={keyOf(row.target)}
                        className="min-w-0 space-y-1 text-sm"
                      >
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <Link
                            className="break-words text-primary hover:underline"
                            href={relatedHref(projectId, row.target)}
                          >
                            {row.target.title}
                          </Link>
                          {row.manual !== undefined && (
                            <span className="text-xs text-muted-foreground">
                              明示
                            </span>
                          )}
                          {row.paths.length > 0 && (
                            <span className="text-xs text-muted-foreground">
                              {[...new Set(row.paths.map(pathLabel))].join(
                                "・",
                              )}
                            </span>
                          )}
                          {row.through.length > 0 && (
                            <span className="text-xs text-muted-foreground">
                              API経由
                            </span>
                          )}
                          {canEdit && row.manual !== undefined && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setRemoving(row)}
                            >
                              明示関連を解除
                            </Button>
                          )}
                        </div>
                        {row.paths.length > 0 && (
                          <details className="text-xs">
                            <summary className="cursor-pointer text-muted-foreground">
                              関連元を確認
                            </summary>
                            <ul>
                              {row.paths.map((path, index) => (
                                <li key={path}>
                                  <button
                                    type="button"
                                    className="py-1 text-primary underline"
                                    onClick={() => onFocus(path)}
                                  >
                                    {pathLabel(path)} {index + 1}を開く
                                  </button>
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                        {row.through.map((api) => (
                          <Link
                            className="mr-2 text-xs text-primary underline"
                            key={api.id}
                            href={`${specificationHref(projectId, api.id)}?tab=usage`}
                          >
                            {api.title}
                          </Link>
                        ))}
                      </li>
                    ))}
                  </ul>
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-self-start"
                      onClick={() => setKind(type)}
                    >
                      {categories[type]}を追加
                    </Button>
                  )}
                </section>
              );
            })}
          </div>
          <ScreenCallMapping
            projectId={projectId}
            content={content}
            canEdit={canEditContent}
            onChange={onChange}
            onReview={onReview}
          />
          {!!content.mappings?.length && (
            <details className="text-sm">
              <summary className="cursor-pointer">既存の設計項目の対応</summary>
              <DesignMappings
                projectId={projectId}
                id={id}
                content={{ ...content, type: "screen" }}
                readOnly={!canEditContent}
                onReview={onReview}
                onChange={(value) => {
                  if (value.type === "screen") onChange(value);
                }}
              />
            </details>
          )}
        </>
      )}
      {view === "impact" && (
        <DesignImpactPanel
          projectId={projectId}
          id={id}
          canEdit={canEdit}
          onFocus={onFocus}
          hideDatabase
        />
      )}
      {view === "pending" && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">未確定事項</h2>
          {!pending.length ? (
            <p className="text-sm text-muted-foreground">
              確認待ちの項目はありません。
            </p>
          ) : (
            <ul className="divide-y border-y">
              {pending.map(({ label, path }) => (
                <li
                  key={path}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                >
                  {label}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onFocus(path)}
                  >
                    対象を開く
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {kind && (
        <RelatedSearch
          projectId={projectId}
          specificationId={id}
          kind={kind}
          existing={new Set((links.data ?? []).map(keyOf))}
          onClose={() => setKind(undefined)}
          onSaved={() => cache.invalidateQueries({ queryKey: linkKey })}
        />
      )}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open) setRemoving(undefined);
        }}
        title="明示的に追加した関連を解除しますか？"
        description="設計から導出された参照は、参照元から編集できます。"
        confirmLabel="関連を解除"
        isPending={remove.isPending}
        onConfirm={() => {
          if (removing?.manual) remove.mutate(removing.manual);
        }}
      />
    </div>
  );
}

function RelatedSearch({
  projectId,
  specificationId,
  kind,
  existing,
  onClose,
  onSaved,
}: {
  projectId: number;
  specificationId: number;
  kind: Category;
  existing: Set<string>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [value, setValue] = useState("");
  const [chosen, setChosen] = useState<Map<string, SpecificationLinkRead>>(
    () => new Map(),
  );
  const [saved, setSaved] = useState<Set<string>>(() => new Set());
  const q = useDeferredValue(value.trim());
  const artifact =
    kind === "screen" || kind === "api" || kind === "database"
      ? kind
      : undefined;
  const targetType = artifact
    ? "specification"
    : (kind as "requirement" | "task" | "test_item" | "document");
  const result = useQuery({
    queryKey: [...designKey(projectId), "link-candidates", kind, q],
    queryFn: ({ signal }) =>
      listCandidates(
        projectId,
        { target_type: targetType, artifact_kind: artifact, q },
        { signal },
      ),
  });
  const add = useMutation({
    mutationFn: async () => {
      for (const [key, target] of chosen) {
        if (saved.has(key)) continue;
        await addLink(projectId, specificationId, {
          target_type: target.target_type,
          target_id: target.target_id,
        });
        setSaved((previous) => new Set([...previous, key]));
      }
    },
    onSuccess: async () => {
      await onSaved();
      onClose();
    },
    onError: onSaved,
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !add.isPending) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-auto">
        <DialogHeader>
          <DialogTitle>{categories[kind]}を関連付け</DialogTitle>
          <DialogDescription>
            関連先を検索して複数選択できます。
          </DialogDescription>
        </DialogHeader>
        <Input
          aria-label="関連先を検索"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <fieldset
          disabled={add.isPending}
          className="max-h-64 space-y-1 overflow-auto"
        >
          <legend className="sr-only">検索結果</legend>
          {result.data
            ?.filter(
              (row) =>
                row.target_type !== "specification" ||
                row.target_id !== String(specificationId),
            )
            .map((row) => {
              const key = keyOf(row);
              return (
                <label
                  key={key}
                  className="flex gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted"
                >
                  <input
                    type="checkbox"
                    checked={chosen.has(key) || existing.has(key)}
                    disabled={existing.has(key) || saved.has(key)}
                    onChange={(event) =>
                      setChosen((previous) => {
                        const next = new Map(previous);
                        if (event.target.checked) next.set(key, row);
                        else next.delete(key);
                        return next;
                      })
                    }
                  />
                  <span className="min-w-0 break-words">{row.title}</span>
                </label>
              );
            })}
          {result.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">
              一致する関連先がありません。
            </p>
          )}
        </fieldset>
        <FormApiError error={result.error ?? add.error} />
        {saved.size > 0 && (
          <p role="status" className="text-xs">
            {saved.size}件を追加済みです。
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={add.isPending} onClick={onClose}>
            キャンセル
          </Button>
          <Button
            disabled={add.isPending || chosen.size === saved.size}
            onClick={() => add.mutate()}
          >
            {chosen.size - saved.size}件を追加
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ScreenCallMapping({
  projectId,
  content,
  canEdit,
  onChange,
  onReview,
}: {
  projectId: number;
  content: ScreenSpecification;
  canEdit: boolean;
  onChange: (content: ScreenSpecification) => void;
  onReview?: (path: string) => void;
}) {
  const calls = (content.actions ?? []).flatMap((event) =>
    (event.steps ?? []).flatMap((step) =>
      step.kind === "api" && step.id && step.specification_id
        ? [{ event, step, id: step.specification_id }]
        : [],
    ),
  );
  const [apiId, setApiId] = useState(0);
  const [stepId, setStepId] = useState("");
  const matched = calls.filter((call) => call.id === apiId);
  const selected =
    matched.find((call) => call.step.id === stepId) ??
    (matched.length === 1 ? matched[0] : undefined);
  if (!calls.length) return null;
  const path =
    selected &&
    `content/actions/${selected.event.id}/steps/${selected.step.id}/api_use`;
  return (
    <section
      className="space-y-2 border-t pt-3"
      aria-label="API利用要求とマッピング"
    >
      <h2 className="text-sm font-semibold">API利用要求とマッピング</h2>
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-xs">
          API
          <select
            value={apiId}
            className="h-8 min-w-0 rounded border bg-background px-2"
            onChange={(event) => {
              setApiId(+event.target.value);
              setStepId("");
            }}
          >
            <option value="0">APIを選択</option>
            {[...new Set(calls.map((call) => call.id))].map((id) => (
              <option key={id} value={id}>
                API-{id} {calls.find((call) => call.id === id)?.step.name}
              </option>
            ))}
          </select>
        </label>
        {matched.length > 0 && (
          <label className="grid min-w-0 gap-1 text-xs">
            呼び出し
            <select
              value={selected?.step.id ?? ""}
              className="h-8 min-w-0 rounded border bg-background px-2"
              onChange={(event) => setStepId(event.target.value)}
            >
              <option value="">呼び出しを選択</option>
              {matched.map(({ step, event }) => (
                <option key={step.id} value={step.id}>
                  {event.name} / {step.name || "API呼び出し"}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {selected && (
        <ScreenApiRequirementEditor
          key={selected.step.id}
          projectId={projectId}
          apiId={selected.id}
          mappingOnly
          usage={selected.step.api_use ?? { items: [] }}
          fields={content.fields ?? []}
          readOnly={!canEdit}
          path={path}
          onReview={onReview}
          onChange={(api_use) =>
            onChange({
              ...content,
              actions: content.actions?.map((event) =>
                event.id === selected.event.id
                  ? {
                      ...event,
                      steps: event.steps?.map((step) =>
                        step.id === selected.step.id
                          ? { ...step, api_use }
                          : step,
                      ),
                    }
                  : event,
              ),
            })
          }
        />
      )}
    </section>
  );
}

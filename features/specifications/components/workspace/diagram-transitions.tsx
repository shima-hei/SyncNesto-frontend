"use client";

import {
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRightIcon, PlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/field";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { cn } from "@/lib/utils";
import type {
  DesignEdge,
  DesignNode,
  RelatedDraftCreate,
  ScreenSpecification,
  ScreenTransition,
  ScreenTransitionInput,
  SpecificationRead,
} from "@/lib/api/generated/model";
import { readSpecification, updateSpecification } from "../../lib/api";
import { specificationCode, specificationKeys } from "../../lib/specification";
import { createRelatedDesignDraft, designKey } from "../../lib/workspace";
import { readScreenCandidates } from "../../lib/screen-graph";
import { DiagramAction } from "./diagram-action";

export const transitionModes = {
  page: "ページ遷移",
  modal: "モーダル",
  drawer: "ドロワー",
  new_tab: "新しいタブ",
  other: "その他",
} as const;

export const transitionKey = (edge: DesignEdge) =>
  `${edge.source_id}:${edge.id}`;
export const transitionName = (edge: DesignEdge) => edge.name || "操作名未設定";
export const screenName = (nodes: Map<number, DesignNode>, id: number) =>
  nodes.get(id)?.title ?? `画面 #${id}`;
export const modeName = (edge: DesignEdge) =>
  transitionModes[edge.mode ?? "page"];
export const formSelect =
  "h-8 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring";

export function TransitionForm({
  projectId,
  sourceId,
  targetId,
  edge,
  groupId,
  nodes,
  canCreate,
  onSave,
  onCancel,
  onBusy,
  onDirty,
}: {
  projectId: number;
  sourceId: number;
  targetId?: number;
  edge?: DesignEdge;
  groupId: string;
  nodes: Map<number, DesignNode>;
  canCreate: boolean;
  onSave: (sourceId: number, edgeId: string | null) => Promise<void>;
  onCancel: () => void;
  onBusy: (value: boolean) => void;
  onDirty: (dirty: boolean) => void;
}) {
  const source = useQuery({
    queryKey: specificationKeys.detail(projectId, sourceId),
    queryFn: () => readSpecification(projectId, sourceId),
    retry: false,
  });
  if (source.isError)
    return (
      <DataLoadError
        error={source.error}
        isRetrying={source.isFetching}
        resourceName="遷移元"
        onRetry={() => void source.refetch()}
      />
    );
  if (!source.data)
    return (
      <p role="status" className="text-sm">
        遷移元を読み込み中…
      </p>
    );
  if (source.data.content.type !== "screen")
    return <p role="alert">遷移元の画面を取得できません。</p>;
  const existing = source.data.content.transitions?.find(
    (item) => item.id === edge?.id,
  );
  if (edge && !existing)
    return <p role="alert">遷移が見つかりません。最新の図を開いてください。</p>;
  return (
    <TransitionFields
      projectId={projectId}
      source={source.data}
      content={source.data.content}
      targetId={targetId}
      existing={existing}
      groupId={groupId}
      nodes={nodes}
      canCreate={canCreate}
      onSave={onSave}
      onCancel={onCancel}
      onBusy={onBusy}
      onDirty={onDirty}
    />
  );
}

function TransitionFields({
  projectId,
  source,
  content,
  targetId,
  existing,
  groupId,
  nodes,
  canCreate,
  onSave,
  onCancel,
  onBusy,
  onDirty,
}: {
  projectId: number;
  source: SpecificationRead;
  content: ScreenSpecification;
  targetId?: number;
  existing?: ScreenTransition;
  groupId: string;
  nodes: Map<number, DesignNode>;
  canCreate: boolean;
  onSave: (sourceId: number, edgeId: string | null) => Promise<void>;
  onCancel: () => void;
  onBusy: (value: boolean) => void;
  onDirty: (dirty: boolean) => void;
}) {
  const [base] = useState({ row: source, content, existing });
  const [target, setTarget] = useState(existing?.target_id ?? targetId);
  const [name, setName] = useState(existing?.name ?? "");
  const [mode, setMode] = useState<ScreenTransition["mode"]>(
    existing?.mode ?? "page",
  );
  const [event, setEvent] = useState(existing?.event_id ?? "");
  const [trigger, setTrigger] = useState(existing?.trigger ?? "");
  const [condition, setCondition] = useState(existing?.condition ?? "");
  const [parameters, setParameters] = useState(existing?.parameters ?? "");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [targetSearch, setTargetSearch] = useState("");
  const [replaceTarget, setReplaceTarget] = useState(!target);
  const [transitionId] = useState(() => existing?.id ?? crypto.randomUUID());
  const [newEventId] = useState(() => crypto.randomUUID());
  const [newStepId] = useState(() => crypto.randomUUID());
  const dirty = Boolean(
    creating ||
    target !== (base.existing?.target_id ?? targetId) ||
    name !== (base.existing?.name ?? "") ||
    mode !== (base.existing?.mode ?? "page") ||
    event !== (base.existing?.event_id ?? "") ||
    trigger !== (base.existing?.trigger ?? "") ||
    condition !== (base.existing?.condition ?? "") ||
    parameters !== (base.existing?.parameters ?? ""),
  );
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  const request = useRef<{ signature: string; command: RelatedDraftCreate }>(
    null,
  );

  const search = useDeferredValue(targetSearch.trim());
  const results = useQuery({
    queryKey: [...designKey(projectId), "diagram-targets", search],
    queryFn: ({ signal }) => readScreenCandidates(projectId, search, signal),
    enabled: replaceTarget && !creating,
    retry: false,
  });
  const options = new Map((results.data ?? []).map((node) => [node.id, node]));
  if (target && !options.has(target) && nodes.has(target))
    options.set(target, nodes.get(target)!);
  const targetLabel =
    target && (options.get(target)?.title ?? screenName(nodes, target));
  const invalidated = (base.content.actions ?? []).filter(
    (action) =>
      action.steps?.some((step) => step.transition_id === transitionId) &&
      action.id !== event,
  );
  const save = useMutation({
    onMutate: () => onBusy(true),
    mutationFn: async (remove: boolean) => {
      const eventId = event === "new" ? newEventId : event || null;
      const update: ScreenTransitionInput = {
        ...base.existing,
        id: transitionId,
        name: name.trim(),
        mode,
        event_id: eventId,
        trigger,
        condition,
        parameters,
      };
      const actions = (base.content.actions ?? []).map((action) => {
        if (
          !action.steps?.some((step) => step.transition_id === transitionId) ||
          (!remove && action.id === eventId)
        )
          return action;
        return {
          ...action,
          steps: action.steps.map((step) =>
            step.transition_id === transitionId
              ? { ...step, transition_id: null }
              : step,
          ),
        };
      });
      const step = {
        id: newStepId,
        name: name.trim() || "画面遷移",
        kind: "transition" as const,
        transition_id: transitionId,
      };
      if (!remove && event === "new")
        actions.push({
          id: newEventId,
          name: name.trim(),
          trigger: trigger || "クリック",
          steps: [step],
        });
      else if (!remove && eventId) {
        const action = actions.find((item) => item.id === eventId);
        if (
          action &&
          !action.steps?.some((item) => item.transition_id === transitionId)
        )
          actions[actions.indexOf(action)] = {
            ...action,
            steps: [...(action.steps ?? []), step],
          };
      }
      const previous = base.content.transitions ?? [];
      const updated = {
        ...base.content,
        transitions: remove
          ? previous.filter((item) => item.id !== transitionId)
          : previous,
        actions,
      };
      const row = {
        title: base.row.title,
        summary: base.row.summary,
        version: base.row.version,
        content: updated,
      };
      if (creating && !remove) {
        const command = {
          kind: "screen" as const,
          source_id: source.id,
          title: newName.trim(),
          source: { ...row, content: base.content },
          create_transition_event: event === "new",
          group_ids: groupId ? [groupId] : [],
          transition: update,
        };
        const signature = JSON.stringify(command);
        if (request.current?.signature !== signature)
          request.current = {
            signature,
            command: { ...command, request_id: crypto.randomUUID() },
          };
        await createRelatedDesignDraft(projectId, request.current.command);
      } else {
        if (!remove && !target) throw new Error("遷移先を選択してください。");
        if (!remove && target) {
          const transition = { ...update, target_id: target };
          row.content.transitions = base.existing
            ? previous.map((item) =>
                item.id === transitionId ? transition : item,
              )
            : [...previous, transition];
        }
        await updateSpecification(projectId, source.id, row);
      }
      return remove ? null : transitionId;
    },
    onSuccess: (edgeId) => onSave(source.id, edgeId),
    onSettled: () => onBusy(false),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (
      save.isPending ||
      !name.trim() ||
      (creating ? !newName.trim() : !target)
    )
      return;
    if (
      invalidated.length &&
      !window.confirm(
        `現在のイベント ${invalidated.length}件から遷移の参照を解除します。処理ステップは残ります。続けますか？`,
      )
    )
      return;
    save.mutate(false);
  };
  return (
    <form className="space-y-3 text-sm" onSubmit={submit}>
      <div className="rounded bg-muted/50 px-2.5 py-2 text-xs wrap-anywhere">
        <p className="text-muted-foreground">遷移元</p>
        <strong>{base.row.title}</strong>
        {target && !replaceTarget && (
          <div className="mt-1 flex items-start gap-1.5">
            <ArrowRightIcon className="mt-0.5 size-3 shrink-0" />
            <span>{targetLabel}</span>
            {existing && (
              <button
                className="ml-auto shrink-0 text-primary underline"
                type="button"
                onClick={() => setReplaceTarget(true)}
              >
                変更
              </button>
            )}
          </div>
        )}
      </div>
      {replaceTarget &&
        (creating ? (
          <Field>
            <FieldLabel htmlFor="diagram-new-target">
              仮登録する画面名
            </FieldLabel>
            <Input
              id="diagram-new-target"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              maxLength={200}
              required
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCreating(false)}
            >
              既存画面を探す
            </Button>
          </Field>
        ) : (
          <Field>
            <FieldLabel htmlFor="diagram-target-search">遷移先</FieldLabel>
            <Input
              id="diagram-target-search"
              aria-label="遷移先を検索"
              autoFocus
              placeholder="既存・仮画面を検索"
              value={targetSearch}
              onChange={(event) => setTargetSearch(event.target.value)}
              maxLength={200}
            />
            <select
              aria-label="遷移先を選択"
              className={formSelect}
              value={target ?? ""}
              onChange={(event) => {
                setTarget(Number(event.target.value) || undefined);
                if (event.target.value) setReplaceTarget(false);
              }}
            >
              <option value="">画面を選択</option>
              {[...options.values()].map((item) => (
                <option key={item.id} value={item.id}>
                  {specificationCode(item)} {item.title}
                </option>
              ))}
            </select>
            {results.isError && <FormApiError error={results.error} />}
            {canCreate && !existing && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="self-start"
                onClick={() => {
                  setCreating(true);
                  setNewName(targetSearch);
                }}
              >
                <PlusIcon />
                接続先を仮登録
              </Button>
            )}
          </Field>
        ))}
      <Field>
        <FieldLabel htmlFor="diagram-transition-name">操作名</FieldLabel>
        <Input
          id="diagram-transition-name"
          autoFocus={!replaceTarget}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="例：詳細を開く"
          maxLength={200}
          required
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="diagram-transition-mode">遷移方式</FieldLabel>
        <select
          id="diagram-transition-mode"
          className={formSelect}
          value={mode}
          onChange={(event) =>
            setMode(event.target.value as ScreenTransition["mode"])
          }
        >
          {Object.entries(transitionModes).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <details className="space-y-2 border-t pt-2">
        <summary className="cursor-pointer text-xs font-medium">
          詳細設定
        </summary>
        <label className="grid gap-1 text-xs">
          発火イベント
          <select
            className={formSelect}
            value={event}
            onChange={(change) => setEvent(change.target.value)}
          >
            <option value="">未確定</option>
            <option value="new">イベントを新規作成</option>
            {base.content.actions?.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name || "名称未設定"}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs">
          発火条件
          <Input
            value={trigger}
            maxLength={200}
            onChange={(event) => setTrigger(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-xs">
          遷移条件
          <Input
            value={condition}
            maxLength={3000}
            onChange={(event) => setCondition(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-xs">
          パラメータ
          <Input
            value={parameters}
            maxLength={3000}
            onChange={(event) => setParameters(event.target.value)}
          />
        </label>
      </details>
      {source.version !== base.row.version && (
        <p role="status" className="text-xs">
          別の変更が保存されています。入力を確認してから編集を開き直してください。
        </p>
      )}
      <FormApiError error={save.error} />
      <div className="flex flex-wrap justify-end gap-1">
        {existing && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mr-auto text-destructive"
            disabled={save.isPending}
            onClick={() => {
              const count =
                base.content.actions?.filter((item) =>
                  item.steps?.some(
                    (step) => step.transition_id === transitionId,
                  ),
                ).length ?? 0;
              if (
                window.confirm(
                  `「${existing.name || "この遷移"}」を削除しますか？${count ? `イベント ${count}件の参照を解除し、処理ステップは保持します。` : ""}`,
                )
              )
                save.mutate(true);
            }}
          >
            削除
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={save.isPending}
          onClick={onCancel}
        >
          取消
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={
            save.isPending ||
            !name.trim() ||
            (creating ? !newName.trim() : !target)
          }
        >
          {existing ? "変更を保存" : "接続を作成"}
        </Button>
      </div>
    </form>
  );
}

export function TransitionList({
  edges,
  nodes,
  visible,
  selected,
  projectWide,
  onProjectWide,
  onSelect,
  onClose,
  onAdd,
  truncated,
}: {
  edges: DesignEdge[];
  nodes: Map<number, DesignNode>;
  visible: (edge: DesignEdge) => string | undefined;
  selected?: string;
  projectWide?: boolean;
  onProjectWide?: (value: boolean) => void;
  onSelect: (edge: DesignEdge, origin?: HTMLElement) => void;
  onClose: () => void;
  onAdd?: () => void;
  truncated?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [visibility, setVisibility] = useState("all");
  const [common, setCommon] = useState("all");
  const term = query.trim().toLowerCase();
  const rows = edges.filter(
    (edge) =>
      (visibility === "all" ||
        Boolean(visible(edge)) === (visibility === "hidden")) &&
      (common === "all" || Boolean(edge.common) === (common === "common")) &&
      (!term ||
        [
          edge.name,
          edge.id,
          screenName(nodes, edge.source_id),
          screenName(nodes, edge.target_id),
          ...[nodes.get(edge.source_id), nodes.get(edge.target_id)].map(
            (item) => item && specificationCode(item),
          ),
        ].some((value) => value?.toLowerCase().includes(term))),
  );
  return (
    <section
      aria-label="遷移一覧"
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden border-t bg-background"
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-1 px-3 py-1.5">
        <h2 className="text-sm font-semibold">
          遷移一覧{" "}
          <span className="ml-1 text-xs font-normal text-muted-foreground">
            {rows.length}件
          </span>
        </h2>
        <div className="flex flex-wrap items-center gap-1">
          {onProjectWide && (
            <select
              aria-label="遷移一覧の範囲"
              className="h-8 max-w-40 rounded border bg-background px-2 text-xs"
              value={projectWide ? "project" : "view"}
              onChange={(event) =>
                onProjectWide(event.target.value === "project")
              }
            >
              <option value="view">現在の図</option>
              <option value="project">プロジェクト全体</option>
            </select>
          )}
          {onAdd && (
            <Button size="sm" variant="outline" onClick={onAdd}>
              <PlusIcon />
              遷移を追加
            </Button>
          )}
          <DiagramAction label="遷移一覧を閉じる" onClick={onClose}>
            <XIcon />
          </DiagramAction>
        </div>
      </header>
      <div className="flex shrink-0 flex-wrap gap-1.5 border-b px-3 pb-2">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-8 min-w-28 flex-1"
          placeholder="画面名・ID・操作名を検索"
          aria-label="遷移を検索"
        />
        <select
          aria-label="図での表示"
          value={visibility}
          onChange={(event) => setVisibility(event.target.value)}
          className="h-8 rounded border bg-background text-xs"
        >
          <option value="all">表示・非表示</option>
          <option value="visible">表示中</option>
          <option value="hidden">非表示</option>
        </select>
        <select
          aria-label="共通遷移の絞り込み"
          value={common}
          onChange={(event) => setCommon(event.target.value)}
          className="h-8 rounded border bg-background text-xs"
        >
          <option value="all">すべての方式</option>
          <option value="common">共通遷移</option>
          <option value="normal">個別遷移</option>
        </select>
      </div>
      {truncated && (
        <p className="px-3 py-1 text-xs text-muted-foreground">
          読み込み上限に達しました。機能別または画面別の図で絞り込めます。
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
        <table className="w-full min-w-[32rem] table-fixed text-start text-xs">
          <thead className="sticky top-0 z-[1] border-b bg-muted text-left text-muted-foreground">
            <tr>
              {["遷移元", "遷移先", "操作名", "方式", "状態"].map(
                (value, index) => (
                  <th
                    key={value}
                    scope="col"
                    className={cn(
                      "px-2 py-1.5 font-medium",
                      index >= 3 && "w-[19%]",
                    )}
                  >
                    {value}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((edge) => {
              const key = transitionKey(edge),
                reason = visible(edge);
              return (
                <tr
                  key={key}
                  className={cn(
                    "relative cursor-pointer hover:bg-accent",
                    selected === key && "bg-primary/15",
                  )}
                  onClick={(event) =>
                    onSelect(
                      edge,
                      event.currentTarget.querySelector("button") ?? undefined,
                    )
                  }
                >
                  <td className="px-2 py-2 wrap-anywhere">
                    {screenName(nodes, edge.source_id)}
                  </td>
                  <td className="px-2 py-2 wrap-anywhere">
                    {screenName(nodes, edge.target_id)}
                  </td>
                  <td className="px-2 py-2 wrap-anywhere">
                    <button
                      type="button"
                      aria-pressed={selected === key}
                      data-inspector-origin={`list:${key}`}
                      className="text-start font-medium hover:underline focus-visible:outline-ring"
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect(edge, event.currentTarget);
                      }}
                    >
                      {transitionName(edge)}
                    </button>
                  </td>
                  <td className="px-2 py-2">{modeName(edge)}</td>
                  <td className="px-2 py-2">
                    {edge.event_pending ? "イベント未確定" : "定義済み"}
                    {reason && (
                      <span className="block text-muted-foreground">
                        {reason}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && (
          <p className="px-3 py-4 text-sm text-muted-foreground">
            一致する遷移はありません。
          </p>
        )}
      </div>
    </section>
  );
}

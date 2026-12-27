"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ConflictResolutionDialog } from "@/components/shared/dialogs/conflict-resolution-dialog";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import {
  MutationFeedback,
  mutationFailure,
} from "@/components/shared/forms/mutation-feedback";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { getConflictCurrent, getConflictFields } from "@/lib/api/conflict";
import { ApiError } from "@/lib/api/error";
import type {
  EffortMetric,
  EffortSummary,
  EffortTotals,
  PhaseRead,
  PhaseUpdate,
} from "@/lib/api/generated/model";
import {
  createPhaseProjectsProjectIdPhasesPost,
  updatePhaseProjectsProjectIdPhasesPhaseIdPatch,
  useListPhasesProjectsProjectIdPhasesGet,
  useEffortSummaryProjectsProjectIdTasksEffortSummaryGet,
} from "@/lib/api/generated/tasks/tasks";
import { invalidateTaskProjectSurfaces } from "../../lib/task-cache";
import { formatEffortAmount, formatEffortMetric } from "../../lib/task-effort";
import { getTaskStatusLabel } from "../../constants/task-options";
import { TaskUserSelectField } from "../forms/task-user-select-field";
import { useTaskUserMap } from "../../hooks/use-task-user-map";
import { usePhaseResultCheck } from "../../hooks/use-phase-result-check";
import {
  usePhaseRecoveryJournal,
  type PhaseRecoveryJournal,
} from "../../hooks/use-phase-recovery-journal";
import type {
  PhaseEditorRecovery,
  PhaseEditorValues,
  PhaseIdentity,
} from "../../lib/phase-action-recovery";
import { PhaseRecoveryList } from "./phase-recovery-list";

type PhaseValues = PhaseEditorValues;
const phaseValues = (phase: PhaseIdentity | null): PhaseValues => ({
  name: phase?.name ?? "",
  sortOrder: String(phase?.sort_order ?? 0),
  archived: phase?.archived_at ? "true" : "false",
});

export function TaskPhaseDialog({ projectId }: { projectId: number }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline">
          工程・工数
        </Button>
      </DialogTrigger>
      <DialogContent className="min-w-0 max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>工程・工数</DialogTitle>
          <DialogDescription>
            プロジェクト全体の見積・実績を集計します。
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <>
            <ProjectEffortSummary projectId={projectId} />
            <PhaseManagement projectId={projectId} />
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PhaseManagement({ projectId }: { projectId: number }) {
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<{
    phase: (PhaseIdentity & { task_count?: number }) | null;
    action: "edit" | "archive" | "restore";
    restored?: PhaseEditorRecovery;
  } | null>(null);
  const phases = useListPhasesProjectsProjectIdPhasesGet(
    projectId,
    { page, page_size: 20, include_archived: true },
    { query: { retry: false } },
  );
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const canManage = currentProjectRole?.role?.key === "project_admin";
  const journal = usePhaseRecoveryJournal(projectId, canManage);
  const recoverable = journal.entries.filter(
    (entry) =>
      entry.phaseId !== (editor ? (editor.phase?.id ?? null) : undefined),
  );
  const editorTrigger = useRef<HTMLButtonElement | null>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PhaseRecoveryList
        entries={recoverable.filter((entry) => entry.kind === "editor")}
        onResume={(entry, trigger) => {
          if (entry.kind !== "editor") return;
          editorTrigger.current = trigger;
          setEditor({
            phase: entry.previous,
            action: entry.action,
            restored: entry,
          });
        }}
      />
      {recoverable.some(({ kind }) => kind !== "editor") && (
        <Link
          className="text-sm underline"
          href={`/projects/joined/${projectId}/planning?planningView=phases`}
        >
          工程管理で未確定の保存結果を確認
        </Link>
      )}
      {phases.error ? (
        <DataLoadError
          error={phases.error}
          resourceName="工程"
          isRetrying={phases.isFetching}
          onRetry={() => void phases.refetch()}
        />
      ) : null}
      {phases.isPending ? <p role="status">工程を取得しています。</p> : null}
      <div className="flex items-center justify-between gap-2">
        <h3 ref={listHeading} tabIndex={-1} className="font-medium">
          工程一覧
        </h3>
        {canManage ? (
          <Button
            type="button"
            disabled={journal.entries.some(({ phaseId }) => phaseId === null)}
            onClick={(event) => {
              editorTrigger.current = event.currentTarget;
              setEditor({ phase: null, action: "edit" });
            }}
          >
            工程を追加
          </Button>
        ) : null}
      </div>
      <ul className="flex flex-col gap-3">
        {phases.data?.items.map((phase) => (
          <li
            key={phase.id}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              {phase.name}
              {phase.archived_at ? "（アーカイブ済み）" : ""}・
              {phase.task_count}件
            </span>
            {canManage ? (
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`${phase.name}を編集`}
                  disabled={journal.entries.some(
                    ({ phaseId }) => phaseId === phase.id,
                  )}
                  onClick={(event) => {
                    editorTrigger.current = event.currentTarget;
                    setEditor({ phase, action: "edit" });
                  }}
                >
                  編集
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`${phase.name}を${phase.archived_at ? "復元" : "アーカイブ"}`}
                  disabled={journal.entries.some(
                    ({ phaseId }) => phaseId === phase.id,
                  )}
                  onClick={(event) => {
                    editorTrigger.current = event.currentTarget;
                    setEditor({
                      phase,
                      action: phase.archived_at ? "restore" : "archive",
                    });
                  }}
                >
                  {phase.archived_at ? "復元" : "アーカイブ"}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {phases.data?.total === 0 ? <p>工程はまだありません。</p> : null}
      {phases.data && phases.data.total > 20 ? (
        <DataPagination
          page={page}
          pageSize={20}
          total={phases.data.total}
          currentCount={phases.data.items.length}
          onPageChange={setPage}
        />
      ) : null}
      {editor && canManage ? (
        <PhaseEditor
          key={
            editor.restored?.id ??
            `${editor.action}:${editor.phase?.id ?? "new"}`
          }
          projectId={projectId}
          phase={editor.phase}
          action={editor.action}
          journal={journal}
          restored={editor.restored}
          onClose={() => setEditor(null)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const trigger = editorTrigger.current;
            (trigger?.isConnected ? trigger : listHeading.current)?.focus();
          }}
        />
      ) : null}
    </div>
  );
}

export function ProjectEffortSummary({
  projectId,
  showHours = false,
  onOpenGanttForAssignee,
}: {
  projectId: number;
  showHours?: boolean;
  onOpenGanttForAssignee?: (assigneeId: number) => void;
}) {
  const [assigneeId, setAssigneeId] = useState("");
  const { getTaskUserLabel } = useTaskUserMap(projectId);
  const summary = useEffortSummaryProjectsProjectIdTasksEffortSummaryGet(
    projectId,
    assigneeId ? { assignee_id: Number(assigneeId) } : undefined,
    { query: { retry: false } },
  );
  return (
    <>
      <TaskUserSelectField
        projectId={projectId}
        label="担当者で集計を絞る"
        value={assigneeId}
        placeholder="すべての担当者"
        onChange={setAssigneeId}
      />
      <ProjectEffortResult
        query={summary}
        showHours={showHours}
        getTaskUserLabel={getTaskUserLabel}
        onOpenGanttForAssignee={onOpenGanttForAssignee}
      />
    </>
  );
}

function ProjectEffortResult({
  query: summary,
  showHours,
  getTaskUserLabel,
  onOpenGanttForAssignee,
}: {
  showHours: boolean;
  getTaskUserLabel: (id: number) => string;
  onOpenGanttForAssignee?: (assigneeId: number) => void;
  query: ReturnType<
    typeof useEffortSummaryProjectsProjectIdTasksEffortSummaryGet<EffortSummary>
  >;
}) {
  if (summary.error) {
    return (
      <DataLoadError
        error={summary.error}
        resourceName="工数集計"
        isRetrying={summary.isFetching}
        onRetry={() => void summary.refetch()}
      />
    );
  }
  if (!summary.data) return <p role="status">工数集計を取得しています。</p>;
  const { totals, groups, status_groups, assignee_groups } = summary.data;
  return (
    <>
      {summary.isFetching ? (
        <p role="status">工数集計を更新しています。</p>
      ) : null}
      <dl
        className={`grid gap-3 sm:grid-cols-2 ${showHours ? "lg:grid-cols-4" : ""}`}
      >
        <EffortTotal
          label="見積"
          metric={totals.estimated}
          showHours={showHours}
        />
        {showHours && (
          <EffortTotal label="計画工数" metric={totals.planned} showHours />
        )}
        <EffortTotal
          label="実績"
          metric={totals.actual}
          showHours={showHours}
        />
        {showHours && (
          <EffortTotal label="残工数" metric={totals.remaining} showHours />
        )}
      </dl>
      {totals.task_count ? (
        <>
          {showHours && assignee_groups?.length ? (
            <section aria-label="担当者別の負荷" className="space-y-2">
              <h3 className="font-medium">担当者別の負荷</h3>
              <p className="text-xs text-muted-foreground">
                残工数は完了・中止を除いた入力済みの工数を集計します。
              </p>
              <EffortBreakdown
                showHours
                showActions={Boolean(onOpenGanttForAssignee)}
                rows={assignee_groups.map(
                  ({ assignee_id, totals: assigneeTotals }) => {
                    const label =
                      assignee_id == null
                        ? "担当なし"
                        : getTaskUserLabel(assignee_id);
                    return {
                      id: String(assignee_id ?? "unassigned"),
                      label,
                      totals: assigneeTotals,
                      action:
                        assignee_id != null && onOpenGanttForAssignee ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`${label}のガントを表示`}
                            onClick={() => onOpenGanttForAssignee(assignee_id)}
                          >
                            ガントで確認
                          </Button>
                        ) : null,
                    };
                  },
                )}
              />
            </section>
          ) : null}
          <details className="min-w-0">
            <summary className="cursor-pointer py-2 text-sm font-medium">
              工程別の内訳
            </summary>
            <EffortBreakdown
              showHours={showHours}
              rows={groups.map((group) => ({
                label: group.phase
                  ? `${group.phase.name}${group.phase.archived_at ? "（アーカイブ済み）" : ""}`
                  : group.kind === "shared"
                    ? "共通作業"
                    : "未分類",
                id: `${group.kind}:${group.phase?.id ?? "none"}`,
                totals: group.totals,
              }))}
            />
          </details>
          <details className="min-w-0">
            <summary className="cursor-pointer py-2 text-sm font-medium">
              状態別の内訳
            </summary>
            <EffortBreakdown
              showHours={showHours}
              rows={status_groups.map((group) => ({
                label: getTaskStatusLabel(group.status),
                id: group.status,
                totals: group.totals,
              }))}
            />
          </details>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          集計対象のタスクはありません。
        </p>
      )}
    </>
  );
}

function EffortTotal({
  label,
  metric,
  showHours,
}: {
  label: string;
  metric?: EffortMetric;
  showHours: boolean;
}) {
  return (
    <div className="rounded-lg border p-3">
      <dt className="text-sm font-medium">
        {label}
        {metric && !metric.complete ? "（確認済み小計）" : ""}
      </dt>
      <dd className="text-lg font-semibold tabular-nums">
        {metric ? formatEffortAmount(metric.minutes ?? 0, showHours) : "未取得"}
      </dd>
      {metric && !metric.complete ? (
        <dd className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
          {metric.missing_count ? (
            <span>未入力 {metric.missing_count}件</span>
          ) : null}
          {metric.unreviewed_count ? (
            <span>未確認 {metric.unreviewed_count}件</span>
          ) : null}
        </dd>
      ) : null}
    </div>
  );
}

function EffortBreakdown({
  rows,
  showHours,
  showActions = false,
}: {
  rows: {
    id: string;
    label: string;
    totals: EffortTotals;
    action?: ReactNode;
  }[];
  showHours: boolean;
  showActions?: boolean;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">区分</TableHead>
          <TableHead scope="col">件数</TableHead>
          <TableHead scope="col">見積</TableHead>
          {showHours && <TableHead scope="col">計画</TableHead>}
          <TableHead scope="col">実績</TableHead>
          {showHours && <TableHead scope="col">残工数</TableHead>}
          {showHours && <TableHead scope="col">差（実績−計画）</TableHead>}
          {showActions && <TableHead scope="col">日程</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ id, label, totals, action }) => {
          const difference =
            totals.actual?.complete && totals.planned?.complete
              ? (totals.actual.minutes ?? 0) - (totals.planned.minutes ?? 0)
              : null;
          return (
            <TableRow key={id}>
              <TableCell>{label}</TableCell>
              <TableCell className="tabular-nums">
                {totals.task_count}
              </TableCell>
              <TableCell>
                {formatEffortMetric(totals.estimated, showHours)}
              </TableCell>
              {showHours && (
                <TableCell>
                  {formatEffortMetric(totals.planned, showHours)}
                </TableCell>
              )}
              <TableCell>
                {formatEffortMetric(totals.actual, showHours)}
              </TableCell>
              {showHours && (
                <TableCell>
                  {formatEffortMetric(totals.remaining, showHours)}
                </TableCell>
              )}
              {showHours && (
                <TableCell className="tabular-nums">
                  {difference === null
                    ? "—"
                    : `${difference > 0 ? "+" : ""}${formatEffortAmount(difference, showHours)}`}
                </TableCell>
              )}
              {showActions && <TableCell>{action}</TableCell>}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

export function PhaseEditor({
  projectId,
  phase,
  action,
  journal,
  restored,
  onClose,
  onCreated,
  onCloseAutoFocus,
}: {
  projectId: number;
  phase: (PhaseIdentity & { task_count?: number }) | null;
  action: "edit" | "archive" | "restore";
  journal: PhaseRecoveryJournal;
  restored?: PhaseEditorRecovery;
  onClose: () => void;
  onCreated?: (phase: PhaseRead) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const [values, setValues] = useState<PhaseValues>(
    () =>
      restored?.requested ?? {
        ...phaseValues(phase),
        ...(action !== "edit"
          ? { archived: action === "archive" ? "true" : "false" }
          : {}),
      },
  );
  const [error, setError] = useState<Error | null>(null);
  const [pending, setPending] = useState(false);
  const [baseline, setBaseline] = useState<PhaseIdentity | null>(
    restored ? restored.previous : phase,
  );
  const [attempt, setAttempt] = useState<
    | {
        baseline: PhaseIdentity | null;
        next: PhaseValues;
      }
    | undefined
  >(
    () => restored && { baseline: restored.previous, next: restored.requested },
  );
  const entryId = useRef(restored?.id);
  const [awaitingCheck, setAwaitingCheck] = useState(Boolean(restored));
  const [current, setCurrent] = useState<PhaseRead | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [retryReady, setRetryReady] = useState(false);
  const client = useQueryClient();
  const cancelButton = useRef<HTMLButtonElement>(null);
  const verifyButton = useRef<HTMLButtonElement>(null);
  const writeLock = useRef(false);
  const result = usePhaseResultCheck(projectId);
  const unknown =
    awaitingCheck || Boolean(error && mutationFailure(error) === "unknown");
  const forbidden =
    error instanceof ApiError && [401, 403].includes(error.status);
  const busy = pending || result.checking;

  function clearEntry() {
    if (entryId.current) journal.clear(entryId.current);
    entryId.current = undefined;
  }

  async function finish(created?: PhaseRead) {
    await invalidateTaskProjectSurfaces(client, projectId);
    clearEntry();
    if (created) onCreated?.(created);
    if (action === "archive") toast.success("工程のアーカイブを確認しました。");
    if (action === "restore") toast.success("工程の復元を確認しました。");
    onClose();
  }

  const save = async (
    next: PhaseValues,
    previous: PhaseIdentity | null = baseline,
  ) => {
    if (writeLock.current || result.checking || unknown || forbidden) return;
    writeLock.current = true;
    setPending(true);
    setError(null);
    setRetryReady(false);
    setAttempt({ baseline: previous, next });
    try {
      const id = crypto.randomUUID();
      entryId.current = id;
      journal.store({
        kind: "editor",
        id,
        phaseId: previous?.id ?? null,
        label: previous?.name ?? next.name,
        action,
        previous,
        requested: next,
      });
      let created: PhaseRead | undefined;
      if (previous) {
        const original = phaseValues(previous);
        const data: PhaseUpdate = { version: previous.version };
        if (next.name !== original.name) data.name = next.name.trim();
        if (next.sortOrder !== original.sortOrder)
          data.sort_order = Number(next.sortOrder);
        if (next.archived !== original.archived)
          data.archived = next.archived === "true";
        await updatePhaseProjectsProjectIdPhasesPhaseIdPatch(
          projectId,
          previous.id,
          data,
        );
      } else
        created = await createPhaseProjectsProjectIdPhasesPost(projectId, {
          name: next.name.trim(),
          sort_order: Number(next.sortOrder),
        });
      await finish(created);
    } catch (error) {
      setError(error as Error);
      const latest = getConflictCurrent<PhaseRead>(error);
      if (!latest && mutationFailure(error) !== "unknown") clearEntry();
      setCurrent(latest);
      setReviewOpen(Boolean(latest));
    } finally {
      writeLock.current = false;
      setPending(false);
    }
  };

  async function reconcile(phases: PhaseRead[]) {
    if (!attempt) return;
    const previous = attempt.baseline;
    const requested = {
      ...attempt.next,
      name: attempt.next.name.trim(),
      sortOrder: String(Number(attempt.next.sortOrder)),
    };
    if (!previous) {
      const latest = phases.find(({ name }) => name === requested.name);
      if (latest && phaseValues(latest).sortOrder === requested.sortOrder)
        return finish(latest);
      setAwaitingCheck(false);
      setError(null);
      setRetryReady(true);
      return;
    }
    const latest = phases.find(({ id }) => id === previous.id);
    if (!latest || latest.version < previous.version)
      throw new Error("工程を確認できませんでした。");
    const original = phaseValues(previous);
    const actual = phaseValues(latest);
    const keys = (Object.keys(original) as (keyof PhaseValues)[]).filter(
      (key) => original[key] !== requested[key],
    );
    if (keys.every((key) => actual[key] === requested[key])) return finish();
    setAwaitingCheck(false);
    setError(null);
    if (
      getConflictFields({ original, local: requested, current: actual }).length
    ) {
      setCurrent(latest);
      setReviewOpen(true);
    } else {
      setBaseline(latest);
      setValues({
        ...actual,
        ...Object.fromEntries(keys.map((key) => [key, requested[key]])),
      });
      setRetryReady(true);
    }
  }

  const baselineValues = phaseValues(baseline);
  const changed = {
    ...phaseValues(current),
    ...Object.fromEntries(
      (Object.keys(values) as (keyof PhaseValues)[])
        .filter((key) => values[key] !== baselineValues[key])
        .map((key) => [key, values[key]]),
    ),
  };
  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => !open && !busy && !unknown && onClose()}
      >
        <DialogContent
          onOpenAutoFocus={(event) => {
            if (unknown) {
              event.preventDefault();
              verifyButton.current?.focus();
              return;
            }
            if (action === "edit") return;
            event.preventDefault();
            cancelButton.current?.focus();
          }}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <DialogHeader>
            <DialogTitle>
              {action === "archive"
                ? "工程をアーカイブ"
                : action === "restore"
                  ? "工程を復元"
                  : phase
                    ? "工程を編集"
                    : "工程を追加"}
            </DialogTitle>
            <DialogDescription>
              {unknown
                ? "前回の操作結果を確認してから、次の変更を行います。"
                : action === "archive"
                  ? `${phase?.task_count ?? 0}件のタスクの所属・工数・日程・履歴を保持します。新しい割当候補から外し、集計には含めます。`
                  : "工程の表示順はタスクの依存や日程を変更しません。同じ名称はアーカイブ済み工程も含めて重複できません。"}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!current) void save(values);
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="phase-name">工程名</FieldLabel>
                <Input
                  id="phase-name"
                  value={values.name}
                  maxLength={100}
                  required
                  disabled={
                    action !== "edit" ||
                    busy ||
                    unknown ||
                    forbidden ||
                    Boolean(current)
                  }
                  onChange={(event) =>
                    setValues((value) => ({
                      ...value,
                      name: event.target.value,
                    }))
                  }
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="phase-sort">表示順</FieldLabel>
                <Input
                  id="phase-sort"
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={values.sortOrder}
                  disabled={
                    action !== "edit" ||
                    busy ||
                    unknown ||
                    forbidden ||
                    Boolean(current)
                  }
                  onChange={(event) =>
                    setValues((value) => ({
                      ...value,
                      sortOrder: event.target.value,
                    }))
                  }
                />
              </Field>
              <MutationFeedback
                state={
                  busy
                    ? "pending"
                    : unknown
                      ? "unknown"
                      : current
                        ? "conflict"
                        : forbidden
                          ? "readonly"
                          : retryReady
                            ? "dirty"
                            : "idle"
                }
                label={
                  result.checking
                    ? "現在の状態を確認中…"
                    : retryReady && !busy && !unknown
                      ? "現在の状態を確認しました。内容を確認して再試行してください。"
                      : undefined
                }
              />
              {unknown && result.failed && (
                <p role="alert" className="text-sm text-destructive">
                  現在の状態を確認できませんでした。入力を保持しています。
                </p>
              )}
              {!unknown && <FormApiError error={error} />}
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  ref={cancelButton}
                  type="button"
                  variant="outline"
                  disabled={busy || unknown}
                  onClick={onClose}
                >
                  キャンセル
                </Button>
                {unknown && (
                  <Button
                    ref={verifyButton}
                    type="button"
                    variant="outline"
                    disabled={result.checking}
                    onClick={() => void result.checkAll(reconcile)}
                  >
                    保存結果を確認
                  </Button>
                )}
                {current && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setReviewOpen(true)}
                  >
                    最新の内容と比較
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={
                    busy ||
                    unknown ||
                    forbidden ||
                    Boolean(current) ||
                    !values.name.trim() ||
                    values.sortOrder === ""
                  }
                >
                  {pending
                    ? "保存中…"
                    : action === "archive"
                      ? "アーカイブする"
                      : action === "restore"
                        ? "復元する"
                        : "保存する"}
                </Button>
              </div>
            </FieldGroup>
          </form>
        </DialogContent>
      </Dialog>
      {current && reviewOpen ? (
        <ConflictResolutionDialog
          open
          fields={getConflictFields({
            original: phaseValues(baseline),
            local: values,
            current: phaseValues(current),
          })}
          localValues={changed}
          currentValues={phaseValues(current)}
          fieldLabels={{
            name: "工程名",
            sortOrder: "表示順",
            archived: "アーカイブ状態",
          }}
          isPending={pending}
          submitLabel="入力に反映"
          description="項目ごとに反映する内容を選び、保存前に確認します。"
          onOpenChange={setReviewOpen}
          onResolve={(resolved) => {
            setBaseline(current);
            setValues(resolved);
            setCurrent(null);
            setReviewOpen(false);
            setError(null);
            setRetryReady(true);
          }}
        />
      ) : null}
    </>
  );
}

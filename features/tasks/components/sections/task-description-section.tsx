"use client";

import { useMemo, useRef, useState } from "react";
import { MarkdownPreview } from "@/components/shared/forms/markdown-textarea";
import {
  MutationFeedback,
  mutationFailure,
} from "@/components/shared/forms/mutation-feedback";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { ApiError } from "@/lib/api/error";
import type { TaskRead } from "@/lib/api/generated/model";
import { getDraftSession, isCurrentDraftSession } from "@/lib/demo/session";
import { createDraftScope } from "@/lib/draft/draft-key";
import {
  readStoredDraft,
  removeStoredDraft,
  writeStoredDraft,
} from "@/lib/draft/draft-storage";
import { setMarkdownTaskChecked } from "@/lib/markdown-task-list";
import { useUpdateTask } from "../../hooks/use-update-task";
import { TaskEditableSection } from "../forms/task-editable-section";

type ChecklistChange = {
  id: string;
  version: number;
  original: string;
  description: string;
  offset: number;
};

type ChecklistState =
  | { status: "idle" | "saved" | "confirmed" | "forbidden" }
  | {
      status: "pending" | "unknown" | "error" | "retry";
      change: ChecklistChange;
    }
  | { status: "conflict"; change: ChecklistChange; latest?: string };

function isChecklistChange(change: ChecklistChange) {
  return (
    typeof change.id === "string" &&
    Number.isSafeInteger(change.version) &&
    change.version > 0 &&
    typeof change.description === "string" &&
    typeof change.original === "string" &&
    change.description !== change.original &&
    change.description ===
      setMarkdownTaskChecked(
        change.original,
        change.offset,
        change.description[change.offset] === "x",
      )
  );
}

const checklistFeedback = {
  idle: { state: "idle" },
  pending: { state: "pending", label: "チェックを保存中…" },
  saved: { state: "success", label: "チェックを保存しました" },
  confirmed: { state: "success", label: "チェックは保存済みです" },
  unknown: { state: "unknown", label: "チェックの保存結果を確認してください" },
  error: { state: "error", label: "チェックを保存できませんでした" },
  retry: { state: "dirty", label: "チェックはまだ保存されていません" },
  conflict: { state: "conflict", label: "説明に別の更新があります" },
  forbidden: { state: "error", label: "チェックを保存する権限がありません" },
} as const;

export function TaskDescriptionSection({
  task,
  canUpdate,
}: {
  task: TaskRead;
  canUpdate: boolean;
}) {
  const { user } = useAuth();
  const userId = user?.id;
  const session = userId ? getDraftSession(userId) : null;
  const scope = createDraftScope(
    "tasks",
    "checklist",
    "update",
    task.project_id,
    task.id,
  );
  const owner = `${session}:${scope}`;
  const restored = useMemo(() => {
    if (!canUpdate) return null;
    try {
      const change = readStoredDraft<ChecklistChange>(
        userId,
        scope,
        1,
        session,
      )?.values;
      return change && isChecklistChange(change) ? change : null;
    } catch {
      return null;
    }
  }, [canUpdate, userId, scope, session]);
  const [local, setLocal] = useState<{
    owner: string;
    state: ChecklistState;
  }>();
  const [checking, setChecking] = useState(false);
  const [verificationFailed, setVerificationFailed] = useState(false);
  const [storageFailed, setStorageFailed] = useState(false);
  const inFlight = useRef(false);
  const section = useRef<HTMLElement>(null);
  const { updateTaskDescription, reconcileTaskDescription } = useUpdateTask(
    task.project_id,
    task.id,
    { notify: false },
  );
  const state: ChecklistState =
    local?.owner === owner
      ? local.state
      : restored
        ? { status: "unknown", change: restored }
        : { status: "idle" };
  const change = canUpdate && "change" in state ? state.change : null;
  const description = task.description ?? "";
  const active = () =>
    Boolean(userId && isCurrentDraftSession(userId, session));
  const transition = (next: ChecklistState) => {
    if (active()) setLocal({ owner, state: next });
  };

  const finish = (
    finished: ChecklistChange,
    next: "idle" | "saved" | "confirmed" | "forbidden",
    focusOffset?: number,
  ) => {
    if (!active()) return;
    try {
      if (
        readStoredDraft<ChecklistChange>(userId, scope, 1, session)?.values
          ?.id === finished.id
      ) {
        removeStoredDraft(userId, scope, session);
      }
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
    transition({ status: next });
    if (focusOffset !== undefined) {
      requestAnimationFrame(() => {
        const panel = section.current;
        if (
          panel &&
          panel.ownerDocument.activeElement === panel.ownerDocument.body
        ) {
          panel
            .querySelector<HTMLInputElement>(
              `[data-task-offset="${focusOffset}"]`,
            )
            ?.focus({ preventScroll: true });
        }
      });
    }
  };

  async function saveChecklist(attempt: ChecklistChange, restoreFocus = false) {
    if (!canUpdate || inFlight.current || !active()) return;
    inFlight.current = true;
    setVerificationFailed(false);
    transition({ status: "pending", change: attempt });
    try {
      writeStoredDraft(userId, scope, attempt, 1, session);
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
    try {
      await updateTaskDescription(attempt.description, attempt.version);
      finish(attempt, "saved", restoreFocus ? attempt.offset : undefined);
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 401 || error.status === 403)
      ) {
        finish(attempt, "forbidden");
      } else {
        const failure = mutationFailure(error);
        transition({
          status:
            failure === "error" || failure === "conflict" ? failure : "unknown",
          change: attempt,
        });
      }
    } finally {
      inFlight.current = false;
    }
  }

  const onToggle = (next: string) => {
    if (change || state.status === "forbidden" || next === description) return;
    let offset = 0;
    while (offset < description.length && description[offset] === next[offset])
      offset++;
    const attempt = {
      id: crypto.randomUUID(),
      version: task.version,
      original: description,
      description: next,
      offset,
    };
    if (isChecklistChange(attempt)) void saveChecklist(attempt);
  };

  const confirm = async () => {
    if (!change || inFlight.current || !active()) return;
    inFlight.current = true;
    setChecking(true);
    setVerificationFailed(false);
    try {
      const { latest, reflected } = await reconcileTaskDescription(
        change.description,
        change.version,
      );
      if (!active()) return;
      const current = latest.description ?? "";
      if (reflected) finish(change, "confirmed", change.offset);
      else if (current === change.original)
        transition({
          status: "retry",
          change: { ...change, version: latest.version },
        });
      else transition({ status: "conflict", change, latest: current });
    } catch {
      if (active()) setVerificationFailed(true);
    } finally {
      inFlight.current = false;
      setChecking(false);
    }
  };

  const latest = state.status === "conflict" ? state.latest : undefined;

  return (
    <section ref={section} className="min-w-0 space-y-2">
      <TaskEditableSection
        task={task}
        section="description"
        heading="説明"
        label="説明を編集"
        canUpdate={canUpdate}
        headingEditDisabled={Boolean(change) || state.status === "forbidden"}
      >
        <MarkdownPreview
          value={change?.description ?? description}
          onChange={canUpdate ? onToggle : undefined}
          taskListBusy={Boolean(change) || state.status === "forbidden"}
          emptyMessage="説明はありません。"
          className="min-h-0 min-w-0 rounded-none border-0 bg-transparent p-0"
        />
        {latest !== undefined && change && (
          <section
            aria-label="チェックの変更と最新の説明"
            className="space-y-2 rounded-md border p-3"
          >
            <p className="text-sm">
              最新の説明で、変更したい項目を確認してください。
            </p>
            <MarkdownPreview
              value={latest}
              inert
              emptyMessage="最新の説明はありません。"
              className="min-h-0 break-words"
            />
          </section>
        )}
        <div
          className={
            canUpdate && state.status !== "idle"
              ? "flex flex-wrap items-center gap-2"
              : "sr-only"
          }
        >
          <MutationFeedback
            {...checklistFeedback[canUpdate ? state.status : "idle"]}
          />
          {change &&
            state.status !== "pending" &&
            (latest !== undefined ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => finish(change, "idle")}
              >
                最新の説明を表示
              </Button>
            ) : state.status === "retry" ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void saveChecklist(change, true)}
                >
                  チェックを再試行
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => finish(change, "idle", change.offset)}
                >
                  変更を取り消す
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={checking}
                onClick={() => void confirm()}
              >
                {checking ? "確認中…" : "保存結果を確認"}
              </Button>
            ))}
        </div>
        {verificationFailed && change && (
          <p role="alert" className="text-sm text-destructive">
            現在の説明を確認できませんでした。変更は保持しています。
          </p>
        )}
        {storageFailed && change && (
          <p role="alert" className="text-sm text-destructive">
            端末に変更を保持できませんでした。照合が終わるまでこの画面を開いてください。
          </p>
        )}
      </TaskEditableSection>
    </section>
  );
}

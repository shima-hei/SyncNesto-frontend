"use client";

import { useRef, useState } from "react";

import { useInspectorFormState } from "@/components/shared/detail/inspector-form-guard";
import { UserDisplay } from "@/components/shared/display/user-avatar";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import {
  MarkdownPreview,
  MarkdownTextarea,
} from "@/components/shared/forms/markdown-textarea";
import { SaveStatus } from "@/components/shared/forms/save-status";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { isVersionConflictError } from "@/lib/api/conflict";
import {
  answerQaItemProjectsProjectIdQaItemsQaIdAnswerPost as answerQaItem,
  updateQaItemProjectsProjectIdQaItemsQaIdPatch as updateQaItem,
} from "@/lib/api/generated/qa/qa";
import type { QaItemRead } from "@/lib/api/generated/model";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { formatDateTime } from "@/lib/format/date";
import { pendingBodyImages } from "@/lib/markdown-body-images";

import { PENDING_IMAGE_MESSAGE } from "../../lib/qa";

// 回答待ちでは回答者（未割り当てなら社内メンバー）が回答し、確認待ちでは回答者が修正できる。
export function QaAnswerSection({
  projectId,
  item,
  canWrite,
  userId,
  onSaved,
}: {
  projectId: number;
  item: QaItemRead;
  canWrite: boolean;
  userId?: number;
  onSaved: (item?: QaItemRead) => Promise<void>;
}) {
  const isAnswerer = item.answerer?.id === userId;
  const canAnswer =
    canWrite &&
    item.status === "awaiting_answer" &&
    (isAnswerer || item.answerer === null);
  const canRevise =
    canWrite && item.status === "awaiting_confirmation" && isAnswerer;
  const [revising, setRevising] = useState(false);
  const refocusRevise = useRef(false);
  const editing = canAnswer || (canRevise && revising);

  return (
    <section
      aria-labelledby="qa-answer"
      className="grid grid-cols-1 gap-3 border-t pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="qa-answer" className="text-base font-semibold">
          回答
        </h2>
        {canRevise && !revising ? (
          <Button
            ref={(node) => {
              if (!node || !refocusRevise.current) return;
              refocusRevise.current = false;
              node.focus();
            }}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRevising(true)}
          >
            回答を修正
          </Button>
        ) : null}
      </div>
      {item.answered_by && !editing ? (
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <UserDisplay name={item.answered_by.name} />
          <span className="tabular-nums">
            {formatDateTime(item.answered_at)}
          </span>
        </p>
      ) : null}
      {editing ? (
        <QaAnswerForm
          key={`${item.status}-${revising}`}
          projectId={projectId}
          item={item}
          revise={item.status === "awaiting_confirmation"}
          onCancel={
            revising
              ? () => {
                  refocusRevise.current = true;
                  setRevising(false);
                }
              : undefined
          }
          onSaved={async (saved) => {
            setRevising(false);
            await onSaved(saved);
          }}
          onStale={() => onSaved()}
        />
      ) : item.answer?.trim() ? (
        <MarkdownPreview value={item.answer} className="min-h-0" />
      ) : (
        <p className="text-sm text-muted-foreground">
          {item.status === "awaiting_answer"
            ? item.answerer
              ? `${item.answerer.name}さんの回答を待っています。`
              : "回答者が割り当てられていません。"
            : "回答はありません。"}
        </p>
      )}
    </section>
  );
}

function QaAnswerForm({
  projectId,
  item,
  revise,
  onCancel,
  onSaved,
  onStale,
}: {
  projectId: number;
  item: QaItemRead;
  revise: boolean;
  onCancel?: () => void;
  onSaved: (item: QaItemRead) => Promise<void>;
  onStale: () => Promise<void>;
}) {
  const initial = item.answer ?? "";
  const [answer, setAnswer] = useState(initial);
  const [invalid, setInvalid] = useState<string | null>(null);
  // 画像の添付は社内ユーザーだけ（APIでも拒否する）。
  const internal = useAuth().user?.user_type === "internal";
  const [pending, setPending] = useState(false);
  const [state, setState] = useState<"conflict" | "unknown" | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const inFlight = useRef(false);
  const dirty = answer !== initial;
  useInspectorFormState(dirty, pending);

  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (inFlight.current) return;
        const found = !answer.trim()
          ? "回答を入力してください"
          : pendingBodyImages(answer).length
            ? PENDING_IMAGE_MESSAGE
            : null;
        setInvalid(found);
        if (found) return;
        inFlight.current = true;
        setPending(true);
        setError(null);
        setState(null);
        try {
          const saved = revise
            ? await updateQaItem(projectId, item.id, {
                version: item.version,
                answer,
              })
            : await answerQaItem(projectId, item.id, {
                version: item.version,
                answer,
              });
          await onSaved(saved);
        } catch (caught) {
          // 入力は残し、最新の状態を読み直す。
          if (isVersionConflictError(caught)) {
            setState("conflict");
            await onStale();
          } else if (mutationFailure(caught) === "unknown") {
            setState("unknown");
          } else {
            setError(
              caught instanceof Error ? caught : new Error(String(caught)),
            );
          }
        } finally {
          inFlight.current = false;
          setPending(false);
        }
      }}
    >
      <MarkdownTextarea
        id={`qa-answer-${item.id}`}
        value={answer}
        disabled={pending}
        placeholder="回答を入力します"
        images={internal ? { projectId, kind: "qa" } : undefined}
        onChange={(value) => {
          setAnswer(value);
          setInvalid(null);
        }}
      />
      {invalid ? (
        <p role="alert" className="text-sm text-destructive">
          {invalid}
        </p>
      ) : null}
      {state === "conflict" ? (
        <p role="alert" className="text-sm text-[var(--status-warning-fg)]">
          ほかの人がこのQ&Aを更新しました。最新の内容を確認してから、もう一度送信してください。入力した回答は残しています。
        </p>
      ) : null}
      <FormApiError error={error} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {revise || dirty || pending || error || state ? (
          <SaveStatus
            saving={pending}
            dirty={dirty}
            failed={Boolean(error)}
            conflict={state === "conflict"}
            unknown={
              state === "unknown"
                ? "送信できたか確認できませんでした。最新の内容を確認してください。"
                : undefined
            }
          />
        ) : null}
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={onCancel}
          >
            キャンセル
          </Button>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner data-icon="inline-start" /> : null}
          {revise ? "回答を更新" : "回答する"}
        </Button>
      </div>
    </form>
  );
}

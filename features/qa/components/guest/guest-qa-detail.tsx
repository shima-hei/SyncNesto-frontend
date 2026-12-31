"use client";

import { ArrowLeftIcon, ReplyIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useContext, useId, useRef, useState } from "react";

import { CommentImageGallery } from "@/components/shared/comments/comment-image-gallery";
import { CommentMessage } from "@/components/shared/comments/comment-message";
import { StatusIndicator } from "@/components/shared/display/status-badge";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { FormSubmitButton } from "@/components/shared/forms/form-submit-button";
import { SharedImagePath } from "@/components/shared/forms/markdown-image";
import { MarkdownPreview } from "@/components/shared/forms/markdown-textarea";
import { PageHeader } from "@/components/shared/layout/page-header";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useFreshShared } from "@/features/artifact-publications/hooks/use-fresh-shared";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { isVersionConflictError } from "@/lib/api/conflict";
import {
  acceptSharedQaItemSharedProjectsParticipationIdQaItemsQaIdAcceptPost as acceptItem,
  answerSharedQaItemSharedProjectsParticipationIdQaItemsQaIdAnswerPost as answerItem,
  createSharedQaCommentSharedProjectsParticipationIdQaItemsQaIdCommentsPost as createComment,
  listSharedQaChangeLogsSharedProjectsParticipationIdQaItemsQaIdChangeLogsGet as listChangeLogs,
  listSharedQaCommentsSharedProjectsParticipationIdQaItemsQaIdCommentsGet as listComments,
  readSharedQaItemSharedProjectsParticipationIdQaItemsQaIdGet as readItem,
  returnSharedQaItemSharedProjectsParticipationIdQaItemsQaIdReturnPost as returnItem,
  withdrawSharedQaItemSharedProjectsParticipationIdQaItemsQaIdWithdrawPost as withdrawItem,
} from "@/lib/api/generated/shared-qa/shared-qa";
import type { QaCommentRead, QaItemRead } from "@/lib/api/generated/model";
import { formatDate, formatDateTime } from "@/lib/format/date";

import {
  QA_STATUS_LABELS,
  QA_STATUS_TONES,
  guestQaListHref,
} from "../../lib/qa";
import {
  QaActionDialog,
  type QaActionRequest,
} from "../sections/qa-action-dialog";
import { QaHistoryItem } from "../sections/qa-activity";

const CONFLICT_MESSAGE =
  "ほかの人が先に更新しました。最新の内容を表示しています。必要なら操作し直してください。";

// 招待ゲストのQ&A詳細。顧客向けの内容だけが返る。社内の関連項目は扱わない。
export function GuestQaDetail({
  participationId,
  qaId,
}: {
  participationId: string;
  qaId: number;
}) {
  const { user } = useAuth();
  const root = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [action, setAction] = useState<QaActionRequest | null>(null);
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [item, comments, logs] = await Promise.all([
        readItem(participationId, qaId, { signal }),
        listComments(participationId, qaId, { signal }),
        listChangeLogs(participationId, qaId, { signal }),
      ]);
      return { item, comments: comments.items, logs: logs.items };
    },
    [participationId, qaId],
  );
  const mask = useCallback((hidden: boolean) => {
    if (root.current) root.current.hidden = hidden;
  }, []);
  const { value, error, refresh } = useFreshShared(
    JSON.stringify(["guest-qa-item", participationId, qaId]),
    load,
    mask,
  );
  // 競合したら最新を読み直し、入力欄は呼び出し元に残す。
  const run = async (operation: () => Promise<unknown>) => {
    setNotice(null);
    try {
      await operation();
    } catch (caught) {
      if (isVersionConflictError(caught)) {
        setNotice(CONFLICT_MESSAGE);
        await refresh();
      }
      throw caught;
    }
    await refresh();
  };
  const item = value?.item;
  const isAsker = item?.asker?.id === user?.id;
  const isAnswerer = item?.answerer?.id === user?.id;
  // 質問・回答・顧客向けコメントに載っている画像だけを返す共有用の取得先。
  const imagePath = `/shared/projects/${participationId}/qa-items/${qaId}/images`;
  return (
    <SharedImagePath.Provider value={imagePath}>
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={guestQaListHref(participationId)} prefetch={false}>
          <ArrowLeftIcon data-icon="inline-start" />
          Q&A一覧へ戻る
        </Link>
      </Button>
      <div ref={root} className="grid min-w-0 grid-cols-1 gap-6">
        {error ? (
          <DataLoadError
            error={error}
            resourceName="Q&A"
            onRetry={() => void refresh()}
          />
        ) : !value || !item ? (
          <Skeleton className="h-64" />
        ) : (
          <>
            <PageHeader
              title={item.title}
              metadata={
                <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                  <span className="font-mono">{item.qa_code}</span>
                  <StatusIndicator tone={QA_STATUS_TONES[item.status]}>
                    {QA_STATUS_LABELS[item.status]}
                  </StatusIndicator>
                </div>
              }
              actions={
                isAsker ? (
                  <GuestAskerActions
                    item={item}
                    onAction={(request) =>
                      setAction({
                        ...request,
                        run: (text) => run(() => request.run(text)),
                      })
                    }
                    participationId={participationId}
                  />
                ) : null
              }
            />
            {notice ? (
              <p role="status" className="text-sm text-warning-foreground">
                {notice}
              </p>
            ) : null}
            <dl className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
              <Attribute label="質問者" value={item.asker?.name ?? "—"} />
              <Attribute label="回答者" value={item.answerer?.name ?? "未定"} />
              <Attribute
                label="回答希望日"
                value={
                  item.due_date
                    ? `${formatDate(item.due_date)}${item.is_overdue ? "（期限超過）" : ""}`
                    : "指定なし"
                }
              />
              <Attribute label="登録" value={formatDateTime(item.created_at)} />
            </dl>
            <section
              aria-labelledby="guest-qa-question"
              className="grid grid-cols-1 gap-2"
            >
              <h2 id="guest-qa-question" className="text-base font-semibold">
                質問
              </h2>
              <MarkdownPreview
                value={item.question}
                emptyMessage="質問内容はありません。"
                liveLinks={false}
                className="min-h-0"
              />
            </section>
            <section
              aria-labelledby="guest-qa-answer"
              className="grid grid-cols-1 gap-2"
            >
              <h2 id="guest-qa-answer" className="text-base font-semibold">
                回答
              </h2>
              {item.answer ? (
                <>
                  <MarkdownPreview
                    value={item.answer}
                    liveLinks={false}
                    className="min-h-0"
                  />
                  {item.answered_at ? (
                    <p className="text-xs text-muted-foreground">
                      {item.answered_by?.name ?? "回答者"}・
                      {formatDateTime(item.answered_at)}
                    </p>
                  ) : null}
                </>
              ) : item.status === "awaiting_answer" && !isAnswerer ? (
                <p className="text-sm text-muted-foreground">
                  {item.answerer
                    ? "回答をお待ちください。"
                    : "担当者が回答者を決めています。"}
                </p>
              ) : null}
              {item.status === "awaiting_answer" && isAnswerer ? (
                <GuestAnswerForm
                  key={item.version}
                  previous={item.answer}
                  onSubmit={(answer) =>
                    run(() =>
                      answerItem(participationId, qaId, {
                        version: item.version,
                        answer,
                      }),
                    )
                  }
                />
              ) : null}
            </section>
            <GuestQaComments
              comments={value.comments}
              open={item.status !== "withdrawn"}
              onSubmit={(body, parent) =>
                run(() =>
                  createComment(participationId, qaId, {
                    body,
                    parent_comment_id: parent,
                  }),
                )
              }
            />
            <section aria-labelledby="guest-qa-history" className="grid gap-2">
              <h2 id="guest-qa-history" className="text-base font-semibold">
                履歴
              </h2>
              {value.logs.length ? (
                <ol className="grid gap-1">
                  {value.logs.map((log) => (
                    <QaHistoryItem key={log.id} log={log} />
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">
                  履歴はありません。
                </p>
              )}
            </section>
          </>
        )}
      </div>
      <QaActionDialog request={action} onClose={() => setAction(null)} />
    </SharedImagePath.Provider>
  );
}

function Attribute({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="[overflow-wrap:anywhere]">{value}</dd>
    </div>
  );
}

function GuestAskerActions({
  item,
  participationId,
  onAction,
}: {
  item: QaItemRead;
  participationId: string;
  onAction: (request: QaActionRequest) => void;
}) {
  const open =
    item.status === "awaiting_answer" ||
    item.status === "awaiting_confirmation";
  if (!open) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {item.status === "awaiting_confirmation" ? (
        <>
          <Button
            onClick={() =>
              onAction({
                title: "回答を了承する",
                description: "この質問を解決済みにします。",
                label: "ひとこと",
                submitLabel: "了承する",
                required: false,
                run: (text) =>
                  acceptItem(participationId, item.id, {
                    version: item.version,
                    reason: text || null,
                  }),
              })
            }
          >
            了承する
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              onAction({
                title: "差し戻す・追加で質問する",
                description:
                  "回答者に確認し直してもらいます。内容はコメントとして残ります。",
                label: "差し戻す理由・追加の質問",
                submitLabel: "差し戻す",
                required: true,
                run: (text) =>
                  returnItem(participationId, item.id, {
                    version: item.version,
                    comment: text,
                  }),
              })
            }
          >
            差し戻す
          </Button>
        </>
      ) : null}
      <Button
        variant="ghost"
        onClick={() =>
          onAction({
            title: "質問を取り下げる",
            description: "回答が不要になった質問を取り下げます。",
            label: "取り下げる理由",
            submitLabel: "取り下げる",
            required: true,
            run: (text) =>
              withdrawItem(participationId, item.id, {
                version: item.version,
                reason: text,
              }),
          })
        }
      >
        取り下げる
      </Button>
    </div>
  );
}

function GuestAnswerForm({
  previous,
  onSubmit,
}: {
  previous?: string | null;
  onSubmit: (answer: string) => Promise<void>;
}) {
  const id = useId();
  const [answer, setAnswer] = useState(previous ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  return (
    <form
      className="grid min-w-0 grid-cols-1 gap-3 rounded-md border p-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending || !answer.trim()) return;
        setPending(true);
        setError(null);
        try {
          await onSubmit(answer.trim());
        } catch (caught) {
          setError(
            caught instanceof Error ? caught : new Error(String(caught)),
          );
        } finally {
          setPending(false);
        }
      }}
    >
      <Field>
        <FieldLabel htmlFor={id}>あなたの回答</FieldLabel>
        <Textarea
          id={id}
          rows={5}
          maxLength={20000}
          value={answer}
          onChange={(event) => setAnswer(event.target.value)}
        />
      </Field>
      <FormApiError error={error} />
      <div>
        <FormSubmitButton isPending={pending} disabled={!answer.trim()}>
          回答する
        </FormSubmitButton>
      </div>
    </form>
  );
}

function GuestQaComments({
  comments,
  open,
  onSubmit,
}: {
  comments: QaCommentRead[];
  open: boolean;
  onSubmit: (body: string, parent: number | null) => Promise<void>;
}) {
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const roots = comments.filter((comment) => !comment.parent_comment_id);
  const replies = (id: number) =>
    comments.filter((comment) => comment.parent_comment_id === id);
  return (
    <section
      aria-labelledby="guest-qa-comments"
      className="grid grid-cols-1 gap-3"
    >
      <h2 id="guest-qa-comments" className="text-base font-semibold">
        コメント
      </h2>
      {roots.length ? (
        <ul className="grid grid-cols-1 gap-4">
          {roots.map((comment) => (
            <li key={comment.id} className="grid grid-cols-1 gap-2">
              <GuestComment comment={comment} />
              <ul className="grid grid-cols-1 gap-2 ps-8">
                {replies(comment.id).map((reply) => (
                  <li key={reply.id}>
                    <GuestComment comment={reply} reply />
                  </li>
                ))}
              </ul>
              {open ? (
                replyTo === comment.id ? (
                  <div className="ps-8">
                    <GuestCommentForm
                      label="返信"
                      submitLabel="返信する"
                      onCancel={() => setReplyTo(null)}
                      onSubmit={async (body) => {
                        await onSubmit(body, comment.id);
                        setReplyTo(null);
                      }}
                    />
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ms-8 w-fit"
                    onClick={() => setReplyTo(comment.id)}
                  >
                    <ReplyIcon data-icon="inline-start" />
                    返信
                  </Button>
                )
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">コメントはありません。</p>
      )}
      {open ? (
        <GuestCommentForm
          label="コメント"
          submitLabel="コメントする"
          onSubmit={(body) => onSubmit(body, null)}
        />
      ) : null}
    </section>
  );
}

function GuestComment({
  comment,
  reply,
}: {
  comment: QaCommentRead;
  reply?: boolean;
}) {
  const imagePath = useContext(SharedImagePath);
  return (
    <CommentMessage
      author={comment.created_by?.name}
      createdAt={comment.created_at}
      reply={reply}
    >
      <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">
        {comment.body}
      </p>
      <CommentImageGallery
        images={comment.images}
        imagePath={(image) => `${imagePath}/${image}`}
      />
    </CommentMessage>
  );
}

function GuestCommentForm({
  label,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  label: string;
  submitLabel: string;
  onSubmit: (body: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const id = useId();
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  return (
    <form
      className="grid gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending || !body.trim()) return;
        setPending(true);
        setError(null);
        try {
          await onSubmit(body.trim());
          setBody("");
        } catch (caught) {
          setError(
            caught instanceof Error ? caught : new Error(String(caught)),
          );
        } finally {
          setPending(false);
        }
      }}
    >
      <Field>
        <FieldLabel htmlFor={id} className="sr-only">
          {label}
        </FieldLabel>
        <Textarea
          id={id}
          rows={3}
          maxLength={20000}
          placeholder={`${label}を入力`}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
      </Field>
      <FormApiError error={error} />
      <div className="flex flex-wrap gap-2">
        <FormSubmitButton isPending={pending} disabled={!body.trim()}>
          {submitLabel}
        </FormSubmitButton>
        {onCancel ? (
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={onCancel}
          >
            キャンセル
          </Button>
        ) : null}
      </div>
    </form>
  );
}

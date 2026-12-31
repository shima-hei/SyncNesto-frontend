"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { CommentContent } from "@/components/shared/comments/comment-content";
import { CommentInlineHeader } from "@/components/shared/comments/comment-inline-header";
import { CommentMessage } from "@/components/shared/comments/comment-message";
import {
  CommentMessageMenu,
  CommentThreadActions,
} from "@/components/shared/comments/comment-thread-actions";
import { CommentThreadList } from "@/components/shared/comments/comment-thread-list";
import { ActivityPanel } from "@/components/shared/detail/activity-panel";
import { ActivityTimelineItem } from "@/components/shared/detail/activity-timeline-item";
import { StatusBadge } from "@/components/shared/display/status-badge";
import { ResourceDeleteDialog } from "@/components/shared/dialogs/resource-delete-dialog";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { useAuth } from "@/features/auth/providers/auth-provider";
import {
  createQaCommentProjectsProjectIdQaItemsQaIdCommentsPost as createComment,
  deleteQaCommentProjectsProjectIdQaItemsQaIdCommentsCommentIdDelete as deleteComment,
  listQaChangeLogsProjectsProjectIdQaItemsQaIdChangeLogsGet as listChangeLogs,
  listQaCommentsProjectsProjectIdQaItemsQaIdCommentsGet as listComments,
  updateQaCommentProjectsProjectIdQaItemsQaIdCommentsCommentIdPatch as updateComment,
} from "@/lib/api/generated/qa/qa";
import type {
  QaChangeLogRead,
  QaCommentRead,
  QaItemRead,
  QaItemReadStatus,
} from "@/lib/api/generated/model";
import { formatCommentDate, formatDateTime } from "@/lib/format/date";

import {
  QA_ACTION_LABELS,
  QA_CHANGE_FIELD_LABELS,
  QA_STATUS_LABELS,
} from "../../lib/qa";
import { qaKeys } from "../../lib/qa-keys";
import { QaCommentForm } from "../forms/qa-comment-form";

export function QaActivity({
  projectId,
  item,
  canComment,
}: {
  projectId: number;
  item: QaItemRead;
  canComment: boolean;
}) {
  const [tab, setTab] = useState("all");
  // 保存中は共通部品が競合の確認を出さない。
  const [editPending, setEditPending] = useState(false);
  const [deleting, setDeleting] = useState<QaCommentRead | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const { user } = useAuth();
  const cache = useQueryClient();
  const comments = useQuery({
    queryKey: qaKeys.comments(projectId, item.id),
    queryFn: ({ signal }) => listComments(projectId, item.id, { signal }),
  });
  const history = useQuery({
    queryKey: qaKeys.history(projectId, item.id),
    queryFn: ({ signal }) => listChangeLogs(projectId, item.id, { signal }),
  });
  const refresh = () =>
    Promise.all([
      cache.invalidateQueries({
        queryKey: qaKeys.comments(projectId, item.id),
      }),
      cache.invalidateQueries({ queryKey: qaKeys.history(projectId, item.id) }),
    ]);
  const allowCustomer = item.visibility === "customer";
  // コメントの投稿・削除は履歴にも残るため、コメント以外の履歴だけを並べる。
  const logs = (history.data?.items ?? []).filter(
    (log) => !log.action.startsWith("comment_"),
  );

  const thread = (withHistory: boolean) => (
    <CommentThreadList<QaCommentRead>
      comments={comments.data?.items ?? []}
      isLoading={comments.isPending || (withHistory && history.isPending)}
      canComment={canComment}
      editPending={editPending}
      emptyMessage={
        withHistory ? "アクティビティはありません。" : "コメントはありません。"
      }
      getCommentId={(comment) => comment.id}
      getParentCommentId={(comment) => comment.parent_comment_id}
      canEditComment={(comment) => comment.created_by?.id === user?.id}
      timeline={
        withHistory
          ? {
              dateOfComment: (comment) => comment.created_at,
              entries: logs.map((log) => ({
                key: `log-${log.id}`,
                date: log.created_at,
                node: <QaHistoryItem key={`log-${log.id}`} log={log} />,
              })),
            }
          : undefined
      }
      renderCommentBody={({ comment, onEdit, onReply }) => {
        const mine = comment.created_by?.id === user?.id;
        return (
          <CommentMessage
            author={comment.created_by?.name ?? "投稿者不明"}
            createdAt={comment.created_at}
            images={comment.images}
            reply={Boolean(comment.parent_comment_id)}
            menu={
              canComment && mine ? (
                <CommentMessageMenu
                  onEdit={() => onEdit(comment)}
                  onDelete={() => setDeleting(comment)}
                />
              ) : null
            }
          >
            {allowCustomer ? (
              <StatusBadge
                tone={comment.audience === "customer" ? "info" : "neutral"}
                className="w-fit"
              >
                {comment.audience === "customer" ? "顧客向け" : "社内向け"}
              </StatusBadge>
            ) : null}
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm">
              <CommentContent body={comment.body} mentions={comment.mentions} />
            </p>
            {canComment && !comment.parent_comment_id ? (
              <CommentThreadActions
                comment={comment}
                isResolved={false}
                isStatePending={false}
                canResolve={false}
                onReply={onReply}
                onResolve={() => undefined}
                onReopen={() => undefined}
              />
            ) : null}
          </CommentMessage>
        );
      }}
      renderEditForm={({ comment, editVersion, onClose }) => (
        <>
          <CommentInlineHeader label="コメント編集" onClose={onClose} />
          <QaCommentForm
            projectId={projectId}
            allowCustomer={allowCustomer}
            fixedAudience
            allowImages={false}
            initial={{
              body: comment.body,
              mentions: comment.mentions,
              audience: comment.audience,
            }}
            submitLabel="コメント更新"
            onSubmit={async (values) => {
              // 編集開始時の版で送り、他の人の更新を上書きしない。
              setEditPending(true);
              try {
                await updateComment(projectId, item.id, comment.id, {
                  version: editVersion,
                  body: values.body,
                  mentions: values.mentions,
                });
                await refresh();
              } finally {
                setEditPending(false);
              }
            }}
            onSuccess={onClose}
          />
        </>
      )}
      renderReplyForm={({ comment, onClose }) => (
        <>
          <CommentInlineHeader
            label={
              comment.audience === "customer"
                ? "顧客向けに返信"
                : "社内向けに返信"
            }
            onClose={onClose}
          />
          <QaCommentForm
            projectId={projectId}
            allowCustomer={allowCustomer}
            fixedAudience
            initial={{ audience: comment.audience }}
            submitLabel="返信"
            onSubmit={async (values, imageIds) => {
              await createComment(projectId, item.id, {
                body: values.body,
                image_ids: imageIds,
                mentions: values.mentions,
                parent_comment_id: comment.id,
              });
              await refresh();
            }}
            onSuccess={onClose}
          />
        </>
      )}
    />
  );

  const error = comments.error ?? history.error;
  return (
    <>
      <ActivityPanel
        id="qa-activity"
        value={tab}
        onValueChange={setTab}
        combined={thread(true)}
        comments={thread(false)}
        history={
          logs.length ? (
            <ol className="grid">
              {[...logs].reverse().map((log) => (
                <QaHistoryItem key={log.id} log={log} />
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">
              {history.isPending
                ? "読み込み中です。"
                : "変更履歴はありません。"}
            </p>
          )
        }
      />
      {error ? (
        <DataLoadError
          error={error}
          resourceName="アクティビティ"
          isRetrying={comments.isFetching || history.isFetching}
          onRetry={() => void refresh()}
        />
      ) : null}
      {canComment ? (
        <QaCommentForm
          projectId={projectId}
          allowCustomer={allowCustomer}
          onSubmit={async (values, imageIds) => {
            await createComment(projectId, item.id, {
              body: values.body,
              image_ids: imageIds,
              mentions: values.mentions,
              audience: values.audience,
            });
            await refresh();
          }}
        />
      ) : null}
      <ResourceDeleteDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        resourceName="コメント"
        description="コメントを削除します。返信は残ります。"
        isPending={deletePending}
        onConfirm={async () => {
          if (!deleting) return;
          setDeletePending(true);
          try {
            await deleteComment(projectId, item.id, deleting.id, {
              version: deleting.version,
            });
            setDeleting(null);
            await refresh();
          } finally {
            setDeletePending(false);
          }
        }}
      />
    </>
  );
}

const ID_FIELDS = new Set([
  "answerer_id",
  "category_id",
  "requirement_document_id",
]);

function statusOf(value: unknown): string | null {
  const raw =
    typeof value === "object" && value !== null && "status" in value
      ? (value as { status: unknown }).status
      : value;
  return typeof raw === "string" && Object.hasOwn(QA_STATUS_LABELS, raw)
    ? QA_STATUS_LABELS[raw as QaItemReadStatus]
    : null;
}

function display(field: string | null, value: unknown) {
  if (value === null || value === undefined || value === "") return "（なし）";
  if (field === "visibility")
    return value === "customer" ? "顧客公開" : "社内限定";
  if (field === "blocks_approval") return value ? "必要" : "不要";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

// 状態は前→後を一行で、回答など長い値は開いて前後を確認できる。
export function QaHistoryItem({ log }: { log: QaChangeLogRead }) {
  const field = log.field_name;
  const fieldLabel = field ? (QA_CHANGE_FIELD_LABELS[field] ?? field) : null;
  const action = QA_ACTION_LABELS[log.action] ?? log.action;
  const status =
    field === "status"
      ? `${statusOf(log.old_value) ?? "—"} → ${statusOf(log.new_value) ?? "—"}`
      : null;
  const label =
    log.action === "updated" && fieldLabel ? `${fieldLabel}を変更` : action;
  const showValues =
    field !== null && field !== "status" && !ID_FIELDS.has(field);
  return (
    <ActivityTimelineItem
      occurredAt={log.created_at}
      timeLabel={formatCommentDate(log.created_at)}
      actorLabel={log.changed_by?.name ?? "操作者不明"}
      actionLabel={label}
      description={
        <span className="text-muted-foreground">
          {status}
          {log.reason ? `（理由：${log.reason}）` : null}
        </span>
      }
      detailLabel={showValues ? "変更前後を表示" : undefined}
    >
      {showValues ? (
        <dl className="grid gap-2" title={formatDateTime(log.created_at)}>
          <div>
            <dt className="text-muted-foreground">変更前</dt>
            <dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              {display(field, log.old_value)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">変更後</dt>
            <dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              {display(field, log.new_value)}
            </dd>
          </div>
        </dl>
      ) : null}
    </ActivityTimelineItem>
  );
}

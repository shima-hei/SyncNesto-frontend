"use client";

import { useRef, useState } from "react";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/shared/feedback/empty-state";
import { LoadingState } from "@/components/shared/feedback/loading-state";
import { Button } from "@/components/ui/button";

type TimelineEntry = { key: string; date: string; node: ReactNode };
type VersionedComment = { version: number; body: string };

type CommentThreadListProps<TComment> = {
  comments: TComment[];
  isLoading: boolean;
  canComment: boolean;
  editPending: boolean;
  emptyMessage: string;
  getCommentId: (comment: TComment) => number;
  getParentCommentId: (comment: TComment) => number | null | undefined;
  renderCommentBody: (props: CommentBodyRenderProps<TComment>) => ReactNode;
  renderEditForm: (
    props: CommentFormRenderProps<TComment> & {
      editVersion: number;
      conflict: boolean;
    },
  ) => ReactNode;
  renderReplyForm: (props: CommentFormRenderProps<TComment>) => ReactNode;
  canEditComment?: (comment: TComment) => boolean;
  canReplyComment?: (comment: TComment) => boolean;
  loadingFallback?: ReactNode;
  separateReplies?: boolean;
  timeline?: {
    dateOfComment: (comment: TComment) => string;
    entries: TimelineEntry[];
  };
};

type CommentBodyRenderProps<TComment> = {
  comment: TComment;
  onEdit: (comment: TComment) => void;
  onReply: (comment: TComment) => void;
};

type CommentFormRenderProps<TComment> = {
  comment: TComment;
  onClose: () => void;
};

function CommentThreadItem<TComment extends VersionedComment>({
  comment,
  indented,
  canEdit,
  canReply,
  editPending,
  renderCommentBody,
  renderEditForm,
  renderReplyForm,
  children,
}: Pick<
  CommentThreadListProps<TComment>,
  "renderCommentBody" | "renderEditForm" | "renderReplyForm"
> & {
  comment: TComment;
  indented: boolean;
  canEdit: boolean;
  canReply: boolean;
  editPending: boolean;
  children?: ReactNode;
}) {
  // 編集開始時の本文と下書きのキーは、一覧の再取得でも変更しない。
  const [edit, setEdit] = useState<{
    initial: TComment;
    base: TComment;
  } | null>(null);
  const [reply, setReply] = useState(false);
  const editor = useRef<HTMLDivElement>(null);
  const conflict = !!edit && edit.base.version !== comment.version;
  return (
    <li
      className={
        indented
          ? "ms-4 flex min-w-0 flex-col gap-2 border-s ps-2 py-2.5"
          : "flex min-w-0 flex-col gap-2 py-2.5"
      }
    >
      {renderCommentBody({
        comment,
        onEdit: () =>
          setEdit((current) => current ?? { initial: comment, base: comment }),
        onReply: () => setReply(true),
      })}
      {canEdit && edit && (
        <div className="ms-8 min-w-0" ref={editor}>
          {conflict && !editPending && (
            <div className="mb-2 space-y-2 rounded-md border bg-muted/40 p-2 text-sm">
              <p role="alert" className="font-medium">
                編集中にコメントが更新されました。
              </p>
              <dl className="space-y-1 text-xs">
                <dt className="text-muted-foreground">
                  編集元 · v{edit.base.version}
                </dt>
                <dd className="max-h-32 overflow-auto whitespace-pre-wrap wrap-anywhere">
                  {edit.base.body}
                </dd>
                <dt className="text-muted-foreground">
                  最新 · v{comment.version}
                </dt>
                <dd className="max-h-32 overflow-auto whitespace-pre-wrap wrap-anywhere">
                  {comment.body}
                </dd>
              </dl>
              <p className="text-xs">
                下の入力と見比べてください。編集を続けてから保存すると、最新の本文を置き換えます。
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-auto max-w-full whitespace-normal"
                disabled={comment.version < edit.base.version}
                onClick={() => {
                  setEdit({ initial: edit.initial, base: comment });
                  editor.current?.querySelector("textarea")?.focus();
                }}
              >
                入力を残して編集を続ける
              </Button>
            </div>
          )}
          {renderEditForm({
            comment: edit.initial,
            editVersion: edit.base.version,
            conflict,
            onClose: () => setEdit(null),
          })}
        </div>
      )}
      {canReply && reply && (
        <div className="ms-8 min-w-0">
          {renderReplyForm({ comment, onClose: () => setReply(false) })}
        </div>
      )}
      {children}
    </li>
  );
}

export function CommentThreadList<TComment extends VersionedComment>({
  comments,
  isLoading,
  canComment,
  editPending,
  emptyMessage,
  getCommentId,
  getParentCommentId,
  renderCommentBody,
  renderEditForm,
  renderReplyForm,
  canEditComment,
  canReplyComment,
  loadingFallback,
  separateReplies = false,
  timeline,
}: CommentThreadListProps<TComment>) {
  const byParent = new Map<number | null, TComment[]>();
  const ids = new Set(comments.map(getCommentId));
  for (const comment of comments) {
    const parent = getParentCommentId(comment);
    const parentId = parent != null && ids.has(parent) ? parent : null;
    const siblings = byParent.get(parentId) ?? [];
    siblings.push(comment);
    byParent.set(parentId, siblings);
  }
  const roots = byParent.get(null) ?? [];

  if (isLoading) return loadingFallback ?? <LoadingState />;
  if (!roots.length && !timeline?.entries.length)
    return <EmptyState message={emptyMessage} />;

  const renderItem = (comment: TComment, replies?: ReactNode): ReactNode => {
    const id = getCommentId(comment);
    return (
      <CommentThreadItem
        key={id}
        comment={comment}
        indented={
          separateReplies && !timeline && getParentCommentId(comment) != null
        }
        canEdit={canComment && (canEditComment?.(comment) ?? true)}
        editPending={editPending}
        canReply={canComment && (canReplyComment?.(comment) ?? true)}
        renderCommentBody={renderCommentBody}
        renderEditForm={renderEditForm}
        renderReplyForm={renderReplyForm}
      >
        {replies}
      </CommentThreadItem>
    );
  };

  function getReplies(root: TComment) {
    const replies = [...(byParent.get(getCommentId(root)) ?? [])];
    for (let index = 0; index < replies.length; index++) {
      replies.push(...(byParent.get(getCommentId(replies[index])) ?? []));
    }
    return replies;
  }

  function renderThread(root: TComment) {
    const replies = getReplies(root);
    return renderItem(
      root,
      replies.length ? (
        <ul
          role="list"
          aria-label={`${replies.length}件の返信`}
          className="mb-2 ms-4 min-w-0 border-s border-border/60 ps-2"
        >
          {replies.map((reply) => renderItem(reply))}
        </ul>
      ) : null,
    );
  }

  const entries = timeline
    ? [
        ...timeline.entries.map(({ key, date, node }) => ({
          key,
          date,
          node,
        })),
        ...(separateReplies ? comments : roots).map((root) => ({
          key: `comment-${getCommentId(root)}`,
          date: timeline.dateOfComment(root),
          node: separateReplies ? renderItem(root) : renderThread(root),
        })),
      ].sort(
        (left, right) =>
          Date.parse(right.date) - Date.parse(left.date) ||
          left.key.localeCompare(right.key),
      )
    : undefined;

  return (
    <ul
      role="list"
      aria-label={timeline ? "アクティビティのタイムライン" : undefined}
      className="min-w-0 divide-y divide-border/60"
    >
      {entries
        ? entries.map(({ node }) => node)
        : separateReplies
          ? roots
              .flatMap((root) => [root, ...getReplies(root)])
              .map((comment) => renderItem(comment))
          : roots.map(renderThread)}
    </ul>
  );
}

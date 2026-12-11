"use client";

import { useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  CommentComposeTools,
  useCommentComposeMedia,
} from "@/components/shared/comments/comment-compose-media";
import { CommentContent } from "@/components/shared/comments/comment-content";
import { MentionTextarea } from "@/components/shared/comments/mention-textarea";
import { reconcileMentions, type Mention } from "@/lib/comments/mentions";
import {
  CommentMessageMenu,
  CommentThreadActions,
} from "@/components/shared/comments/comment-thread-actions";
import {
  CommentComposer as CommentComposerLayout,
  CommentSubmit,
} from "@/components/shared/comments/comment-composer";
import { CommentMessage } from "@/components/shared/comments/comment-message";
import { CommentThreadList } from "@/components/shared/comments/comment-thread-list";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { useInspectorFormState } from "@/components/shared/detail/inspector-form-guard";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import type { TestDesignCommentRead } from "@/lib/api/generated/model";
import {
  createTestDesignCommentProjectsProjectIdTestDesignsDesignIdCommentsPost as createComment,
  deleteTestDesignCommentProjectsProjectIdTestDesignsDesignIdCommentsCommentIdDelete as deleteComment,
  listTestDesignCommentChangesProjectsProjectIdTestDesignsDesignIdCommentsCommentIdChangesGet as listChanges,
  updateTestDesignCommentProjectsProjectIdTestDesignsDesignIdCommentsCommentIdPatch as updateComment,
} from "@/lib/api/generated/test-collaboration/test-collaboration";
import { formatDateTime } from "@/lib/format/date";

import { useConfirmAction } from "../../hooks/use-confirm-action";
import { itemColumns } from "../../lib/design";
import {
  commentScopeKey,
  commentMatchesTarget,
  commentTargetKey as targetKey,
  type DesignCommentTarget,
} from "../../lib/pattern-comments";
import { useDesignComments } from "../../hooks/use-design-comments";

export type { DesignCommentTarget } from "../../lib/pattern-comments";

const itemFieldLabels: Record<string, string> = {
  ...Object.fromEntries(itemColumns),
  pattern_table_id: "パターン",
};

function targetDisplayLabel(
  comment: TestDesignCommentRead,
  customFieldLabels: Record<string, string>,
  itemCodes: Record<string, string>,
) {
  const snapshotLabel = String(comment.target_snapshot.label ?? "コメント対象");
  if (comment.target_type === "design") return "テスト設計書全体";
  if (comment.target_type === "test_item") {
    const code = comment.target_id
      ? (itemCodes[comment.target_id] ?? snapshotLabel)
      : snapshotLabel;
    const fieldLabel = comment.field
      ? (itemFieldLabels[comment.field] ??
        customFieldLabels[comment.field] ??
        (comment.field.startsWith("custom_") ? "削除された列" : "対象セル"))
      : null;
    return fieldLabel ? `${code} · ${fieldLabel}` : code;
  }
  if (comment.field?.startsWith("level:")) return `${snapshotLabel} · 水準`;
  if (comment.field?.startsWith("expected:"))
    return `${snapshotLabel} · 期待値`;
  return snapshotLabel;
}

function CommentComposer({
  projectId,
  initialMentions = [],
  initial = "",
  allowImages = true,
  label,
  onSubmit,
  onClose,
}: {
  projectId: number;
  initialMentions?: Mention[];
  initial?: string;
  allowImages?: boolean;
  label: string;
  onSubmit: (
    body: string,
    mentions: Mention[],
    imageIds: string[],
  ) => Promise<boolean>;
  onClose?: () => void;
}) {
  const bodyId = useId();
  const [body, setBody] = useState(initial);
  const [mentions, setMentions] = useState(initialMentions);
  const media = useCommentComposeMedia(
    projectId,
    allowImages ? "test_design" : undefined,
  );
  useInspectorFormState(
    body !== initial || media.images.length > 0,
    media.sending,
  );
  return (
    <form
      className="flex flex-col gap-2"
      {...media.formEvents}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!body.trim()) return;
        if (await media.send((ids) => onSubmit(body, mentions, ids))) {
          setBody("");
          setMentions([]);
          onClose?.();
        }
      }}
    >
      <CommentComposerLayout>
        <div className="flex flex-col gap-2">
          <MentionTextarea
            id={bodyId}
            projectId={projectId}
            permission="test_plan:read"
            aria-label={label}
            placeholder="コメントを入力…"
            mentions={mentions}
            className="min-h-12 max-h-32 resize-none overflow-y-auto"
            rows={2}
            maxLength={20000}
            disabled={media.sending}
            value={body}
            onChange={(body, mentions) => {
              setBody(body);
              setMentions(mentions);
            }}
          />
          <CommentComposeTools
            media={media}
            body={body}
            editor={() =>
              document.getElementById(bodyId) as HTMLTextAreaElement | null
            }
            onLinkChange={({ value, start, end }) => {
              setMentions((current) =>
                reconcileMentions(body, value, current, { start, end }),
              );
              setBody(value);
            }}
          >
            <CommentSubmit
              pending={media.sending}
              body={body}
              onCancel={onClose}
            >
              {label}
            </CommentSubmit>
          </CommentComposeTools>
        </div>
      </CommentComposerLayout>
    </form>
  );
}

const changeLabels: Record<string, string> = {
  created: "投稿",
  updated: "本文を編集",
  resolved: "解決",
  reopened: "再開",
  deleted: "削除",
};

function CommentHistory({
  projectId,
  designId,
  commentId,
}: {
  projectId: number;
  designId: number;
  commentId: number;
}) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ["test-design-comment-changes", projectId, designId, commentId],
    queryFn: () => listChanges(projectId, designId, commentId),
    enabled: open,
  });
  return (
    <div>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "履歴を閉じる" : "変更履歴"}
      </Button>
      {open && (
        <div className="space-y-2 border-l pl-3 text-xs">
          {query.isLoading && <p>読み込み中…</p>}
          {query.error && <p role="alert">履歴を読み込めませんでした。</p>}
          {query.data?.map((change) => (
            <div key={change.id}>
              <p className="font-medium">
                {changeLabels[change.action] ?? change.action} ·{" "}
                {formatDateTime(change.created_at)}
              </p>
              {change.action === "updated" && (
                <div className="space-y-1 whitespace-pre-wrap break-words">
                  <p>変更前: {String(change.old_value?.body ?? "")}</p>
                  <p>変更後: {String(change.new_value?.body ?? "")}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DesignCommentsPanel({
  projectId,
  designId,
  target,
  targetLabel,
  disabled,
  canComment,
  onSelectTarget,
  customFieldLabels,
  itemCodes,
  scopeTargets,
  resolveTargetLabel,
  compact = false,
}: {
  projectId: number;
  designId: number;
  target: DesignCommentTarget | null;
  targetLabel: string;
  disabled: boolean;
  canComment: boolean;
  onSelectTarget?: (target: DesignCommentTarget, label: string) => void;
  customFieldLabels: Record<string, string>;
  itemCodes: Record<string, string>;
  scopeTargets?: Set<string>;
  resolveTargetLabel?: (target: TestDesignCommentRead) => string | undefined;
  compact?: boolean;
}) {
  const { user } = useAuth();
  const client = useQueryClient();
  const { confirm, confirmDialogProps } = useConfirmAction();
  const key = ["test-design-comments", projectId, designId];
  const [filter, setFilter] = useState<{ key: string; value: string }>({
    key: "",
    value: "selected",
  });
  const [busy, setBusy] = useState(false);
  const query = useDesignComments(projectId, designId);
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const currentTarget: DesignCommentTarget = target ?? {
    target_type: "design",
  };
  const selectedKey = targetKey(currentTarget);
  const mode =
    filter.key === selectedKey
      ? filter.value
      : scopeTargets && currentTarget.target_type === "pattern_table"
        ? "table"
        : "selected";
  const scoped = scopeTargets
    ? (query.data ?? []).filter((comment) =>
        scopeTargets.has(commentScopeKey(comment)),
      )
    : (query.data ?? []);
  const visible =
    mode === "design"
      ? (query.data ?? [])
      : mode === "table"
        ? scoped
        : (query.data ?? []).filter((comment) =>
            commentMatchesTarget(comment, currentTarget),
          );
  const unresolved = visible.filter(
    (comment) => !comment.is_resolved && !comment.deleted_at,
  ).length;

  async function mutate(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      await client.invalidateQueries({ queryKey: key });
      await client.invalidateQueries({
        queryKey: ["test-design-comment-changes", projectId, designId],
      });
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "コメントを更新できませんでした",
      );
      await client.invalidateQueries({ queryKey: key });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const canEdit = (comment: TestDesignCommentRead) =>
    canComment &&
    !comment.deleted_at &&
    (currentProjectRole?.role?.key === "project_admin" ||
      comment.author_id === user?.id);

  return (
    <section
      className={
        compact ? "min-w-0 space-y-3" : "space-y-3 rounded-md border p-3"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">設計コメント · 未解決 {unresolved}件</h3>
        <select
          aria-label="コメントの表示範囲"
          className="max-w-full rounded-md border bg-background px-2 py-1 text-xs"
          value={mode}
          onChange={(event) =>
            setFilter({ key: selectedKey, value: event.target.value })
          }
        >
          <option value="selected">選択対象のみ</option>
          {scopeTargets && <option value="table">このパターン表すべて</option>}
          <option value="design">設計書全体（削除済み対象を含む）</option>
        </select>
      </div>
      <p className="text-xs text-muted-foreground">対象: {targetLabel}</p>
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          コメントを取得できませんでした。
          <Button variant="link" size="sm" onClick={() => void query.refetch()}>
            再試行
          </Button>
        </p>
      )}
      {disabled ? (
        <p className="text-sm text-muted-foreground">
          コメントするには設計書を保存してください。
        </p>
      ) : null}
      {canComment && (
        <div hidden={disabled}>
          <CommentComposer
            projectId={projectId}
            key={selectedKey}
            label="選択した対象にコメント"
            onSubmit={(body, mentions, imageIds) =>
              mutate(() =>
                createComment(projectId, designId, {
                  ...currentTarget,
                  body,
                  mentions,
                  image_ids: imageIds.length ? imageIds : undefined,
                }),
              )
            }
          />
        </div>
      )}
      <CommentThreadList
        key={selectedKey}
        comments={visible}
        isLoading={query.isLoading}
        canComment={canComment && !disabled}
        emptyMessage="コメントはありません。"
        getCommentId={(comment) => comment.id}
        getParentCommentId={(comment) => comment.parent_comment_id}
        canEditComment={canEdit}
        canReplyComment={(comment) => !comment.deleted_at}
        renderCommentBody={({ comment, onEdit, onReply }) => (
          <CommentMessage
            images={comment.images}
            author={comment.author_name}
            avatarUrl={comment.author_avatar_url}
            createdAt={comment.created_at}
            reply={Boolean(comment.parent_comment_id)}
            resolved={comment.is_resolved}
            menu={
              canEdit(comment) && !disabled && !comment.deleted_at ? (
                <CommentMessageMenu
                  onEdit={() => onEdit(comment)}
                  onDelete={() =>
                    confirm({
                      title: "コメントを削除しますか？",
                      description:
                        "返信と変更履歴は保持し、本文を非表示にします。",
                      confirmLabel: "削除",
                      destructive: true,
                      onConfirm: () =>
                        void mutate(() =>
                          deleteComment(projectId, designId, comment.id, {
                            version: comment.version,
                          }),
                        ),
                    })
                  }
                />
              ) : null
            }
          >
            <button
              type="button"
              className="self-start border-s-2 ps-2 text-start text-xs text-muted-foreground hover:underline"
              onClick={() =>
                onSelectTarget?.(
                  {
                    target_type:
                      comment.target_type as DesignCommentTarget["target_type"],
                    target_id: comment.target_id,
                    field: comment.field,
                  },
                  resolveTargetLabel?.(comment) ??
                    targetDisplayLabel(comment, customFieldLabels, itemCodes),
                )
              }
            >
              {resolveTargetLabel?.(comment) ??
                targetDisplayLabel(comment, customFieldLabels, itemCodes)}{" "}
              {comment.target_status === "missing"
                ? "（対象削除済み）"
                : comment.target_status === "changed"
                  ? "（対象に変更あり）"
                  : null}
            </button>
            <p className="whitespace-pre-wrap break-words">
              <CommentContent body={comment.body} mentions={comment.mentions} />
            </p>
            <CommentHistory
              projectId={projectId}
              designId={designId}
              commentId={comment.id}
            />
            {canComment && !disabled && !comment.deleted_at && (
              <CommentThreadActions
                comment={comment}
                isResolved={comment.is_resolved}
                isStatePending={busy}
                canResolve={!comment.parent_comment_id}
                onReply={onReply}
                onResolve={() =>
                  void mutate(() =>
                    updateComment(projectId, designId, comment.id, {
                      version: comment.version,
                      is_resolved: true,
                    }),
                  )
                }
                onReopen={() =>
                  void mutate(() =>
                    updateComment(projectId, designId, comment.id, {
                      version: comment.version,
                      is_resolved: false,
                    }),
                  )
                }
              />
            )}
          </CommentMessage>
        )}
        renderEditForm={({ comment, onClose }) => (
          <CommentComposer
            projectId={projectId}
            allowImages={false}
            initial={comment.body}
            initialMentions={comment.mentions}
            label="コメントを編集"
            onClose={onClose}
            onSubmit={(body, mentions) =>
              mutate(() =>
                updateComment(projectId, designId, comment.id, {
                  version: comment.version,
                  body,
                  mentions,
                }),
              )
            }
          />
        )}
        renderReplyForm={({ comment, onClose }) => (
          <CommentComposer
            projectId={projectId}
            label="返信"
            onClose={onClose}
            onSubmit={(body, mentions, imageIds) =>
              mutate(() =>
                createComment(projectId, designId, {
                  target_type:
                    comment.target_type as DesignCommentTarget["target_type"],
                  target_id: comment.target_id,
                  field: comment.field,
                  parent_comment_id: comment.id,
                  body,
                  mentions,
                  image_ids: imageIds.length ? imageIds : undefined,
                }),
              )
            }
          />
        )}
      />
      <ConfirmDialog {...confirmDialogProps} />
    </section>
  );
}

"use client";

import { useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  CommentComposeTools,
  useCommentComposeMedia,
} from "@/components/shared/comments/comment-compose-media";
import { CommentContent } from "@/components/shared/comments/comment-content";
import { MentionTextarea } from "@/components/shared/comments/mention-textarea";
import { reconcileMentions, type Mention } from "@/lib/comments/mentions";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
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
import { ActivityPanel } from "@/components/shared/detail/activity-panel";
import { ActivityTimelineItem } from "@/components/shared/detail/activity-timeline-item";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { useInspectorFormState } from "@/components/shared/detail/inspector-form-guard";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import type {
  TestDesignCommentActivityRead,
  TestDesignCommentRead,
} from "@/lib/api/generated/model";
import {
  createTestDesignCommentProjectsProjectIdTestDesignsDesignIdCommentsPost as createComment,
  deleteTestDesignCommentProjectsProjectIdTestDesignsDesignIdCommentsCommentIdDelete as deleteComment,
  listTestDesignCommentActivityProjectsProjectIdTestDesignsDesignIdCommentActivityGet as listActivity,
  listTestDesignCommentChangesProjectsProjectIdTestDesignsDesignIdCommentsCommentIdChangesGet as listChanges,
  updateTestDesignCommentProjectsProjectIdTestDesignsDesignIdCommentsCommentIdPatch as updateComment,
} from "@/lib/api/generated/test-collaboration/test-collaboration";
import { formatDateTime } from "@/lib/format/date";

import { useConfirmAction } from "../../hooks/use-confirm-action";
import {
  activityTargets,
  readCommentActivity,
} from "../../lib/comment-activity";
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
  conflict = false,
  initialMentions = [],
  initial = "",
  allowImages = true,
  label,
  submitLabel = label,
  onSubmit,
  onClose,
}: {
  projectId: number;
  initialMentions?: Mention[];
  conflict?: boolean;
  initial?: string;
  allowImages?: boolean;
  label: string;
  submitLabel?: string;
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
        if (conflict || !body.trim()) return;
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
              disabled={conflict}
              pending={media.sending}
              body={body}
              onCancel={onClose}
            >
              {submitLabel}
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

function CommentChange({
  change,
  onOpen,
}: {
  change: TestDesignCommentActivityRead;
  onOpen: () => void;
}) {
  const action = changeLabels[change.action] ?? change.action;
  const status =
    change.previous_resolved !== null &&
    change.next_resolved !== null &&
    change.previous_resolved !== change.next_resolved
      ? change.next_resolved
        ? "未解決 → 解決"
        : "解決 → 未解決"
      : null;
  return (
    <ActivityTimelineItem
      actorLabel={change.actor_name || "操作者不明"}
      occurredAt={change.created_at}
      timeLabel={formatDateTime(change.created_at)}
      actionLabel={<span data-comment-change={change.id}>{action}</span>}
      description={
        <>
          <button
            type="button"
            className="text-xs text-primary underline underline-offset-2"
            aria-label={`コメント #${change.comment_id} の変更履歴を表示`}
            onClick={onOpen}
          >
            コメント #{change.comment_id} の履歴
          </button>
          {status && <p className="w-full text-xs">{status}</p>}
          {change.previous_body !== null && change.next_body !== null && (
            <div className="grid min-w-0 w-full gap-1 whitespace-pre-wrap text-xs">
              <p>
                <span className="text-muted-foreground">変更前 </span>
                {change.previous_body}
              </p>
              <p>
                <span className="text-muted-foreground">変更後 </span>
                {change.next_body}
              </p>
            </div>
          )}
        </>
      }
    />
  );
}

type CommentHistoryProps = {
  projectId: number;
  designId: number;
  commentId: number;
};

function CommentHistory(props: CommentHistoryProps) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button
        size="sm"
        variant="ghost"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "履歴を閉じる" : "変更履歴"}
      </Button>
      {open && <CommentHistoryEntries {...props} />}
    </div>
  );
}

function CommentHistoryEntries({
  projectId,
  designId,
  commentId,
}: CommentHistoryProps) {
  const query = useQuery({
    queryKey: ["test-design-comment-changes", projectId, designId, commentId],
    queryFn: ({ signal }) =>
      listChanges(projectId, designId, commentId, { signal }),
  });
  if (query.isPending) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        履歴を読み込み中…
      </p>
    );
  }
  if (query.error) {
    return (
      <DataLoadError
        error={query.error}
        isRetrying={query.isFetching}
        resourceName="コメントの履歴"
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!query.data?.length) {
    return (
      <p className="text-sm text-muted-foreground">
        このコメントの変更履歴はありません。
      </p>
    );
  }
  return (
    <ol className="space-y-2 border-s ps-3 text-xs">
      {query.data.map((change) => (
        <li key={change.id}>
          <p className="font-medium">
            {changeLabels[change.action] ?? change.action} ·{" "}
            <time dateTime={change.created_at}>
              {formatDateTime(change.created_at)}
            </time>
          </p>
          {change.action === "updated" && (
            <div className="space-y-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
              <p>変更前 {String(change.old_value?.body ?? "")}</p>
              <p>変更後 {String(change.new_value?.body ?? "")}</p>
            </div>
          )}
        </li>
      ))}
    </ol>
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
  const [activity, setActivity] = useState("all");
  const [historyComment, setHistoryComment] = useState<number>();
  const historySelect = useId();
  const focusHistory = useRef(false);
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
  const selectedHistory =
    visible.find((comment) => comment.id === historyComment)?.id ??
    visible[0]?.id;
  const targets = activityTargets(visible);
  const showActivity =
    activity === "all" && query.isSuccess && targets.length > 0;
  const changes = useQuery({
    queryKey: ["test-design-comment-activity", projectId, designId, targets],
    queryFn: ({ signal }) =>
      readCommentActivity(targets, (comment_ids) =>
        listActivity(projectId, designId, { comment_ids }, { signal }),
      ),
    enabled: showActivity,
    retry: false,
    staleTime: 30_000,
  });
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
      toast.error(getApiErrorMessage(error, "コメントを更新できませんでした"));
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

  const loadError = query.isError && (
    <DataLoadError
      resourceName="コメント"
      error={query.error}
      isRetrying={query.isFetching}
      onRetry={() => void query.refetch()}
    />
  );
  if (query.unavailable) return loadError;
  const commentsContent = (
    <div className="grid min-w-0 gap-3">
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
      {showActivity && changes.isPending && (
        <p role="status" className="text-xs text-muted-foreground">
          コメントの変更履歴を読み込み中…
        </p>
      )}
      {showActivity && changes.isError && (
        <DataLoadError
          error={changes.error}
          isRetrying={changes.isFetching}
          resourceName="コメントの変更履歴"
          onRetry={() => void changes.refetch()}
        />
      )}
      {showActivity && changes.isSuccess && changes.data === null && (
        <p role="status" className="text-sm">
          コメントが更新されました。
          <Button
            size="sm"
            variant="link"
            type="button"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            一覧を更新
          </Button>
        </p>
      )}
      <CommentThreadList
        key={selectedKey}
        comments={visible}
        separateReplies
        timeline={
          activity === "all"
            ? {
                dateOfComment: (comment) => comment.created_at,
                entries: (showActivity && changes.isSuccess
                  ? (changes.data ?? [])
                  : []
                ).map((change) => ({
                  key: `change-${change.id}`,
                  date: change.created_at,
                  node: (
                    <CommentChange
                      key={`change-${change.id}`}
                      change={change}
                      onOpen={() => {
                        focusHistory.current = true;
                        setHistoryComment(change.comment_id);
                        setActivity("history");
                      }}
                    />
                  ),
                })),
              }
            : undefined
        }
        isLoading={query.isLoading}
        canComment={canComment && !disabled}
        editPending={busy}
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
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              <span data-design-comment={comment.id}>
                コメント #{comment.id}
                {comment.parent_comment_id != null &&
                  ` · #${comment.parent_comment_id} への返信`}
              </span>
              {!comment.deleted_at && (
                <div hidden={activity === "comments"}>
                  <CommentHistory
                    projectId={projectId}
                    designId={designId}
                    commentId={comment.id}
                  />
                </div>
              )}
            </div>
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
        renderEditForm={({ comment, editVersion, conflict, onClose }) => (
          <CommentComposer
            projectId={projectId}
            conflict={conflict || query.isError}
            allowImages={false}
            initial={comment.body}
            initialMentions={comment.mentions}
            label="コメントを編集"
            onClose={onClose}
            onSubmit={(body, mentions) =>
              mutate(() =>
                updateComment(projectId, designId, comment.id, {
                  version: editVersion,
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
            submitLabel="返信を送信"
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
    </div>
  );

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
      {loadError}
      <ActivityPanel
        activationMode="manual"
        supportsCombined
        value={activity}
        onValueChange={setActivity}
        comments={commentsContent}
        history={
          <section
            aria-label="コメントの操作履歴"
            className="grid min-w-0 gap-3"
          >
            {query.isError ? null : selectedHistory === undefined ? (
              <p className="text-sm text-muted-foreground">
                {query.isLoading
                  ? "変更履歴の対象を読み込み中…"
                  : "対象のコメントがありません。"}
              </p>
            ) : (
              <>
                <label htmlFor={historySelect} className="text-sm font-medium">
                  履歴を表示するコメント
                </label>
                <select
                  id={historySelect}
                  ref={(select) => {
                    if (select && focusHistory.current) {
                      focusHistory.current = false;
                      select.focus();
                    }
                  }}
                  className="h-8 w-full min-w-0 truncate rounded-md border bg-background px-2 text-sm"
                  value={selectedHistory}
                  onChange={(event) =>
                    setHistoryComment(Number(event.target.value))
                  }
                >
                  {visible.map((comment) => (
                    <option key={comment.id} value={comment.id}>
                      {comment.author_name} ·{" "}
                      {comment.body.slice(0, 80) || "削除済みのコメント"}
                    </option>
                  ))}
                </select>
                <CommentHistoryEntries
                  projectId={projectId}
                  designId={designId}
                  commentId={selectedHistory}
                />
              </>
            )}
          </section>
        }
      />
      <ConfirmDialog {...confirmDialogProps} />
    </section>
  );
}

"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { CheckIcon, ReplyIcon, RotateCcwIcon } from "lucide-react";
import { CommentContent } from "@/components/shared/comments/comment-content";
import {
  CommentComposeTools,
  useCommentComposeMedia,
} from "@/components/shared/comments/comment-compose-media";
import { CommentIconButton } from "@/components/shared/comments/comment-thread-actions";
import Link from "next/link";
import {
  useMutation,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldLabel } from "@/components/ui/field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import type {
  SpecificationCommentRead,
  SpecificationRead,
} from "@/lib/api/generated/model";
import { CommentMessage } from "@/components/shared/comments/comment-message";
import {
  CommentComposer,
  CommentSubmit,
} from "@/components/shared/comments/comment-composer";
import { formatDateTime } from "@/lib/format/date";
import { reviewActivity } from "../lib/review-activity";
import {
  dataLoadFailure,
  getApiErrorMessage,
} from "@/lib/messages/api-error-message";
import { createComment, resolveComment } from "../lib/api";
import {
  specificationComments,
  specificationHistory,
} from "../lib/specification-activity-queries";
import { designKey } from "../lib/workspace";
import {
  initialValues,
  reviewElementId,
  reviewPathLabel,
  specificationHref,
  specificationKeys,
  type DesignReviewQuote,
  type DesignReviewTarget,
} from "../lib/specification";

export function SpecificationReview({
  projectId,
  row,
  canEdit,
  target,
  onTarget,
  onNavigate,
  onHistory,
  scope,
  onDirty,
  onSending,
  guardNavigation,
  showTargetHint = true,
  active = true,
  showRevisions = false,
  onOpenRevision,
}: {
  projectId: number;
  row: SpecificationRead;
  canEdit: boolean;
  target: DesignReviewTarget | null;
  onTarget: (value: DesignReviewTarget | null) => void;
  onNavigate: (path: string, quote?: DesignReviewQuote) => void;
  scope?: { path: string; label: string; includePaths?: string[] };
  onDirty?: (value: boolean) => void;
  onSending?: (value: boolean) => void;
  guardNavigation?: (event: { preventDefault: () => void }) => void;
  showTargetHint?: boolean;
  active?: boolean;
  showRevisions?: boolean;
  onOpenRevision?: (version: number) => void;
  onHistory: (version: number, path: string, quote?: DesignReviewQuote) => void;
}) {
  const cache = useQueryClient();
  const inputId = useId();
  const [body, setBody] = useState("");
  const [reply, setReply] = useState<SpecificationCommentRead>();
  const [draftVersion, setDraftVersion] = useState<number>();
  const changeBody = (value: string) => {
    if (draftVersion === undefined) setDraftVersion(row.version);
    setBody(value);
  };
  const media = useCommentComposeMedia(projectId, "specification");
  const [showResolvedThreads, setShowResolvedThreads] = useState(false);
  const [showResolvedEvents, setShowResolvedEvents] = useState(true);
  const showResolved = showRevisions ? showResolvedEvents : showResolvedThreads;
  const toggleResolved = showRevisions
    ? setShowResolvedEvents
    : setShowResolvedThreads;
  const [visibleCount, setVisibleCount] = useState(50);
  const threadId = (id: number) => inputId + "-thread-" + id;
  const commentOptions = specificationComments(projectId, row.id);
  const key = commentOptions.queryKey;
  const refreshComments = () =>
    Promise.all([
      cache.invalidateQueries({ queryKey: key }),
      cache.invalidateQueries({
        queryKey: [...designKey(projectId), "overview"],
      }),
    ]);
  const query = useInfiniteQuery({
    ...commentOptions,
    enabled: active,
  });
  const revisions = useQuery({
    ...specificationHistory(projectId, row.id),
    enabled: active && showRevisions,
  });
  const post = useMutation({
    mutationFn: (imageIds: string[]) =>
      createComment(projectId, row.id, {
        field_path: reply?.field_path ?? target!.path,
        ...target!.quote,
        body,
        parent_id: reply?.id,
        specification_version: draftVersion ?? row.version,
        image_ids: imageIds.length ? imageIds : undefined,
      }),
    onSuccess: async () => {
      setBody("");
      setDraftVersion(undefined);
      setReply(undefined);
      onTarget(null);
      await refreshComments();
      toast.success("指摘を追加しました。");
    },
    onError: () =>
      void cache.invalidateQueries({
        queryKey: specificationKeys.detail(projectId, row.id),
      }),
  });
  const resolve = useMutation({
    mutationFn: ({
      id,
      version,
      is_resolved,
    }: {
      id: number;
      version: number;
      is_resolved: boolean;
    }) => resolveComment(projectId, row.id, id, { version, is_resolved }),
    onSuccess: refreshComments,
    onError: (error) => {
      toast.error(getApiErrorMessage(error));
      void cache.invalidateQueries({ queryKey: key });
    },
  });
  const sending = post.isPending || media.sending;
  const dirty = Boolean(body.length || media.images.length || sending);
  useEffect(() => {
    onSending?.(sending);
    return () => onSending?.(false);
  }, [sending, onSending]);
  useEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);
  const { hasNextPage, isFetching, fetchNextPage, error } = query;
  // The endpoint returns the oldest page first. Only the combined timeline
  // needs all pages to determine the most recent event.
  useEffect(() => {
    if (active && showRevisions && hasNextPage && !isFetching && !error)
      void fetchNextPage({ cancelRefetch: false });
  }, [active, showRevisions, hasNextPage, isFetching, error, fetchNextPage]);

  function cancelDraft() {
    if (sending) return;
    if (dirty && !window.confirm("入力中の指摘を取り消しますか？")) return;
    setBody("");
    setDraftVersion(undefined);
    setReply(undefined);
    post.reset();
    media.images.forEach(media.remove);
    onTarget(null);
  }

  const unavailable =
    !!error && !dataLoadFailure("レビュー指摘", error).canRetry;
  const partial = query.isFetchNextPageError && !unavailable;
  const pages = error && !partial ? undefined : query.data?.pages;
  const versions = revisions.error ? undefined : revisions.data;
  const { entries, resolved, unresolved } = useMemo(() => {
    const comments = (pages?.flat() ?? []).filter(
      (comment) =>
        !scope ||
        comment.field_path === scope.path ||
        scope.includePaths?.includes(comment.field_path),
    );
    return reviewActivity(
      comments,
      showRevisions ? (versions ?? []) : undefined,
      showResolved,
    );
  }, [pages, scope, showRevisions, versions, showResolved]);
  const shown = showRevisions ? entries.slice(0, visibleCount) : entries;
  const more = entries.length - shown.length;
  function revealParent(id: number) {
    const position = entries.findIndex(
      (item) => item.type === "comment" && item.comment.id === id,
    );
    if (position < 0) return;
    setVisibleCount((count) => Math.max(count, position + 1));
    requestAnimationFrame(() => {
      const parent = document.getElementById(threadId(id));
      parent?.focus({ preventScroll: true });
      parent?.scrollIntoView({ block: "center" });
    });
  }
  function showMore() {
    const next = entries[visibleCount];
    if (!next) return;
    const id =
      next.type === "revision"
        ? inputId + "-revision-" + next.revision.number
        : threadId(next.comment.id);
    setVisibleCount((value) => value + 50);
    requestAnimationFrame(() => {
      const item = document.getElementById(id);
      item?.focus({ preventScroll: true });
      item?.scrollIntoView({ block: "center" });
    });
  }
  const values = initialValues(row.kind, row);
  return (
    <section
      aria-label="設計書レビュー"
      className="flex min-w-0 flex-col gap-4"
    >
      <div>
        <h2 className="font-semibold">レビュー指摘</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {pages
            ? `${hasNextPage ? "読み込み済みの" : ""}未解決 ${unresolved}件。`
            : null}
          {!unavailable &&
            canEdit &&
            !scope &&
            showTargetHint &&
            "内容の「指摘」から対象を選び、1件ずつ投稿します。"}
        </p>
      </div>
      {unavailable && dirty && (
        <div className="min-w-0 space-y-2 border-b pb-4 text-sm">
          <p>指摘を投稿できません。未送信の入力を保持しています。</p>
          {body && <p className="whitespace-pre-wrap wrap-anywhere">{body}</p>}
          {media.images.length > 0 && <p>添付画像 {media.images.length}件</p>}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={sending}
            onClick={cancelDraft}
          >
            キャンセル
          </Button>
        </div>
      )}
      {!unavailable && canEdit && target && (
        <form
          className="flex flex-col gap-3 border-b pb-4"
          {...media.formEvents}
          onSubmit={(event) => {
            event.preventDefault();
            if (!body.trim() || post.isPending) return;
            void media
              .send(async (ids) => {
                await post.mutateAsync(ids);
              })
              .catch(() => undefined);
          }}
        >
          <p className="text-sm font-medium">
            {scope
              ? `${scope.label} · 版 ${draftVersion ?? row.version}`
              : `指摘先: ${reviewPathLabel(values, target.path)} · 版 ${draftVersion ?? row.version}`}
          </p>
          {target.quote && (
            <pre
              className="max-h-36 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted p-2 text-xs"
              aria-label="指摘するコード"
            >
              {target.quote.quote}
            </pre>
          )}
          <CommentComposer>
            <div className="flex flex-col gap-2">
              <Field>
                <FieldLabel htmlFor={inputId}>
                  {reply
                    ? `${reply.author_name}さんへの返信`
                    : "確認したこと・修正してほしいこと"}
                </FieldLabel>
                <Textarea
                  id={inputId}
                  name="comment"
                  value={body}
                  onChange={(event) => changeBody(event.target.value)}
                  required
                  className="max-h-32 resize-none overflow-y-auto"
                  maxLength={5000}
                  rows={2}
                  placeholder="例: 入力エラー時に、どの項目を直せばよいか分かる表示を追加してください…"
                  disabled={post.isPending || media.sending}
                />
              </Field>
              <FormApiError error={post.error} />
              {post.error &&
                draftVersion !== undefined &&
                draftVersion !== row.version && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDraftVersion(row.version)}
                  >
                    最新の版を投稿先にする
                  </Button>
                )}
              <CommentComposeTools
                media={media}
                body={body}
                editor={() =>
                  document.getElementById(inputId) as HTMLTextAreaElement | null
                }
                onLinkChange={({ value }) => changeBody(value)}
              >
                <CommentSubmit
                  body={body}
                  pending={post.isPending || media.sending}
                  onCancel={cancelDraft}
                >
                  {reply ? "返信を投稿" : "指摘を投稿"}
                </CommentSubmit>
              </CommentComposeTools>
            </div>
          </CommentComposer>
        </form>
      )}
      {pages && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-pressed={showResolved}
            onClick={() => toggleResolved(!showResolved)}
          >
            {showResolved
              ? "未解決だけ表示"
              : `解決済みも表示（${resolved}件）`}
          </Button>
          {showRevisions && (
            <span className="text-muted-foreground">
              {showResolved ? "解決済みを含む" : "未解決のみ"} · 新しい順
            </span>
          )}
        </div>
      )}
      {showRevisions && versions && versions.length >= 100 && (
        <p className="text-sm text-muted-foreground">
          版履歴は最新100版まで表示します。
        </p>
      )}
      {query.error ? (
        <DataLoadError
          error={query.error}
          resourceName={partial ? "残りのレビュー指摘" : "レビュー指摘"}
          isRetrying={query.isFetching}
          onRetry={() =>
            partial
              ? void fetchNextPage({ cancelRefetch: false })
              : void query.refetch()
          }
        />
      ) : query.isPending ? (
        <p role="status">指摘を読み込み中…</p>
      ) : hasNextPage ? (
        <p role="status" className="text-sm text-muted-foreground">
          {showRevisions || query.isFetchingNextPage
            ? "残りの指摘と返信を読み込み中…"
            : "未読込の指摘や返信がある可能性があります。"}
        </p>
      ) : !entries.length &&
        (!showRevisions || (!revisions.isPending && !revisions.error)) ? (
        <p className="text-sm text-muted-foreground">
          {showResolved
            ? "指摘はまだありません。"
            : "未解決の指摘はありません。"}
        </p>
      ) : null}
      {showRevisions && revisions.error && (
        <DataLoadError
          error={revisions.error}
          isRetrying={revisions.isFetching}
          resourceName="版履歴"
          onRetry={() => void revisions.refetch()}
        />
      )}
      {showRevisions && revisions.isPending && (
        <p role="status">版履歴を読み込み中…</p>
      )}
      {shown.map((entry) => {
        if (entry.type === "revision") {
          const revision = entry.revision;
          return (
            <div
              key={`version-${revision.number}`}
              id={inputId + "-revision-" + revision.number}
              tabIndex={-1}
              className="flex flex-wrap items-center gap-x-3 border-b py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0"
                onClick={() => onOpenRevision?.(revision.number)}
              >
                版 {revision.number}を開く
              </Button>
              <time
                dateTime={revision.created_at}
                className="text-xs text-muted-foreground"
              >
                {formatDateTime(revision.created_at)}
              </time>
            </div>
          );
        }
        const { comment } = entry;
        if (entry.type === "reply") {
          const { parent } = entry;
          return (
            <div
              key={`reply-${comment.id}`}
              id={threadId(comment.id)}
              tabIndex={-1}
              className="min-w-0 border-b py-3 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <CommentMessage
                author={comment.author_name}
                avatarUrl={comment.author_avatar_url}
                images={comment.images}
                createdAt={comment.created_at}
                reply
              >
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto whitespace-normal p-0 text-left wrap-anywhere"
                    onClick={() => revealParent(parent.id)}
                  >
                    {parent.author_name || "投稿者不明"}さんへの返信 · 元の指摘
                  </Button>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={() =>
                      onHistory(
                        comment.specification_version,
                        comment.field_path,
                        comment.quote_start == null
                          ? undefined
                          : {
                              quote: comment.field_snapshot,
                              quote_start: comment.quote_start,
                            },
                      )
                    }
                  >
                    返信時の版 {comment.specification_version}
                  </Button>
                </div>
                <p className="whitespace-pre-wrap text-sm wrap-anywhere">
                  <CommentContent body={comment.body} />
                </p>
              </CommentMessage>
            </div>
          );
        }
        return (
          <div
            id={threadId(comment.id)}
            tabIndex={-1}
            key={`comment-${comment.id}`}
            className="min-w-0 border-b py-3 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <CommentMessage
              author={comment.author_name}
              avatarUrl={comment.author_avatar_url}
              images={comment.images}
              createdAt={comment.created_at}
              resolved={comment.is_resolved}
            >
              <Button
                type="button"
                variant="link"
                className="h-auto justify-start whitespace-normal p-0 text-left"
                onClick={() =>
                  onNavigate(
                    comment.field_path,
                    comment.quote_start != null
                      ? {
                          quote: comment.field_snapshot,
                          quote_start: comment.quote_start,
                        }
                      : undefined,
                  )
                }
              >
                {scope?.path === comment.field_path
                  ? scope.label
                  : reviewPathLabel(values, comment.field_path)}
              </Button>
              {comment.quote_start != null && (
                <div className="space-y-1">
                  <pre
                    className="max-h-36 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted p-2 text-xs"
                    aria-label="指摘したコード"
                  >
                    {comment.field_snapshot}
                  </pre>
                </div>
              )}
              <Button
                type="button"
                variant="link"
                size="sm"
                className="px-0"
                onClick={() =>
                  onHistory(
                    comment.specification_version,
                    comment.field_path,
                    comment.quote_start == null
                      ? undefined
                      : {
                          quote: comment.field_snapshot,
                          quote_start: comment.quote_start,
                        },
                  )
                }
              >
                指摘時の版 {comment.specification_version}
              </Button>
              <p className="whitespace-pre-wrap break-words text-sm">
                <CommentContent body={comment.body} />
              </p>
              {comment.anchor_changed && (
                <Alert>
                  <AlertTitle>指摘後に対象が変わっています</AlertTitle>
                  <AlertDescription>
                    現在の内容と指摘を照らし合わせて、対応を確認してください。
                    {comment.quote_start == null && comment.field_snapshot && (
                      <details>
                        <summary className="cursor-pointer">
                          指摘時の内容（先頭800文字）
                        </summary>
                        <p className="mt-2 whitespace-pre-wrap break-words text-xs">
                          {comment.field_snapshot}
                        </p>
                      </details>
                    )}
                  </AlertDescription>
                </Alert>
              )}
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  {!scope && (
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={`${specificationHref(projectId, row.id)}/edit?focus=${encodeURIComponent(comment.field_path)}`}
                        onNavigate={guardNavigation}
                      >
                        この箇所を修正
                      </Link>
                    </Button>
                  )}
                  {scope && (
                    <CommentIconButton
                      label="この指摘に返信"
                      disabled={post.isPending || media.sending}
                      onClick={() => {
                        if (
                          dirty &&
                          !window.confirm(
                            "入力中の指摘を取り消して返信しますか？",
                          )
                        )
                          return;
                        setBody("");
                        setDraftVersion(row.version);
                        media.images.forEach(media.remove);
                        setReply(comment);
                        document.getElementById(inputId)?.focus();
                      }}
                    >
                      <ReplyIcon aria-hidden="true" />
                    </CommentIconButton>
                  )}
                  <CommentIconButton
                    label={
                      comment.is_resolved ? "再オープン" : "対応を確認して解決"
                    }
                    disabled={resolve.isPending}
                    onClick={() =>
                      resolve.mutate({
                        id: comment.id,
                        version: comment.version,
                        is_resolved: !comment.is_resolved,
                      })
                    }
                  >
                    {comment.is_resolved ? (
                      <RotateCcwIcon aria-hidden="true" />
                    ) : (
                      <CheckIcon aria-hidden="true" />
                    )}
                  </CommentIconButton>
                </div>
              )}
            </CommentMessage>
            {entry.replies.map((item) => (
              <div key={item.id} className="ms-3 mt-2 border-s ps-2">
                <CommentMessage
                  author={item.author_name}
                  avatarUrl={item.author_avatar_url}
                  images={item.images}
                  createdAt={item.created_at}
                  reply
                >
                  <p className="whitespace-pre-wrap text-sm wrap-anywhere">
                    <CommentContent body={item.body} />
                  </p>
                </CommentMessage>
              </div>
            ))}
          </div>
        );
      })}
      <span id={reviewElementId("review")} className="sr-only" />
      {more > 0 && (
        <Button variant="outline" type="button" onClick={showMore}>
          さらに表示（残り{more}件）
        </Button>
      )}
      {query.hasNextPage && !showRevisions && !query.error && (
        <Button
          type="button"
          variant="outline"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "読込中…" : "次の指摘を読み込む"}
        </Button>
      )}
    </section>
  );
}

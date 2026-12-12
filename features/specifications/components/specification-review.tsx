"use client";

import { useEffect, useId, useState } from "react";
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
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import {
  listComments,
  createComment,
  listRevisions,
  resolveComment,
} from "../lib/api";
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
  const [showResolved, setShowResolved] = useState(false);
  const key = [...specificationKeys.detail(projectId, row.id), "comments"];
  const refreshComments = () =>
    Promise.all([
      cache.invalidateQueries({ queryKey: key }),
      cache.invalidateQueries({
        queryKey: [...designKey(projectId), "overview"],
      }),
    ]);
  const query = useInfiniteQuery({
    queryKey: key,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      listComments(projectId, row.id, { page: pageParam, page_size: 100 }),
    getNextPageParam: (last, pages) =>
      last.length === 100 ? pages.length + 1 : undefined,
    enabled: active,
    retry: false,
  });
  const revisions = useQuery({
    queryKey: [...specificationKeys.detail(projectId, row.id), "history"],
    queryFn: () => listRevisions(projectId, row.id),
    enabled: active && showRevisions,
    retry: false,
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
  const comments = (query.data?.pages.flatMap((page) => page) ?? []).filter(
    (comment) =>
      !scope ||
      comment.field_path === scope.path ||
      scope.includePaths?.includes(comment.field_path),
  );
  const roots = comments.filter((item) => !item.parent_id);
  const unresolved = roots.filter((item) => !item.is_resolved);
  const commentEntries = (showResolved ? roots : unresolved).map((comment) => ({
    type: "comment" as const,
    date: comment.created_at,
    comment,
  }));
  const entries = showRevisions
    ? [
        ...commentEntries,
        ...(revisions.data ?? []).map((revision) => ({
          type: "revision" as const,
          date: revision.created_at,
          revision,
        })),
      ].sort((left, right) => Date.parse(right.date) - Date.parse(left.date))
    : commentEntries;
  const values = initialValues(row.kind, row);
  return (
    <section
      aria-label="設計書レビュー"
      className="flex min-w-0 flex-col gap-4"
    >
      <div>
        <h2 className="font-semibold">レビュー指摘</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {query.isPending
            ? "指摘の状況を読み込み中。"
            : `${query.hasNextPage ? "読み込み済みの" : ""}未解決 ${unresolved.length}件。`}
          {!scope &&
            showTargetHint &&
            "内容の「指摘」から対象を選び、1件ずつ投稿します。"}
        </p>
      </div>
      {canEdit && target && (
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
                  onCancel={() => {
                    if (sending) return;
                    if (
                      dirty &&
                      !window.confirm("入力中の指摘を取り消しますか？")
                    )
                      return;
                    setBody("");
                    setDraftVersion(undefined);
                    setReply(undefined);
                    post.reset();
                    media.images.forEach(media.remove);
                    onTarget(null);
                  }}
                >
                  {reply ? "返信を投稿" : "指摘を投稿"}
                </CommentSubmit>
              </CommentComposeTools>
            </div>
          </CommentComposer>
        </form>
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-start"
        aria-pressed={showResolved}
        onClick={() => setShowResolved(!showResolved)}
      >
        {showResolved
          ? "未解決だけ表示"
          : `解決済みも表示（${roots.length - unresolved.length}件）`}
      </Button>
      {query.error ? (
        <DataLoadError
          resourceName="レビュー指摘"
          isRetrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      ) : query.isPending ? (
        <p role="status">指摘を読み込み中…</p>
      ) : !entries.length && (!showRevisions || !revisions.isPending) ? (
        <p className="text-sm text-muted-foreground">
          {showResolved
            ? "指摘はまだありません。"
            : "未解決の指摘はありません。"}
        </p>
      ) : null}
      {showRevisions && revisions.error && (
        <DataLoadError
          resourceName="版履歴"
          onRetry={() => void revisions.refetch()}
        />
      )}
      {showRevisions && revisions.isPending && (
        <p role="status">版履歴を読み込み中…</p>
      )}
      {entries.map((entry) => {
        if (entry.type === "revision") {
          const revision = entry.revision;
          return (
            <div
              key={`version-${revision.number}`}
              className="flex flex-wrap items-center gap-x-3 border-b py-2 text-sm"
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
        return (
          <div key={`comment-${comment.id}`} className="min-w-0 border-b py-3">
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
            {comments
              .filter((item) => item.parent_id === comment.id)
              .slice()
              .reverse()
              .map((item) => (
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
      {query.hasNextPage && (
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

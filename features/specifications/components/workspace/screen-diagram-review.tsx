"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { CheckIcon, ReplyIcon, RotateCcwIcon } from "lucide-react";
import {
  CommentComposeTools,
  useCommentComposeMedia,
} from "@/components/shared/comments/comment-compose-media";
import { CommentContent } from "@/components/shared/comments/comment-content";
import {
  CommentComposer,
  CommentSubmit,
} from "@/components/shared/comments/comment-composer";
import { CommentMessage } from "@/components/shared/comments/comment-message";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldLabel } from "@/components/ui/field";
import type { ScreenDiagramCommentRead } from "@/lib/api/generated/model";
import {
  listScreenDiagramCommentsProjectsProjectIdDesignWorkspaceScreenDiagramCommentsGet as listComments,
  postScreenDiagramCommentProjectsProjectIdDesignWorkspaceScreenDiagramCommentsPost as postComment,
  resolveScreenDiagramCommentProjectsProjectIdDesignWorkspaceScreenDiagramCommentsCommentIdPatch as resolveComment,
} from "@/lib/api/generated/design-workspace/design-workspace";
import { DiagramAction } from "./diagram-action";

export function ScreenDiagramReview({
  projectId,
  canEdit,
  onDirty,
  onJump,
}: {
  projectId: number;
  canEdit: boolean;
  onDirty: (value: boolean) => void;
  onJump: () => void;
}) {
  const cache = useQueryClient();
  const field = useId();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const key = ["screen-diagram-comments", projectId];
  const media = useCommentComposeMedia(projectId, "specification");
  const [body, setBody] = useState("");
  const [draftRevision, setDraftRevision] = useState<string>();
  const [reply, setReply] = useState<ScreenDiagramCommentRead>();
  const [includeResolved, setIncludeResolved] = useState(false);

  const comments = useInfiniteQuery({
    queryKey: key,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      listComments(projectId, { page: pageParam, page_size: 100 }, { signal }),
    getNextPageParam: (page, pages) =>
      page.total > pages.length * 100 ? pages.length + 1 : undefined,
    retry: false,
    refetchOnMount: "always",
  });
  const revision = comments.data?.pages[0].diagram_revision;
  const rows = comments.data?.pages.flatMap((page) => page.comments) ?? [];
  const roots = rows.filter(
    (item) => !item.parent_id && (includeResolved || !item.is_resolved),
  );
  const current = reply?.diagram_revision ?? draftRevision ?? revision;
  const dirty = Boolean(body.trim() || media.images.length || media.sending);
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  const refresh = () => cache.invalidateQueries({ queryKey: key });
  const post = useMutation({
    mutationFn: (imageIds: string[]) =>
      postComment(projectId, {
        body,
        diagram_revision: current!,
        parent_id: reply?.id,
        image_ids: imageIds,
      }),
    onSuccess: async () => {
      setBody("");
      setDraftRevision(undefined);
      setReply(undefined);
      await refresh();
    },
    onError: refresh,
  });
  const resolve = useMutation({
    mutationFn: (item: ScreenDiagramCommentRead) =>
      resolveComment(projectId, item.id, {
        version: item.version,
        is_resolved: !item.is_resolved,
      }),
    onSuccess: refresh,
    onError: refresh,
  });
  const clear = () => {
    if (dirty && !window.confirm("入力中の指摘を取り消しますか？")) return;
    setBody("");
    setDraftRevision(undefined);
    setReply(undefined);
    media.images.forEach(media.remove);
  };
  const composeBody = (value: string) => {
    if (!draftRevision && revision) setDraftRevision(revision);
    setBody(value);
  };
  if (comments.isError)
    return (
      <DataLoadError
        error={comments.error}
        isRetrying={comments.isFetching}
        resourceName="図への指摘"
        onRetry={() => void comments.refetch()}
      />
    );
  if (!current)
    return (
      <p role="status" className="text-sm">
        図への指摘を読み込み中…
      </p>
    );

  return (
    <section aria-label="図全体への内部指摘" className="space-y-3">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold">画面遷移図全体</h3>
        <p className="text-xs text-muted-foreground">
          案件 #{projectId} · 内部コメント
        </p>
        <p className="text-xs text-muted-foreground" title={current}>
          対象版 {current.slice(0, 12)}
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        aria-pressed={includeResolved}
        onClick={() => setIncludeResolved(!includeResolved)}
      >
        {includeResolved ? "未解決だけ表示" : "解決済みも表示"}
      </Button>
      <FormApiError error={resolve.error} />
      {!roots.length && (
        <p className="text-sm text-muted-foreground">
          表示する指摘はありません。
        </p>
      )}
      <div className="space-y-3">
        {roots.map((item) => (
          <article key={item.id} className="min-w-0 space-y-2 border-b pb-2">
            <DiagramComment item={item} onJump={onJump} current={revision} />
            {canEdit && (
              <div className="flex gap-1">
                <DiagramAction
                  label="この指摘に返信"
                  disabled={media.sending}
                  onClick={() => {
                    if (
                      dirty &&
                      !window.confirm("入力中の指摘を取り消して返信しますか？")
                    )
                      return;
                    setBody("");
                    media.images.forEach(media.remove);
                    setReply(item);
                    textarea.current?.focus();
                  }}
                >
                  <ReplyIcon />
                </DiagramAction>
                <DiagramAction
                  label={item.is_resolved ? "再オープン" : "対応を確認して解決"}
                  disabled={resolve.isPending}
                  onClick={() => resolve.mutate(item)}
                >
                  {item.is_resolved ? <RotateCcwIcon /> : <CheckIcon />}
                </DiagramAction>
              </div>
            )}
            {rows
              .filter((candidate) => candidate.parent_id === item.id)
              .slice()
              .reverse()
              .map((response) => (
                <div className="ml-3 border-l pl-2" key={response.id}>
                  <DiagramComment item={response} />
                </div>
              ))}
          </article>
        ))}
      </div>
      {comments.hasNextPage && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={comments.isFetchingNextPage}
          onClick={() => void comments.fetchNextPage()}
        >
          さらに読み込む
        </Button>
      )}
      {canEdit && (
        <form
          className="space-y-2"
          {...media.formEvents}
          onSubmit={(event) => {
            event.preventDefault();
            if (!body.trim() || post.isPending || !current) return;
            void media
              .send((ids) => post.mutateAsync(ids).then(() => undefined))
              .catch(() => undefined);
          }}
        >
          {post.error && !reply && revision !== current && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDraftRevision(revision)}
            >
              最新の図を投稿先にする
            </Button>
          )}
          <CommentComposer>
            <Field>
              <FieldLabel htmlFor={field}>
                {reply ? `${reply.author_name}さんへの返信` : "図全体への指摘"}
              </FieldLabel>
              <Textarea
                ref={textarea}
                id={field}
                value={body}
                onChange={(event) => composeBody(event.target.value)}
                className="resize-y"
                placeholder="確認したこと・修正してほしいこと"
                rows={2}
                maxLength={5000}
                disabled={post.isPending || media.sending}
                required
              />
            </Field>
            <FormApiError error={post.error} />
            <CommentComposeTools
              media={media}
              body={body}
              editor={() => textarea.current}
              onLinkChange={({ value }) => composeBody(value)}
            >
              <CommentSubmit
                body={body}
                pending={post.isPending || media.sending}
                onCancel={clear}
              >
                {reply ? "返信を投稿" : "指摘を投稿"}
              </CommentSubmit>
            </CommentComposeTools>
          </CommentComposer>
        </form>
      )}
    </section>
  );
}

function DiagramComment({
  item,
  onJump,
  current,
}: {
  item: ScreenDiagramCommentRead;
  onJump?: () => void;
  current?: string;
}) {
  return (
    <CommentMessage
      author={item.author_name}
      avatarUrl={item.author_avatar_url}
      images={item.images}
      createdAt={item.created_at}
      resolved={!item.parent_id && item.is_resolved}
    >
      {onJump && (
        <Button
          type="button"
          size="sm"
          variant="link"
          className="h-auto px-0 text-xs"
          onClick={onJump}
        >
          図へ戻る · 版 {item.diagram_revision.slice(0, 12)}
        </Button>
      )}
      <p className="whitespace-pre-wrap text-sm wrap-anywhere">
        <CommentContent body={item.body} />
      </p>
      {current && current !== item.diagram_revision && (
        <p className="text-xs text-muted-foreground">
          現在の図は指摘時の版から更新されています。
        </p>
      )}
    </CommentMessage>
  );
}

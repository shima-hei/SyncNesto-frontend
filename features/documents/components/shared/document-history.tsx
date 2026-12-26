"use client";

import { memo, useCallback, useId, useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { ActivityTimelineItem } from "@/components/shared/detail/activity-timeline-item";
import {
  useUrlFilterState,
  useViewDetailHref,
} from "@/hooks/use-url-filter-state";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { MarkdownPreview } from "@/components/shared/forms/markdown-textarea";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  listDocumentRevisionsProjectsProjectIdDocumentsDocumentIdRevisionsGet as listRevisions,
  readDocumentRevisionProjectsProjectIdDocumentsDocumentIdRevisionsNumberGet as readRevision,
} from "@/lib/api/generated/documents/documents";
import type { DocumentRevisionSummary } from "@/lib/api/generated/model";
import { formatDateTime } from "@/lib/format/date";
import { documentKeys } from "../../lib/document";
import { DocumentLoadError } from "./document-feedback";

function revisionOptions(
  projectId: number,
  documentId: number,
  number: number | null,
) {
  return queryOptions({
    queryKey: [
      ...documentKeys.detail(projectId, documentId),
      "revision",
      number,
    ],
    queryFn: () => readRevision(projectId, documentId, number!),
    enabled: number !== null,
    retry: false,
  });
}

const RevisionEntry = memo(function RevisionEntry({
  item,
  href,
  selected,
  current,
  onOpen,
}: {
  item: DocumentRevisionSummary;
  href: string;
  selected: boolean;
  current: boolean;
  onOpen: (number: number, href: string) => void;
}) {
  return (
    <ActivityTimelineItem
      actorLabel={null}
      occurredAt={item.created_at}
      timeLabel={formatDateTime(item.created_at)}
      actionLabel={
        <Link
          href={href}
          onNavigate={(event) => {
            event.preventDefault();
            if (!selected) onOpen(item.number, href);
          }}
          prefetch={false}
          aria-current={selected ? "true" : undefined}
          className="block rounded-sm text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring aria-current:bg-muted aria-current:font-bold"
        >
          版 {item.number}
          {current ? "（現在）" : ""} · {item.title}
        </Link>
      }
    />
  );
});

export function DocumentHistory({
  projectId,
  documentId,
  currentVersion,
}: {
  projectId: number;
  documentId: number;
  currentVersion: number;
}) {
  const inputId = useId();
  const [requested] = useUrlFilterState<number | null>("revision", null);
  const selected =
    requested !== null && requested <= currentVersion ? requested : null;
  const numberInput = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    // Keep the same input focused when a submission or history change updates the URL.
    if (numberInput.current) numberInput.current.value = String(selected ?? "");
  }, [selected, documentId]);
  const revisionHref = useViewDetailHref("revision");
  const cache = useQueryClient();
  const openRevision = useCallback(
    (number: number, href: string) => {
      // Only start the requested first read. Let the mounted query own refreshes.
      const options = revisionOptions(projectId, documentId, number);
      if (!cache.getQueryState(options.queryKey))
        void cache.prefetchQuery(options);
      window.history.pushState(null, "", href);
    },
    [cache, projectId, documentId],
  );
  const key = documentKeys.detail(projectId, documentId);
  const query = useQuery({
    queryKey: [...key, "revisions"],
    queryFn: () => listRevisions(projectId, documentId),
  });
  const revision = useQuery(revisionOptions(projectId, documentId, selected));
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="text-muted-foreground">
        保存時のタイトルと本文を確認できます。添付・関連付けは現在の内容を表示します。
      </p>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <form
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const value = Number(
                new FormData(event.currentTarget).get("number"),
              );
              if (
                Number.isSafeInteger(value) &&
                value > 0 &&
                value <= currentVersion &&
                value !== selected
              )
                openRevision(value, revisionHref(value));
            }}
          >
            <Field>
              <FieldLabel htmlFor={inputId}>版番号</FieldLabel>
              <Input
                ref={numberInput}
                id={inputId}
                type="number"
                min={1}
                max={currentVersion}
                required
                defaultValue={selected ?? ""}
                name="number"
              />
            </Field>
            <Button variant="outline" type="submit">
              表示
            </Button>
          </form>
          {requested !== null && selected === null && (
            <p role="alert">
              現在の版は{currentVersion}です。表示する版を選んでください。
            </p>
          )}
          <p className="text-xs text-muted-foreground">最新100版までの一覧</p>
          {query.error ? (
            <DocumentLoadError
              error={query.error}
              projectId={projectId}
              retry={() => void query.refetch()}
            />
          ) : query.isPending ? (
            <p>読み込み中…</p>
          ) : (
            <ol
              aria-label="資料の版履歴"
              className="flex max-h-96 flex-col gap-1 overflow-y-auto px-1"
            >
              {query.data.map((item) => (
                <RevisionEntry
                  key={item.id}
                  item={item}
                  href={revisionHref(item.number)}
                  selected={item.number === selected}
                  current={item.number === currentVersion}
                  onOpen={openRevision}
                />
              ))}
            </ol>
          )}
        </div>
        <div className="min-w-0">
          {selected === null ? (
            <p className="py-4 text-muted-foreground">
              確認する版を選択してください。
            </p>
          ) : revision.error ? (
            <DocumentLoadError
              error={revision.error}
              projectId={projectId}
              retry={() => void revision.refetch()}
            />
          ) : revision.isPending ? (
            <p>本文を読み込んでいます…</p>
          ) : revision.data ? (
            <div className="flex min-w-0 flex-col gap-3">
              <h2 className="text-base font-semibold break-words">
                版 {revision.data.number}・{revision.data.title}
              </h2>
              <MarkdownPreview
                liveLinks={false}
                value={revision.data.body}
                className="break-words"
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

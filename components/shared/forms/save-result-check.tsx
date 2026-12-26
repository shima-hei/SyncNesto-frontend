"use client";

import Link from "next/link";
import { useEffect, useRef, useId, type ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function SaveResultCheck({
  fetching,
  failed,
  onRead,
  onResume,
  title = "保存結果を確認してください",
  readLabel = "保存先を読み直す",
  resumeLabel = "確認して編集に戻る",
  message = "保存の応答を確認できませんでした。自動で再送せず、入力を保持しています。",
  children,
}: {
  fetching: boolean;
  failed: boolean;
  onRead: () => void;
  title?: string;
  readLabel?: string;
  onResume?: () => void;
  resumeLabel?: string;
  message?: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    // Results can make the panel taller after the first scroll. Respect
    // keyboard users who have already moved to a different control.
    const el = panel.current;
    if (!el || document.activeElement !== el) return;
    const style = getComputedStyle(el);
    const height =
      el.offsetHeight +
      parseFloat(style.scrollMarginTop) +
      parseFloat(style.scrollMarginBottom);
    el.scrollIntoView({
      block: height > window.innerHeight ? "start" : "center",
      inline: "nearest",
      behavior: "instant",
    });
  }, [fetching, failed]);
  return (
    <Alert
      ref={panel}
      tabIndex={-1}
      aria-labelledby={id}
      className="min-w-0 scroll-mt-20 scroll-mb-24 wrap-anywhere focus-visible:outline-2 focus-visible:outline-ring"
    >
      <AlertTitle id={id}>{title}</AlertTitle>
      <AlertDescription className="flex min-w-0 flex-col gap-2 [&_p:not(:last-child)]:mb-0">
        <p>{message}</p>
        {failed ? (
          <p>保存先を確認できません。時間をおいて読み直してください。</p>
        ) : (
          (children ?? <p>保存先を確認中…</p>)
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={fetching}
            onClick={() => {
              // Disabling the retry button while fetching would drop focus.
              panel.current?.focus({ preventScroll: true });
              onRead();
            }}
          >
            {readLabel}
          </Button>
          {!failed && onResume && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={fetching}
              onClick={onResume}
            >
              {resumeLabel}
            </Button>
          )}
        </div>
      </AlertDescription>
    </Alert>
  );
}

// Matching a name is not evidence that a particular request succeeded.
export function CreationMatches({
  matches,
  more,
  detailHref,
  listHref,
  listLabel,
}: {
  matches: readonly { id: number; title: string }[];
  more: boolean;
  detailHref: (id: number) => string;
  listHref: string;
  listLabel: string;
}) {
  return (
    <>
      <p>
        登録済みの候補を確認してください。検索結果の先頭20件で同名は
        {matches.length}件です。
        {more ? "ほかの候補は一覧で確認してください。" : ""}
      </p>
      {matches.map((row) => (
        <Link
          target="_blank"
          rel="noopener"
          key={row.id}
          href={detailHref(row.id)}
          className="underline [overflow-wrap:anywhere]"
        >
          #{row.id} {row.title}（別タブ）
        </Link>
      ))}
      <Link
        target="_blank"
        rel="noopener"
        href={listHref}
        className="underline"
      >
        {listLabel}（別タブ）
      </Link>
    </>
  );
}

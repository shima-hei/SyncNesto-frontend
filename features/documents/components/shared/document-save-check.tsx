"use client";

import Link from "next/link";
import { useEffect, useRef, useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  listDocumentsProjectsProjectIdDocumentsGet as listDocuments,
  readDocumentProjectsProjectIdDocumentsDocumentIdGet as readDocument,
} from "@/lib/api/generated/documents/documents";
import {
  compareSubmittedDocument,
  documentKeys,
  type DocumentValues,
} from "../../lib/document";
import { useDocumentNavigation } from "./use-document-navigation";

export function DocumentSaveCheck({
  projectId,
  documentId,
  submitted,
  version,
  onResume,
}: {
  projectId: number;
  documentId?: number;
  submitted: DocumentValues;
  version?: number;
  onResume: () => void;
}) {
  const { detailHref, returnTo } = useDocumentNavigation(projectId);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    const el = panel.current;
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "center" });
  }, []);
  // An exact title match is not proof that this request created a document.
  const check = useQuery({
    queryKey: [
      ...documentKeys.all(projectId),
      "save-check",
      id,
      documentId,
      version,
    ],
    queryFn: async ({ signal }) => {
      if (documentId && version !== undefined) {
        const current = await readDocument(projectId, documentId, { signal });
        return {
          state: compareSubmittedDocument(current, submitted, version),
          current,
        } as const;
      }
      const list = await listDocuments(
        projectId,
        { q: submitted.title, page: 1, page_size: 20 },
        { signal },
      );
      return {
        state: "new",
        matches: list.items.filter((r) => r.title === submitted.title),
        more: list.total > list.items.length,
      } as const;
    },
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const data = check.data;
  return (
    <Alert
      ref={panel}
      tabIndex={-1}
      aria-labelledby={id}
      className="scroll-mb-24 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <AlertTitle id={id}>保存結果を確認してください</AlertTitle>
      <AlertDescription className="flex min-w-0 flex-col gap-2 [&_p:not(:last-child)]:mb-0">
        <p>
          保存の応答を確認できませんでした。自動で再送せず、入力を保持しています。
        </p>
        {check.isError ? (
          <p>保存先を確認できません。時間をおいて読み直してください。</p>
        ) : !data ? (
          <p>保存先を確認中…</p>
        ) : data.state === "new" ? (
          <>
            <p>
              登録済みの候補を確認してください。検索結果の先頭20件で同名は
              {data.matches.length}件です。
              {data.more ? "ほかの候補は一覧で確認してください。" : ""}
            </p>
            {data.matches.map((row) => (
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
              href={returnTo}
              className="underline"
            >
              資料一覧を確認（別タブ）
            </Link>
          </>
        ) : (
          <>
            <p>
              保存先は版 {data.current.version} です。
              {data.state === "matches"
                ? "送信したタイトルと本文が現在の内容と一致します。"
                : data.state === "changed"
                  ? "別の内容で更新されています。"
                  : data.state === "unchanged"
                    ? "送信前と同じ版です。"
                    : "現在の内容を確認してください。"}
            </p>
            <Link
              target="_blank"
              rel="noopener"
              href={detailHref(data.current.id)}
              className="underline"
            >
              現在の内容を確認（別タブ）
            </Link>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={check.isFetching}
            onClick={() => void check.refetch()}
          >
            保存先を読み直す
          </Button>
          {data && !check.isError && data.state !== "unverified" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={check.isFetching}
              onClick={onResume}
            >
              確認して編集に戻る
            </Button>
          )}
        </div>
      </AlertDescription>
    </Alert>
  );
}

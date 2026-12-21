"use client";

import Link from "next/link";
import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  SaveResultCheck,
  CreationMatches,
} from "@/components/shared/forms/save-result-check";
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
  const id = useId();
  // An exact title match is not proof that this request created a document.
  const check = useQuery({
    queryKey: [
      ...documentKeys.all(projectId),
      "save-check",
      id,
      documentId,
      submitted.title,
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
    <SaveResultCheck
      fetching={check.isFetching}
      failed={check.isError}
      onRead={() => void check.refetch()}
      onResume={data && data.state !== "unverified" ? onResume : undefined}
    >
      {data &&
        (data.state === "new" ? (
          <CreationMatches
            matches={data.matches}
            more={data.more}
            detailHref={detailHref}
            listHref={returnTo}
            listLabel="資料一覧を確認"
          />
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
        ))}
    </SaveResultCheck>
  );
}

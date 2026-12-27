"use client";

import { useId } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  CreationMatches,
  SaveResultCheck,
} from "@/components/shared/forms/save-result-check";
import { listSpecifications, readSpecification } from "../lib/api";
import { specificationHref, type Kind } from "../lib/specification";

export function SpecificationSaveCheck({
  projectId,
  kind,
  title,
  rowId,
  onResume,
}: {
  projectId: number;
  kind: Kind;
  title: string;
  rowId?: number;
  onResume: () => void;
}) {
  const id = useId();
  const check = useQuery({
    queryKey: ["specification-save-check", projectId, kind, rowId, id, title],
    queryFn: async ({ signal }) => {
      if (rowId) return readSpecification(projectId, rowId, { signal });
      return listSpecifications(
        projectId,
        { kind, q: title, page: 1, page_size: 20 },
        { signal },
      );
    },
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const data = check.data;
  const detail = (sid: number) =>
    `${specificationHref(projectId, sid)}?kind=${kind}`;
  return (
    <SaveResultCheck
      fetching={check.isFetching}
      failed={check.isError}
      onRead={() => void check.refetch()}
      onResume={data ? onResume : undefined}
    >
      {data &&
        ("items" in data ? (
          <>
            <p>
              「{title}
              」を検索しました。登録済みの場合は再作成せず、該当する設計書を開いてください。
            </p>
            <CreationMatches
              matches={data.items.filter(
                (row) => row.kind === kind && row.title === title,
              )}
              more={data.total > data.items.length}
              detailHref={detail}
              listHref={`${specificationHref(projectId)}?kind=${kind}&view=list`}
              listLabel="設計一覧を確認"
            />
          </>
        ) : (
          <Link
            href={detail(data.id)}
            target="_blank"
            rel="noopener"
            className="underline"
          >
            保存先の第{data.version}版を確認（別タブ）
          </Link>
        ))}
    </SaveResultCheck>
  );
}

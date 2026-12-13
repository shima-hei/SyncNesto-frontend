"use client";

import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  SaveResultCheck,
  CreationMatches,
} from "@/components/shared/forms/save-result-check";
import { listRequirementsProjectsProjectIdRequirementsGet as listRequirements } from "@/lib/api/generated/requirements/requirements";

export function RequirementCreateCheck({
  projectId,
  documentId,
  title,
  onResume,
}: {
  projectId: number;
  documentId: number;
  title: string;
  onResume: () => void;
}) {
  const id = useId();
  const href = "/projects/joined/" + projectId + "/requirements/" + documentId;
  const check = useQuery({
    queryKey: ["requirement-create-check", projectId, documentId, id, title],
    queryFn: ({ signal }) =>
      listRequirements(
        projectId,
        { document_id: documentId, q: title, page: 1, page_size: 20 },
        { signal },
      ),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const data = check.data;
  return (
    <SaveResultCheck
      fetching={check.isFetching}
      failed={check.isError}
      onRead={() => void check.refetch()}
      onResume={data ? onResume : undefined}
    >
      {data && (
        <>
          <p>
            この定義書で「{title}
            」を検索しました。登録済みの場合は再作成せず、該当する要件を開いてください。
          </p>
          <CreationMatches
            matches={data.items.filter(
              (row) => row.document_id === documentId && row.title === title,
            )}
            more={data.total > data.items.length}
            detailHref={(rid) => href + "/items/" + rid}
            listHref={href + "?tab=requirements"}
            listLabel="要件一覧を確認"
          />
        </>
      )}
    </SaveResultCheck>
  );
}

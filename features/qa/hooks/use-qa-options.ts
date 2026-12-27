"use client";

import { useQuery } from "@tanstack/react-query";

import { listQaCategoriesProjectsProjectIdQaCategoriesGet as listCategories } from "@/lib/api/generated/qa/qa";
import { listRequirementDocumentsProjectsProjectIdRequirementDocumentsGet as listDocuments } from "@/lib/api/generated/requirements/requirements";

import { qaKeys } from "../lib/qa-keys";

export function useQaCategories(projectId: number, enabled = true) {
  const query = useQuery({
    queryKey: qaKeys.categories(projectId),
    queryFn: ({ signal }) => listCategories(projectId, { signal }),
    enabled,
  });
  return { ...query, categories: query.data?.items ?? [] };
}

// 要件定義書の選択肢。件数の多い案件でも先頭100件と検索で足りる想定。
export function useRequirementDocumentOptions(
  projectId: number,
  enabled: boolean,
) {
  const query = useQuery({
    queryKey: ["requirement-documents", projectId, "qa-options"],
    queryFn: ({ signal }) =>
      listDocuments(projectId, { page: 1, page_size: 100 }, { signal }),
    enabled,
  });
  return { ...query, documents: query.data?.items ?? [] };
}

"use client";

import { useQuery } from "@tanstack/react-query";

import { readQaItemProjectsProjectIdQaItemsQaIdGet as readQaItem } from "@/lib/api/generated/qa/qa";

import { qaKeys } from "../lib/qa-keys";

export function useQaItem(projectId: number, qaId: number) {
  return useQuery({
    queryKey: qaKeys.detail(projectId, qaId),
    queryFn: ({ signal }) => readQaItem(projectId, qaId, { signal }),
  });
}

import type { QueryClient } from "@tanstack/react-query";

export const qaKeys = {
  all: (projectId: number) => ["qa", projectId] as const,
  list: (projectId: number, params: Record<string, unknown>) =>
    [...qaKeys.all(projectId), "list", params] as const,
  summary: (projectId: number, params: Record<string, unknown>) =>
    [...qaKeys.all(projectId), "summary", params] as const,
  detail: (projectId: number, qaId: number) =>
    [...qaKeys.all(projectId), "detail", qaId] as const,
  comments: (projectId: number, qaId: number) =>
    [...qaKeys.all(projectId), "comments", qaId] as const,
  history: (projectId: number, qaId: number) =>
    [...qaKeys.all(projectId), "history", qaId] as const,
  links: (projectId: number, qaId: number) =>
    [...qaKeys.all(projectId), "links", qaId] as const,
  categories: (projectId: number) =>
    [...qaKeys.all(projectId), "categories"] as const,
};

// Q&Aを変えたら、案件のQ&AとHOME・自分の作業を読み直す。
export async function refreshQa(cache: QueryClient, projectId: number) {
  await Promise.all([
    cache.invalidateQueries({ queryKey: qaKeys.all(projectId) }),
    cache.invalidateQueries({ queryKey: ["home"] }),
  ]);
}

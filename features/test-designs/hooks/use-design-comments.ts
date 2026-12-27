"use client";
import { useQuery } from "@tanstack/react-query";
import { commentReadState } from "@/lib/comments/read-state";
import { listTestDesignCommentsProjectsProjectIdTestDesignsDesignIdCommentsGet as listComments } from "@/lib/api/generated/test-collaboration/test-collaboration";

export function useDesignComments(projectId: number, designId: number) {
  const query = useQuery({
    queryKey: ["test-design-comments", projectId, designId],
    queryFn: () => listComments(projectId, designId),
    staleTime: 30_000,
    retry: false,
  });
  const { unavailable } = commentReadState(query);
  return {
    unavailable,
    data: unavailable ? undefined : query.data,
    isPending: query.isPending,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isSuccess: query.isSuccess,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

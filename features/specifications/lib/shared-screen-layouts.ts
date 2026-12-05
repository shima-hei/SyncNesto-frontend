"use client";

import { useQueries } from "@tanstack/react-query";
import type {
  ScreenSpecification,
  SharedLayoutAssignment,
  WireframeArtboard,
} from "@/lib/api/generated/model";
import { readRevision } from "./api";
import { specificationKeys } from "./specification";

export function usePinnedScreenLayouts(
  projectId: number | undefined,
  layouts: SharedLayoutAssignment[],
) {
  return useQueries({
    queries: projectId
      ? layouts.map((layout) => ({
          queryKey: [
            ...specificationKeys.detail(projectId, layout.target_id),
            "revision",
            layout.version,
          ],
          queryFn: () =>
            readRevision(projectId, layout.target_id, layout.version),
          select: ({ snapshot }: Awaited<ReturnType<typeof readRevision>>) => {
            const content = snapshot.content as ScreenSpecification | undefined;
            return content?.screen_kind === "layout"
              ? (content.artboards ?? [])
              : [];
          },
          staleTime: Infinity,
        }))
      : [],
  });
}

export function sharedBoardFor(
  boards: WireframeArtboard[],
  screen: WireframeArtboard,
) {
  const defaults = boards.filter((board) => !board.state_id);
  return defaults.find((board) => board.width === screen.width) ?? defaults[0];
}

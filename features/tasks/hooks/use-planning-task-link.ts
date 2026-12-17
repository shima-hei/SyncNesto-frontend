"use client";

import type { RefObject } from "react";
import { useListNavigation } from "@/hooks/use-list-navigation";
import { useListReturnFocus } from "@/hooks/use-list-return-focus";

export function usePlanningTaskLink(
  projectId: number,
  region: RefObject<HTMLElement | null>,
  scope: string,
  ready: boolean,
) {
  const path = `/projects/joined/${projectId}`;
  const { withReturn } = useListNavigation(path + "/planning");
  const remember = useListReturnFocus(region, path + "/" + scope, ready);
  return (id: number, key = String(id)) => ({
    href: withReturn(`${path}/tasks/${id}`),
    prefetch: false,
    "data-list-return": key,
    onNavigate: () => remember(key),
  });
}

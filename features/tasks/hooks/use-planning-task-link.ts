"use client";

import type { RefObject } from "react";
import { useListNavigation } from "@/hooks/use-list-navigation";
import { useListReturnFocus } from "@/hooks/use-list-return-focus";
import { withListReturn } from "@/lib/navigation/list-return";

export function usePlanningTaskLink(
  projectId: number,
  region: RefObject<HTMLElement | null>,
  scope: string,
  ready: boolean,
  phaseTasks?: string,
) {
  const path = `/projects/joined/${projectId}`;
  const { returnTo } = useListNavigation(path + "/planning");
  const list = new URL(returnTo, "https://syncnesto.invalid");
  // The clicked row may belong to an earlier panel. Its page must also
  // open in a tab without the originating tab's expansion history.
  if (phaseTasks) list.searchParams.set("phaseTasks", phaseTasks);
  const destination = list.pathname + list.search;
  const remember = useListReturnFocus(
    region,
    path + "/" + scope,
    ready,
    "planning-",
  );
  return (id: number, key = `planning-task-${id}`) => ({
    id: key,
    href: withListReturn(`${path}/tasks/${id}`, destination + "#" + key),
    prefetch: false,
    "data-list-return": key,
    onNavigate: () => remember(key),
  });
}

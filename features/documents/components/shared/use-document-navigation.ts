"use client";

import { useListNavigation } from "@/hooks/use-list-navigation";
import { documentsHref } from "../../lib/document";

export function useDocumentNavigation(projectId: number) {
  const list = documentsHref(projectId);
  const { returnTo, withReturn } = useListNavigation(list);
  const to = (href: string) => (returnTo === list ? href : withReturn(href));
  return {
    returnTo,
    detailHref: (id: number) => to(documentsHref(projectId, id)),
    createHref: to(list + "/new"),
    editHref: (id: number) => to(documentsHref(projectId, id) + "/edit"),
  };
}

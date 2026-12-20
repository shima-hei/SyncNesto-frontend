"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";
import { useListReturnFocus } from "@/hooks/use-list-return-focus";
import {
  guestHistoryKey,
  guestHistoryScope,
  type HistoryTab,
} from "../lib/guest-history";

export function useGuestHistoryReturn(
  root: RefObject<HTMLElement | null>,
  projectId: number,
  participationId: string,
  tab: HistoryTab,
  page: number,
  ready: boolean,
) {
  const remember = useListReturnFocus(
    root,
    guestHistoryScope(projectId),
    ready,
  );
  const rememberPage = useEffectEvent((key: string) => remember(key));
  useEffect(() => {
    // Row navigation overrides this marker. Restore focus first, then keep the
    // authorized page available for another reload without selecting a row.
    if (ready && root.current) {
      rememberPage(guestHistoryKey(participationId, tab, page, "page"));
    }
  }, [ready, projectId, participationId, tab, page, root]);
  return remember;
}

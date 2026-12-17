"use client";

import { startTransition, useState, useSyncExternalStore } from "react";
import { useProjectViewKey } from "@/hooks/use-project-view-preference";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { phaseTaskPages, type PhaseTaskPage } from "../lib/planning-route";

const noSubscription = () => () => {};
const empty = () => "";

export function usePhaseTaskPages(projectId: number) {
  const { key } = useProjectViewKey(projectId, "expanded-phase-tasks");
  const [current, setCurrent] = useUrlFilterState("phaseTasks", "");
  const [local, setLocal] = useState<{ key: string; value: string }>();
  // Keep sibling panels in this tab only. Never persist selected rows or drafts.
  const saved = useSyncExternalStore(
    noSubscription,
    () => {
      if (local?.key === key) return local.value;
      try {
        return key && current ? (sessionStorage.getItem(key) ?? "") : "";
      } catch {
        return "";
      }
    },
    empty,
  );
  const pages = phaseTaskPages(current, saved);
  function change(group: string, position?: PhaseTaskPage) {
    const next = new Map(pages);
    next.delete(group);
    if (position) next.set(group, position);
    const entries = Array.from(
      next,
      ([id, { page, pageSize }]) => `${id}.${page}.${pageSize}`,
    ).reverse();
    const value = entries.join(",");
    if (key) {
      try {
        if (value) sessionStorage.setItem(key, value);
        else sessionStorage.removeItem(key);
      } catch {
        // The active panel still has its URL and the other panels stay open locally.
      }
    }
    startTransition(() => {
      setLocal({ key, value });
      setCurrent(entries[0] ?? "");
    });
  }
  return { pages, change };
}

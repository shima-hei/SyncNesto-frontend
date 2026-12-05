"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useAuth } from "@/features/auth/providers/auth-provider";
import {
  parsePhaseRecoveries,
  type PhaseRecovery,
} from "../lib/phase-action-recovery";

const event = "syncnesto:phase-recovery-changed";
const empty = "[]";

function subscribe(listener: () => void) {
  window.addEventListener(event, listener);
  return () => window.removeEventListener(event, listener);
}

function rawRecoveries(key: string) {
  try {
    return sessionStorage.getItem(key) ?? empty;
  } catch {
    return empty;
  }
}

export type PhaseRecoveryJournal = ReturnType<typeof usePhaseRecoveryJournal>;

export function usePhaseRecoveryJournal(projectId: number, canManage: boolean) {
  const { user } = useAuth();
  const key =
    canManage && user
      ? `syncnesto:phase-recovery:v1:${user.id}:${projectId}`
      : "";
  const getSnapshot = useCallback(
    () => (key ? rawRecoveries(key) : empty),
    [key],
  );
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => empty);
  const entries = useMemo(() => parsePhaseRecoveries(raw), [raw]);

  const update = useCallback(
    (change: (recoveries: PhaseRecovery[]) => PhaseRecovery[]) => {
      if (!key) return;
      try {
        const next = change(parsePhaseRecoveries(rawRecoveries(key)));
        if (next.length) sessionStorage.setItem(key, JSON.stringify(next));
        else sessionStorage.removeItem(key);
        window.dispatchEvent(new Event(event));
      } catch {
        // The open editor continues to hold the operation if storage is disabled.
      }
    },
    [key],
  );

  return {
    entries,
    store: (next: PhaseRecovery) =>
      update((items) => {
        const [safe] = parsePhaseRecoveries(JSON.stringify([next]));
        return safe
          ? [...items.filter((entry) => entry.phaseId !== safe.phaseId), safe]
          : items;
      }),
    clear: (id: string) =>
      update((items) => items.filter((entry) => entry.id !== id)),
  };
}

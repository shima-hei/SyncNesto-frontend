import { useProjectViewKey } from "@/hooks/use-project-view-preference";
import type { Kind } from "./specification";

type ListReturn = {
  scope: string;
  top: number;
  left: number;
  selected: readonly number[];
  id?: number;
  anchor?: string;
};

export function useDesignListReturnKey(projectId: number, kind: Kind) {
  return useProjectViewKey(projectId, `design-return:${kind}`).key;
}

export function rememberDesignList(key: string, state: ListReturn) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(state));
  } catch {
    // The list stays usable if session storage is unavailable.
  }
}

export function takeDesignListReturn(
  key: string,
  scope: string,
): ListReturn | undefined {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return;
    window.sessionStorage.removeItem(key);
    const state = JSON.parse(raw) as ListReturn;
    if (
      state.scope !== scope ||
      !Array.isArray(state.selected) ||
      !Number.isFinite(state.top) ||
      !Number.isFinite(state.left)
    )
      return;
    return state;
  } catch {
    // A blocked or invalid browser entry falls back to the current list.
  }
}

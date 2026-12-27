export function ganttRowHeight(
  kind: string,
  compact: boolean,
  inlineHeight: number,
) {
  if (kind === "create") return inlineHeight;
  if (kind === "task") return compact ? 66 : 33;
  return kind === "group" ? 28 : 34;
}

// A scroll frame only changes the mounted window. Column sizing observes width separately.
export function createGanttScrollStore() {
  let snapshot = { top: 0, height: 620 };
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    measure(top: number, height: number) {
      if (snapshot.top === top && snapshot.height === height) return;
      snapshot = { top, height };
      listeners.forEach((listener) => listener());
    },
  };
}

import { type ReactNode, useSyncExternalStore } from "react";

export function createDragSignal<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    read: () => value,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(next: T) {
      if (value === next) return;
      value = next;
      listeners.forEach((listener) => listener());
    },
  };
}

export function DragLayer<T>({
  source,
  children,
}: {
  source: ReturnType<typeof createDragSignal<T>>;
  children: (value: T) => ReactNode;
}) {
  return children(
    useSyncExternalStore(source.subscribe, source.read, source.read),
  );
}

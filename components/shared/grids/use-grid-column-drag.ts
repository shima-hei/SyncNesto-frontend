"use client";

import { useRef, type DragEvent } from "react";

export function useGridColumnDrag<Id extends number | string>(
  onMove: (id: Id, target: Id) => void,
) {
  const source = useRef<Id | null>(null);
  return {
    handle: (id: Id, label: string) => ({
      draggable: true,
      title: "ドラッグで列を移動",
      onDragStart(event: DragEvent<HTMLElement>) {
        source.current = id;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", label);
      },
      onDragEnd() {
        source.current = null;
      },
    }),
    target: (id: Id) => ({
      onDragOver(event: DragEvent<HTMLElement>) {
        if (source.current === null || source.current === id) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
      },
      onDrop(event: DragEvent<HTMLElement>) {
        if (source.current === null || source.current === id) return;
        event.preventDefault();
        onMove(source.current, id);
        source.current = null;
      },
    }),
  };
}

"use client";

import { useCallback, useRef, useState } from "react";

// Move the portal's host, keeping the form subtree mounted across layout changes.
export function useInspectorContent() {
  const content = useRef<HTMLDivElement | null>(null);
  const [contentNode, setContentNode] = useState<HTMLDivElement | null>(null);
  const placeContent = useCallback((host: HTMLDivElement | null) => {
    if (!host) return;
    if (!content.current) {
      content.current = document.createElement("div");
      setContentNode(content.current);
    }
    host.appendChild(content.current);
  }, []);
  const protectContent = useCallback(
    (event: { target: EventTarget | null; preventDefault: () => void }) => {
      if (
        event.target instanceof Node &&
        content.current?.contains(event.target)
      )
        event.preventDefault();
    },
    [],
  );
  return { contentNode, placeContent, protectContent };
}

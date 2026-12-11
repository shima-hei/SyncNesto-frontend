"use client";

import { useCallback, useState, type RefObject } from "react";

export function useGridViewportWidth(region: RefObject<HTMLDivElement | null>) {
  const [width, setWidth] = useState(0);
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      region.current = node;
      if (!node) return;

      const measure = () => setWidth(node.clientWidth);
      const observer = new ResizeObserver(measure);
      measure();
      observer.observe(node);

      return () => {
        observer.disconnect();
        region.current = null;
      };
    },
    [region],
  );
  return { ref, width };
}

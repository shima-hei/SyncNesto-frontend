"use client";

import { useCallback, useRef, useState } from "react";

export function useGridViewportWidth() {
  const elementRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const measureRef = useCallback((node: HTMLDivElement | null) => {
    elementRef.current = node;
    if (!node) return;

    const measure = () => setWidth(node.clientWidth);
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(node);

    return () => {
      observer.disconnect();
      elementRef.current = null;
    };
  }, []);
  return { width, elementRef, measureRef };
}

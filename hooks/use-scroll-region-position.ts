"use client";

import { useLayoutEffect, useRef } from "react";

export function useScrollRegionPosition(key: string, ready: boolean) {
  const region = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = region.current;
    if (!ready || !element) return;

    try {
      const raw = sessionStorage.getItem(key);
      const [left = 0, top = 0] = raw?.split(",").map(Number) ?? [];
      element.scrollTo(
        Number.isFinite(left) ? left : 0,
        Number.isFinite(top) ? top : 0,
      );
    } catch {
      // ブラウザーで保存できない場合も操作は継続できる。
    }

    let position = `${element.scrollLeft},${element.scrollTop}`;
    const remember = () => {
      position = `${element.scrollLeft},${element.scrollTop}`;
    };
    const save = () => {
      try {
        sessionStorage.setItem(key, position);
      } catch {
        // ブラウザーで保存できない場合は今回の位置を維持する。
      }
    };
    element.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("pagehide", save);
    return () => {
      save();
      element.removeEventListener("scroll", remember);
      window.removeEventListener("pagehide", save);
    };
  }, [key, ready]);
  return region;
}

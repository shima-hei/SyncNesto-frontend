"use client";

import type { PointerEvent } from "react";
import { useProjectViewPreference } from "@/hooks/use-project-view-preference";

export function useScreenViewPreference<T extends boolean | number | string>(
  projectId: number,
  field: string,
  initial: T,
) {
  return useProjectViewPreference<T>(projectId, field, initial, true);
}

export function useScreenPaneWidth(
  projectId: number,
  field: string,
  defaultWidth: number,
) {
  const [width, setWidth] = useScreenViewPreference(
    projectId,
    field,
    defaultWidth,
  );
  const saveResize = (event: PointerEvent<HTMLElement>) => {
    const changedWidth = parseInt(event.currentTarget.style.width, 10);
    if (changedWidth >= 150 && changedWidth <= 720 && changedWidth !== width)
      setWidth(changedWidth);
  };
  return { width, saveResize, setWidth };
}

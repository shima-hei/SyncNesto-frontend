"use client";

import { useId } from "react";
import { useResizablePaneWidth } from "@/components/shared/comments/comment-pane-resize";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useTenant } from "@/features/tenants/providers/tenant-provider";

export function useWorkPaneWidth(
  projectId: number,
  preference: string,
  bounds: { initial: number; min: number; max: number },
) {
  const pane = useId();
  const { user } = useAuth();
  const { tenant } = useTenant();
  const size = useResizablePaneWidth(
    `syncnesto:inspector-width:${user?.demo?.id ?? "normal"}:${user?.id}:${tenant?.id}:${projectId}:${preference}`,
    bounds,
  );
  return { ...size, pane, bounds, width: Math.min(bounds.max, size.width) };
}

export function protectComposition(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) event.preventDefault();
}

"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { demoViewPrefix } from "@/lib/demo/session";

const commentWidths = { initial: 400, min: 320, max: 560 };
const widthEvent = "syncnesto-pane-width";

type PaneWidths = typeof commentWidths;

function subscribeWidth(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(widthEvent, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(widthEvent, notify);
  };
}

export function useCommentPaneWidth(userId: number | undefined) {
  return useResizablePaneWidth(
    `syncnesto:comment-pane-width:${userId ?? "default"}`,
    commentWidths,
  );
}

export function useResizablePaneWidth(
  key: string,
  bounds: PaneWidths,
  previousKey?: string,
) {
  const { user } = useAuth();
  const demoId = user?.demo?.id;
  const storageKey = demoId ? demoViewPrefix(demoId) + key : key;
  const clampWidth = (width: number) =>
    Math.min(bounds.max, Math.max(bounds.min, Math.round(width)));
  const [temporaryWidth, setTemporaryWidth] = useState<number>();
  const savedWidth = useSyncExternalStore(
    subscribeWidth,
    () => {
      try {
        const storage = demoId ? sessionStorage : localStorage;
        const value = Number(
          storage.getItem(storageKey) ??
            (previousKey && !demoId ? storage.getItem(previousKey) : null),
        );
        return value > 0 && Number.isFinite(value)
          ? clampWidth(value)
          : bounds.initial;
      } catch {
        return bounds.initial;
      }
    },
    () => bounds.initial,
  );

  const width = temporaryWidth ?? savedWidth;
  return {
    width,
    setTemporaryWidth: (value: number | undefined) =>
      setTemporaryWidth(value === undefined ? undefined : clampWidth(value)),
    saveWidth: (value: number) => {
      const accepted = clampWidth(value);
      try {
        const storage = demoId ? sessionStorage : localStorage;
        storage.setItem(storageKey, String(accepted));
        window.dispatchEvent(new Event(widthEvent));
        setTemporaryWidth(undefined);
      } catch {
        setTemporaryWidth(accepted);
      }
    },
  };
}

export function CommentPaneResizeHandle({
  pane,
  width,
  setTemporaryWidth,
  saveWidth,
  className,
  label = "コメントペインの幅",
  bounds = commentWidths,
}: ReturnType<typeof useCommentPaneWidth> & {
  pane: string;
  className?: string;
  label?: string;
  bounds?: PaneWidths;
}) {
  const drag = useRef<{ pointer: number; start: number; width: number } | null>(
    null,
  );

  return (
    <div
      role="separator"
      aria-label={label}
      aria-orientation="vertical"
      aria-controls={pane}
      aria-valuemin={bounds.min}
      aria-valuemax={bounds.max}
      aria-valuenow={width}
      aria-valuetext={`${width}px`}
      tabIndex={0}
      title="ドラッグまたは矢印キーで幅を変更。Enterで初期幅に戻す"
      className={cn(
        "absolute inset-y-0 -start-1.5 z-10 w-3 cursor-col-resize touch-none outline-none select-none after:absolute after:top-1/2 after:left-1/2 after:h-8 after:w-1 after:-translate-x-1/2 after:-translate-y-1/2 after:rounded-full after:bg-border hover:after:bg-ring focus-visible:after:bg-ring",
        className,
      )}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        drag.current = {
          pointer: event.pointerId,
          start: event.clientX,
          width,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (current?.pointer === event.pointerId) {
          setTemporaryWidth(current.width + current.start - event.clientX);
        }
      }}
      onPointerUp={(event) => {
        const current = drag.current;
        if (current?.pointer === event.pointerId) {
          drag.current = null;
          saveWidth(current.width + current.start - event.clientX);
        }
      }}
      onLostPointerCapture={() => {
        if (drag.current) {
          drag.current = null;
          setTemporaryWidth(undefined);
        }
      }}
      onKeyDown={(event) => {
        const widthByKey: Record<string, number> = {
          ArrowLeft: width + 16,
          ArrowRight: width - 16,
          Home: bounds.min,
          End: bounds.max,
          Enter: bounds.initial,
        };
        const next = widthByKey[event.key];
        if (typeof next === "number") {
          event.preventDefault();
          saveWidth(next);
        }
      }}
    />
  );
}

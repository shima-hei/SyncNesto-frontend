"use client";

import { useEffect, useId, useRef, useState } from "react";

import { LinkedText } from "@/components/shared/smart-links/linked-text";
import { cn } from "@/lib/utils";

// 長いメモで一覧が見づらくならないよう、初めは3行だけ見せる。
export function TodoNote({ text }: { text: string }) {
  const id = useId();
  const body = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clipped, setClipped] = useState(false);

  // 幅の変更や、リンクの名前の取得で行数が変わるたびに測り直す。
  useEffect(() => {
    const element = body.current;
    if (!element || expanded) return;
    const measure = () =>
      setClipped(element.scrollHeight > element.clientHeight + 1);
    const resized = new ResizeObserver(measure);
    const changed = new MutationObserver(measure);
    resized.observe(element);
    changed.observe(element, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return () => {
      resized.disconnect();
      changed.disconnect();
    };
  }, [expanded, text]);

  return (
    <div className="flex flex-col items-start gap-1 text-sm text-muted-foreground">
      <p
        ref={body}
        id={id}
        className={cn(
          "whitespace-pre-wrap [overflow-wrap:anywhere]",
          !expanded && "line-clamp-3",
        )}
        // 隠れた行のリンクへキーボードで移ったときは、全文を開いて見せる。
        onFocus={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          if (
            event.currentTarget.scrollTop > 0 ||
            event.target.getBoundingClientRect().bottom > box.bottom + 1
          )
            setExpanded(true);
        }}
      >
        <LinkedText text={text} />
      </p>
      {clipped || expanded ? (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((value) => !value)}
          className="cursor-pointer rounded-sm text-xs underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {expanded ? "たたむ" : "続きを表示"}
        </button>
      ) : null}
    </div>
  );
}

"use client";

import { type ReactNode, useState } from "react";
import { ImageIcon } from "lucide-react";
import {
  allowExternalImage,
  isExternalImageAllowed,
} from "@/lib/external-images";

/** 外部の画像は、利用者が押すまで読み込まない。設置元へIPアドレスなどを伝えないため。 */
export function ExternalImageGate({
  source,
  label,
  host,
  children,
}: {
  source: string;
  label: string;
  host?: string | null;
  children: ReactNode;
}) {
  const [shown, setShown] = useState(() => isExternalImageAllowed(source));
  if (shown) return children;
  return (
    <button
      type="button"
      data-anchor-ignore=""
      data-anchor-image=""
      title="表示すると、画像の設置元にIPアドレスと閲覧した時刻が伝わります。"
      className="inline-flex max-w-full items-center gap-2 rounded-md border border-dashed bg-muted/35 px-3 py-2 text-left text-sm text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
      onClick={(event) => {
        // 画像にリンクが付いていても、移動せずに画像だけを表示する。
        event.preventDefault();
        event.stopPropagation();
        allowExternalImage(source);
        setShown(true);
      }}
    >
      <ImageIcon className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">
        <span className="font-medium text-foreground">外部の画像を表示</span>
        <span className="block text-xs">
          {label}
          {host ? `（${host}）` : ""}
        </span>
      </span>
    </button>
  );
}

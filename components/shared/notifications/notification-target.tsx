"use client";

import { useRef, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export function NotificationTarget({
  href,
  resolve,
  onNavigate,
  pending,
  className,
  children,
}: {
  /** HOMEと案件概要は従来のボタンのまま。 */
  href?: string;
  resolve: () => Promise<string | null | undefined>;
  onNavigate?: () => void;
  pending?: boolean;
  className: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const opening = useRef(false);
  const open = async (newTab: boolean) => {
    if (pending || opening.current) return;
    opening.current = true;
    try {
      // 一覧取得後に公開停止や権限変更があり得るため、既読応答の遷移先を優先する。
      const current = await resolve();
      if (!current) return;
      if (!newTab) {
        onNavigate?.();
        router.push(current);
        return;
      }
      // ゲストはタブが非表示になると認可の再確認を中止する。先に空タブを開かない。
      const tab = window.open("", "_blank");
      if (!tab) {
        toast.error(
          "新しいタブを開けませんでした。ポップアップの許可を確認してください。",
        );
        return;
      }
      tab.opener = null;
      tab.location.replace(current);
    } finally {
      opening.current = false;
    }
  };
  if (!href)
    return (
      <button
        type="button"
        disabled={pending}
        className={className}
        onClick={() => void open(false)}
      >
        {children}
      </button>
    );
  const activate = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button > 1) return;
    event.preventDefault();
    void open(
      event.button === 1 || event.metaKey || event.ctrlKey || event.shiftKey,
    );
  };
  return (
    <Link
      href={href}
      prefetch={false}
      aria-disabled={pending || undefined}
      aria-busy={pending || undefined}
      className={className}
      onClick={activate}
      onAuxClick={activate}
    >
      {children}
    </Link>
  );
}

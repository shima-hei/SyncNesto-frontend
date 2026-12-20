"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ErrorPageFrame } from "@/components/shared/feedback/error-page-frame";
import { Button } from "@/components/ui/button";
import { themeStorageKey } from "@/lib/theme";
import "./globals.css";

// This document replaces the root layout. It must be usable without app providers or the router.
export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    const root = document.documentElement;
    try {
      const preference = localStorage.getItem(themeStorageKey);
      if (preference === "dark" || preference === "light") {
        root.classList.toggle("dark", preference === "dark");
        return;
      }
    } catch {
      // The system preference is still usable when storage is unavailable.
    }
    try {
      const scheme = window.matchMedia("(prefers-color-scheme: dark)");
      const sync = () => root.classList.toggle("dark", scheme.matches);
      sync();
      scheme.addEventListener("change", sync);
      return () => scheme.removeEventListener("change", sync);
    } catch {
      // A failing media query must not prevent recovery.
    }
  }, []);
  return (
    <html lang="ja">
      <body>
        <title>ページを表示できませんでした | Syncnesto</title>
        <ErrorPageFrame
          label="Syncnesto"
          title="ページを表示できませんでした"
          description="ページを再読み込みしてください。問題が続く場合は、時間をおいてお試しください。"
        >
          <Button
            type="button"
            className="transition-none"
            onClick={() => window.location.reload()}
          >
            再読み込み
          </Button>
          {!error?.digest && (
            <Button asChild variant="outline" className="transition-none">
              <Link
                href="/"
                prefetch={false}
                onClick={(event) => {
                  if (
                    window.history.length > 1 &&
                    !event.metaKey &&
                    !event.ctrlKey &&
                    !event.shiftKey &&
                    !event.altKey
                  ) {
                    event.preventDefault();
                    window.history.back();
                  }
                }}
              >
                前の画面に戻る
              </Link>
            </Button>
          )}
        </ErrorPageFrame>
      </body>
    </html>
  );
}

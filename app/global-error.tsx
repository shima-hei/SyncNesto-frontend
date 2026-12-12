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
    try {
      const preference = localStorage.getItem(themeStorageKey);
      const dark =
        preference === "dark" ||
        (preference !== "light" &&
          window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.classList.toggle("dark", dark);
    } catch {
      // Storage or media queries can themselves have caused the original failure.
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
          <Button type="button" onClick={() => window.location.reload()}>
            再読み込み
          </Button>
          {!error?.digest && (
            <Button asChild variant="outline">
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

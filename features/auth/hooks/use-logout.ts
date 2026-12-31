"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import {
  countUserDrafts,
  removeUserDrafts,
} from "@/features/test-designs/lib/draft";
import { useLogoutUserAuthLogoutPost } from "@/lib/api/generated/auth/auth";
import { ApiError } from "@/lib/api/error";
import { isAuthSessionInvalidCode } from "@/lib/auth/session-events";
import { clearDemoData } from "@/lib/demo/session";
import { hasBrowserDrafts, removeBrowserDrafts } from "@/lib/draft/user-drafts";

import {
  cancelCurrentUserQuery,
  setCurrentUserCache,
} from "../lib/current-user-cache";
import { useAuth, useAuthQueryClient } from "../providers/auth-provider";

async function hasDrafts(userId: number) {
  try {
    return hasBrowserDrafts(userId) || (await countUserDrafts(userId)) > 0;
  } catch {
    // 保存領域を読めない環境でも、ログアウトは続ける。
    return false;
  }
}

async function discardDrafts(userId: number | undefined) {
  // 先に下書きの受付を止め、画面を離れるときの自動保存で書き戻さない。
  clearDemoData();
  if (userId === undefined) return;
  try {
    removeBrowserDrafts(userId);
  } catch {
    /* 保存領域を使えない場合は、残っている下書きもない。 */
  }
  await removeUserDrafts(userId).catch(() => undefined);
}

/**
 * 本人の操作によるログアウト。ブラウザの下書きを消し、あれば先に確認する。
 *
 * 時間切れでは下書きを残すため、この処理を通さない。
 */
export function useLogout(beforeLogout?: () => void) {
  const queryClient = useQueryClient();
  const { runLogout, user } = useAuth();
  const authQueryClient = useAuthQueryClient();
  const logoutMutation = useLogoutUserAuthLogoutPost();
  const [confirming, setConfirming] = useState(false);
  // デモの下書きは永続領域に残らない。
  const userId = user && !user.demo ? user.id : undefined;

  const run = () => {
    beforeLogout?.();
    return runLogout(async () => {
      try {
        await logoutMutation.mutateAsync();
      } catch (error) {
        // 操作した時点でログインが切れていても、本人のログアウトとして扱う。
        if (error instanceof ApiError && isAuthSessionInvalidCode(error.code))
          await discardDrafts(userId);
        throw error;
      }
      await discardDrafts(userId);
      await cancelCurrentUserQuery(authQueryClient);
      setCurrentUserCache(authQueryClient, null);
      queryClient.clear();
      authQueryClient.clear();
      window.location.replace("/login");
    });
  };
  const logout = async () => {
    if (userId !== undefined && (await hasDrafts(userId))) {
      setConfirming(true);
      return;
    }
    await run();
  };

  return {
    logout,
    isPending: logoutMutation.isPending,
    error: logoutMutation.error,
    confirmDialogProps: {
      open: confirming,
      onOpenChange: (open: boolean) => {
        if (!logoutMutation.isPending) setConfirming(open);
      },
      title: "下書きを消してログアウトしますか？",
      description:
        "このブラウザに、保存していない下書きがあります。ログアウトすると消え、元に戻せません。残す場合は、先に保存してください。",
      confirmLabel: "下書きを消してログアウト",
      destructive: true,
      isPending: logoutMutation.isPending,
      onConfirm: async () => {
        await run().catch(() => undefined);
        setConfirming(false);
      },
    },
  };
}

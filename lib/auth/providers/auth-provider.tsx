"use client";

import { createContext, useCallback, useContext } from "react";
import { useEffect, useRef } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { toast } from "sonner";

import { ApiError } from "@/lib/api/error";
import { clearDemoData, subscribeDemoEnded } from "@/lib/demo/session";
import type { CurrentUserRead } from "@/lib/api/generated/model";
import {
  isAuthSessionInvalidCode,
  subscribeAuthSessionInvalid,
} from "@/lib/auth/session-events";

import { useCurrentUser } from "../hooks/use-current-user";
import {
  cancelCurrentUserQuery,
  setCurrentUserCache,
} from "../current-user-cache";
import { CURRENT_USER_MESSAGES } from "../constants/current-user-messages";
import {
  browserLoginReturnPath,
  isGuestInvitationPath,
  isTenantInvitationPath,
  withLoginReturnTo,
} from "@/lib/auth/return-path";

type AuthContextValue = {
  authQueryClient: QueryClient;
  user: CurrentUserRead | null;
  isLoading: boolean;
  isFetching: boolean;
  isAuthenticated: boolean;
  refetchUser: ReturnType<typeof useCurrentUser>["refetchUser"];
  runLogout: (completeLogout: () => Promise<void>) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const PUBLIC_INFORMATION_PATHS = new Set(["/support", "/privacy", "/terms"]);
const PUBLIC_AUTH_PATHS = new Set([
  ...PUBLIC_INFORMATION_PATHS,
  "/login",
  "/forgot-password",
  "/reset-password",
  "/confirm-email-change",
  "/initial-password",
  "/mfa",
  "/mfa/recover",
]);
const isPublicAuthPath = (path: string) =>
  PUBLIC_AUTH_PATHS.has(path) ||
  isGuestInvitationPath(path) ||
  isTenantInvitationPath(path);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const isHandlingSessionInvalid = useRef(false);
  const isLoggingOut = useRef(false);
  const { user, isLoading, isFetching, isAuthenticated, error, refetchUser } =
    useCurrentUser(
      !pathname.startsWith("/mfa") &&
        !PUBLIC_INFORMATION_PATHS.has(pathname) &&
        !isGuestInvitationPath(pathname) &&
        !isTenantInvitationPath(pathname),
    );

  const handleSessionInvalid = useCallback(() => {
    if (isLoggingOut.current) return;
    isHandlingSessionInvalid.current = true;
    clearDemoData();

    void (async () => {
      await cancelCurrentUserQuery(queryClient);
      if (isLoggingOut.current) {
        isHandlingSessionInvalid.current = false;
        return;
      }
      setCurrentUserCache(queryClient, null);

      if (isPublicAuthPath(pathname)) return;

      toast.error(CURRENT_USER_MESSAGES.sessionExpired);

      queryClient.clear();
      window.location.replace(
        withLoginReturnTo(
          "/login?reason=session-expired",
          browserLoginReturnPath(),
        ),
      );
    })();
  }, [pathname, queryClient]);

  const runLogout = useCallback(
    async (completeLogout: () => Promise<void>) => {
      // API応答とキャッシュ破棄に遅れて届く認証エラーを、手動終了と区別する。
      isLoggingOut.current = true;
      try {
        await completeLogout();
      } catch (error) {
        isLoggingOut.current = false;
        isHandlingSessionInvalid.current = false;
        if (error instanceof ApiError && isAuthSessionInvalidCode(error.code)) {
          handleSessionInvalid();
        } else {
          void refetchUser();
        }
        throw error;
      }
    },
    [handleSessionInvalid, refetchUser],
  );

  useEffect(() => {
    if (user?.password_change_required && !isPublicAuthPath(pathname)) {
      window.location.replace(
        withLoginReturnTo("/initial-password", browserLoginReturnPath()),
      );
    }
  }, [user?.password_change_required, pathname]);

  useEffect(() => {
    return subscribeDemoEnded(() => {
      isLoggingOut.current = true;
      queryClient.clear();
      if (!PUBLIC_INFORMATION_PATHS.has(pathname)) {
        window.location.replace("/login");
      }
    });
  }, [pathname, queryClient]);

  useEffect(() => {
    const revalidateRestoredPage = (event: PageTransitionEvent) => {
      if (event.persisted && !isPublicAuthPath(window.location.pathname))
        window.location.reload();
    };
    window.addEventListener("pageshow", revalidateRestoredPage);
    return () => window.removeEventListener("pageshow", revalidateRestoredPage);
  }, []);

  useEffect(() => {
    if (user) {
      isHandlingSessionInvalid.current = false;
    }
  }, [user]);

  useEffect(() => {
    if (
      error instanceof ApiError &&
      isAuthSessionInvalidCode(error.code) &&
      !isHandlingSessionInvalid.current
    ) {
      handleSessionInvalid();
    }
  }, [error, handleSessionInvalid]);

  useEffect(() => {
    return subscribeAuthSessionInvalid(() => {
      if (isHandlingSessionInvalid.current) {
        return;
      }

      handleSessionInvalid();
    });
  }, [handleSessionInvalid]);

  return (
    <AuthContext.Provider
      value={{
        authQueryClient: queryClient,
        user,
        isLoading,
        isFetching,
        isAuthenticated,
        refetchUser,
        runLogout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider.");
  }

  return context;
}

/** Identityのキャッシュは組織ごとの業務キャッシュから独立して共有する。 */
export function useAuthQueryClient() {
  return useAuth().authQueryClient;
}

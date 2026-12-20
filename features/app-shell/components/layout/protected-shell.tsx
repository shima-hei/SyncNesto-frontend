"use client";

import { useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { isSystemAdmin } from "@/features/auth/utils/authorization";
import {
  TenantProvider,
  useTenant,
} from "@/features/tenants/providers/tenant-provider";

import { ProjectViewNavigation } from "@/features/projects/components/joined/project-view-navigation";

import { getJoinedProjectId } from "@/features/projects/constants/joined-project-navigation";

import { AppSidebar } from "./app-sidebar";
import { SiteHeader } from "../header/site-header";
import { DemoBanner } from "@/features/auth/components/shared/demo-banner";
import { isSystemPath } from "../../utils/scope";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
} from "@/components/ui/empty";
import { Button } from "@/components/ui/button";

export function ProtectedShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (isSystemPath(pathname) || pathname === "/entry") {
    return <ShellFrame scope="system">{children}</ShellFrame>;
  }
  return (
    <TenantProvider>
      <ScopedShell>{children}</ScopedShell>
    </TenantProvider>
  );
}

function ScopedShell({ children }: { children: ReactNode }) {
  const { tenant, canManageTenant } = useTenant();
  const { user } = useAuth();
  const pathname = usePathname();
  const tenantIndependent =
    pathname.startsWith("/account") ||
    pathname.startsWith("/help") ||
    pathname === "/forbidden";
  return (
    <ShellFrame scope="organization" canManageTenant={canManageTenant}>
      {tenant || tenantIndependent ? (
        children
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>所属する組織がありません</EmptyTitle>
            <EmptyDescription>
              組織管理者に所属の追加を依頼してください。
            </EmptyDescription>
          </EmptyHeader>
          {isSystemAdmin(user) ? (
            <EmptyContent>
              <Button asChild variant="outline">
                <Link href="/system">システム管理へ戻る</Link>
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      )}
    </ShellFrame>
  );
}

function ShellFrame({
  children,
  scope,
  canManageTenant,
}: {
  children: ReactNode;
  scope: "system" | "organization";
  canManageTenant?: boolean;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const joinedProject =
    scope === "organization" && getJoinedProjectId(pathname);
  const planningView = params.get("planningView");
  const designKind = params.get("kind");
  const designView = params.get("view");
  const supportsFocus =
    !!joinedProject &&
    ((pathname.endsWith("/planning") &&
      (!planningView || planningView === "gantt")) ||
      (pathname.endsWith("/specifications") &&
        (designKind === "screen" || designKind === "database") &&
        (!designView || designView === "diagram")) ||
      /\/test-designs\/\d+$/.test(pathname));
  const focusKey = supportsFocus
    ? `${pathname}:${designKind ?? ""}:${designView ?? ""}`
    : null;
  const [focusFor, setFocusFor] = useState<string | null>(null);
  const focused = focusKey !== null && focusFor === focusKey;
  return (
    <ProjectViewNavigation>
      <div className="flex min-h-svh w-full">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:border focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:outline-2 focus:outline-offset-2 focus:outline-primary"
        >
          本文へ移動
        </a>
        <AppSidebar
          scope={scope}
          canManageTenant={canManageTenant}
          compact={focused}
        />
        <div className="@container/shell flex min-w-0 flex-1 flex-col">
          <SiteHeader
            scope={scope}
            canManageTenant={canManageTenant}
            focusMode={
              focusKey
                ? {
                    active: focused,
                    toggle: () => setFocusFor(focused ? null : focusKey),
                  }
                : undefined
            }
          />
          <DemoBanner />
          <main
            id="main-content"
            tabIndex={-1}
            className="flex min-w-0 flex-1 flex-col"
          >
            {joinedProject ? (
              children
            ) : (
              <div className="@container/main flex min-w-0 flex-1 flex-col gap-4 p-4 md:gap-6 md:p-6">
                {children}
              </div>
            )}
          </main>
        </div>
      </div>
    </ProjectViewNavigation>
  );
}

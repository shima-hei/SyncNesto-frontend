"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import {
  CommandIcon,
  FolderKanbanIcon,
  MenuIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SettingsIcon,
  XIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { TenantSwitcher } from "@/features/tenants/components/tenant-switcher";
import { JoinedProjectNav } from "@/features/projects/components/joined/joined-project-nav";
import { getJoinedProjectId } from "@/features/projects/constants/joined-project-navigation";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

import {
  mainNavigation,
  managementNavigation,
} from "../../constants/navigation";
import {
  getVisibleNavigationItems,
  isNavigationItemActive,
} from "../../utils/navigation";
import { AppNavigationLink } from "../navigation/app-navigation-link";

type Scope = "system" | "organization";
type Props = { scope: Scope; canManageTenant?: boolean };

const railControl =
  "flex h-auto min-h-12 w-full flex-col gap-1 px-0.5 py-1.5 text-[0.625rem] leading-tight md:min-h-14 [&_svg]:size-5";
const mobileControl =
  "flex h-11 w-full justify-start gap-3 px-3 text-sm [&_svg]:size-5";

function subscribeHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

const sidebarPreferenceChanged = "syncnesto:sidebar-preference-changed";

function subscribeSidebarPreference(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(sidebarPreferenceChanged, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(sidebarPreferenceChanged, callback);
  };
}

export function AppSidebar({
  compact,
  ...props
}: Props & { compact?: boolean }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const projectId =
    props.scope === "organization" ? getJoinedProjectId(pathname) : null;
  const storageKey =
    user && !user.demo ? `syncnesto:sidebar:v1:${user.id}` : null;
  const readExpanded = useCallback(() => {
    try {
      return !storageKey || localStorage.getItem(storageKey) !== "collapsed";
    } catch {
      return true;
    }
  }, [storageKey]);
  const storedExpanded = useSyncExternalStore(
    subscribeSidebarPreference,
    readExpanded,
    () => true,
  );
  const [sessionExpanded, setSessionExpanded] = useState<boolean | null>(null);
  const expanded = !compact && (sessionExpanded ?? storedExpanded);
  const toggleLabel = expanded ? "サイドバーを折りたたむ" : "サイドバーを展開";

  function toggleSidebar() {
    if (!storageKey) {
      setSessionExpanded(!expanded);
      return;
    }
    try {
      localStorage.setItem(storageKey, expanded ? "collapsed" : "expanded");
      window.dispatchEvent(new Event(sidebarPreferenceChanged));
    } catch {
      // 保存できない環境では現在のセッションで扱う。
      setSessionExpanded(!expanded);
    }
  }

  return (
    <aside
      data-app-sidebar={expanded ? "expanded" : "collapsed"}
      className={cn(
        "sticky top-0 hidden h-svh shrink-0 flex-col overflow-y-auto overscroll-contain border-r bg-sidebar px-2 text-sidebar-foreground md:flex",
        expanded ? "w-52" : "w-16",
      )}
    >
      <div className="flex min-h-12 shrink-0 items-center justify-between gap-1">
        {expanded && (
          <AppNavigationLink
            href={props.scope === "system" ? "/system" : "/"}
            className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring"
          >
            <CommandIcon className="size-4 shrink-0" aria-hidden />
            Syncnesto
          </AppNavigationLink>
        )}
        {!compact && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className={cn(!expanded && "mx-auto")}
            aria-expanded={expanded}
            aria-label={toggleLabel}
            title={toggleLabel}
            onClick={toggleSidebar}
          >
            {expanded ? (
              <PanelLeftCloseIcon aria-hidden />
            ) : (
              <PanelLeftOpenIcon aria-hidden />
            )}
          </Button>
        )}
      </div>
      <NavigationLinks {...props} expanded={expanded} />
      {projectId &&
        (expanded ? (
          <JoinedProjectNav key={projectId} projectId={projectId} />
        ) : (
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className={railControl}
                aria-label="案件メニューを開く"
              >
                <FolderKanbanIcon aria-hidden />
                案件内
              </Button>
            </PopoverTrigger>
            <PopoverContent
              side="right"
              align="start"
              className="max-h-[var(--radix-popover-content-available-height)] w-52 overflow-auto bg-sidebar p-2"
            >
              <JoinedProjectNav key={projectId} projectId={projectId} />
            </PopoverContent>
          </Popover>
        ))}
    </aside>
  );
}

export function MobileAppNavigation(props: Props) {
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const pathname = usePathname();
  const projectId =
    props.scope === "organization" ? getJoinedProjectId(pathname) : null;

  return (
    <Sheet open={open && isMobile} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="shrink-0 md:hidden"
          aria-label="共通メニューを開く"
        >
          <MenuIcon aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        showCloseButton={false}
        className="flex w-64 max-w-[85vw] flex-col gap-2 p-2"
      >
        <SheetHeader className="flex flex-row items-center justify-between px-3 py-2">
          <SheetTitle>共通メニュー</SheetTitle>
          <SheetDescription className="sr-only">
            アプリ全体の画面へ移動します。
          </SheetDescription>
          <SheetClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="共通メニューを閉じる"
            >
              <XIcon aria-hidden />
            </Button>
          </SheetClose>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <NavigationLinks
            {...props}
            mobile
            expanded
            onSelect={() => setOpen(false)}
          />
          {projectId && (
            <JoinedProjectNav
              key={projectId}
              projectId={projectId}
              onSelect={() => setOpen(false)}
            />
          )}
        </div>
        {props.scope === "organization" && (
          <div className="px-3 pb-2 sm:hidden">
            <TenantSwitcher />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function NavigationLinks({
  scope,
  canManageTenant = false,
  mobile = false,
  expanded = false,
  onSelect,
}: Props & { mobile?: boolean; expanded?: boolean; onSelect?: () => void }) {
  const pathname = usePathname();
  const hash = useSyncExternalStore(
    subscribeHash,
    () => window.location.hash,
    () => "",
  );
  const { user } = useAuth();
  const items = getVisibleNavigationItems(
    scope === "system" ? managementNavigation : mainNavigation,
    user,
  );
  const control = mobile
    ? mobileControl
    : expanded
      ? "flex h-8 w-full justify-start gap-2 px-2 text-sm [&_svg]:size-4"
      : railControl;
  const settingActive = [
    "/account",
    "/organization",
    "/projects/management",
  ].some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  return (
    <nav
      aria-label="アプリ共通ナビゲーション"
      className="flex shrink-0 flex-col gap-0.5 pb-2"
    >
      {items.map(({ href, title, icon: Icon }) => {
        if (!href) return null;
        const isWork = pathname === "/" && hash === "#my-work";
        const active =
          href === "/#my-work"
            ? isWork
            : (href !== "/" || !isWork) &&
              (href === "/projects/joined"
                ? pathname.startsWith("/projects/joined")
                : isNavigationItemActive({ href }, pathname));
        const link = (
          <Button
            asChild
            variant="ghost"
            className={cn(
              control,
              active &&
                "bg-sidebar-accent font-semibold text-sidebar-accent-foreground",
            )}
          >
            <AppNavigationLink
              href={href}
              aria-current={active ? "page" : undefined}
              onClick={onSelect}
              title={title}
            >
              <Icon aria-hidden />
              <span>{title}</span>
            </AppNavigationLink>
          </Button>
        );
        return expanded ? (
          <div key={href}>{link}</div>
        ) : (
          <Tooltip key={href}>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{title}</TooltipContent>
          </Tooltip>
        );
      })}
      {scope === "organization" && (
        <div className="mt-auto">
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className={cn(
                  control,
                  settingActive &&
                    "bg-sidebar-accent font-semibold text-sidebar-accent-foreground",
                )}
              >
                <SettingsIcon aria-hidden />
                設定
              </Button>
            </PopoverTrigger>
            <PopoverContent
              aria-label="設定"
              side={mobile ? "top" : "right"}
              align="end"
              className="flex w-48 flex-col gap-1 p-1"
            >
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="justify-start"
              >
                <AppNavigationLink href="/account" onClick={onSelect}>
                  アカウント
                </AppNavigationLink>
              </Button>
              {canManageTenant && (
                <>
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="justify-start"
                  >
                    <AppNavigationLink href="/organization" onClick={onSelect}>
                      メンバー・組織設定
                    </AppNavigationLink>
                  </Button>
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="justify-start"
                  >
                    <AppNavigationLink
                      href="/projects/management"
                      onClick={onSelect}
                    >
                      プロジェクト管理
                    </AppNavigationLink>
                  </Button>
                </>
              )}
            </PopoverContent>
          </Popover>
        </div>
      )}
    </nav>
  );
}

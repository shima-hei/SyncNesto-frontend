"use client";

import type { MouseEvent, ReactNode, Ref } from "react";
import { usePathname } from "next/navigation";
import {
  BracesIcon,
  DatabaseIcon,
  LayoutDashboardIcon,
  MonitorIcon,
} from "lucide-react";

import {
  ContextSidebar,
  type ContextNavItem,
  type ContextSidebarHandle,
} from "@/components/shared/layout/context-sidebar";
import type { SidebarPreference } from "@/components/shared/layout/context-sidebar-preference";
import { canViewProjectFeature } from "@/features/auth/utils/authorization";
import { useProjectSidebarScope } from "@/features/projects/components/joined/project-context-sidebar";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { specificationHref, type Kind } from "../../lib/specification";

export const designViews = {
  screen: [
    ["diagram", "全体構成"],
    ["list", "画面一覧"],
    ["layouts", "共通レイアウト"],
  ],
  api: [
    ["tree", "APIツリー"],
    ["output", "取込・出力"],
  ],
  database: [
    ["diagram", "ER図"],
    ["list", "テーブル一覧"],
    ["dictionary", "データ辞書"],
    ["output", "DDL"],
  ],
} as const;

const groups = [
  { id: "screen", label: "画面設計", icon: MonitorIcon },
  { id: "api", label: "API設計", icon: BracesIcon },
  { id: "database", label: "DB設計", icon: DatabaseIcon },
] as const;

export function DesignContextSidebar({
  projectId,
  kind,
  view,
  locationKey,
  children,
  sidebarRef,
  previousMode,
  previousWidth,
  hoverDisabled,
  screenTree,
  onNavigate,
}: {
  projectId: number;
  kind?: Kind;
  view?: string;
  locationKey?: string;
  children?: ReactNode;
  sidebarRef?: Ref<ContextSidebarHandle>;
  previousMode?: SidebarPreference;
  previousWidth?: number;
  hoverDisabled?: boolean;
  screenTree?: boolean;
  onNavigate?: (
    event: MouseEvent<HTMLAnchorElement>,
    href: string,
    nextKind?: Kind,
    nextView?: string,
  ) => void;
}) {
  const pathname = usePathname();
  const scope = useProjectSidebarScope(projectId, "design");
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  if (!canViewProjectFeature(currentProjectRole)) return null;
  const base = specificationHref(projectId);
  const items: ContextNavItem[] = [
    {
      id: "overview",
      label: "設計概要",
      icon: LayoutDashboardIcon,
      href: base,
      current: kind ? undefined : "page",
      onClick: (event) => onNavigate?.(event, base),
    },
    ...groups.map(({ id, label, icon }) => {
      const active = kind === id;
      return {
        id,
        label,
        icon,
        active,
        content: (
          <>
            {!(active && id === "screen" && screenTree) && (
              <ul className="space-y-0.5 px-1 py-1">
                {designViews[id].map(([value, name]) => {
                  const href = `${base}?kind=${id}&view=${value}`;
                  const current =
                    active &&
                    (view ? view === value : designViews[id][0][0] === value);
                  return (
                    <li key={value}>
                      <a
                        href={href}
                        aria-current={current ? "page" : undefined}
                        className="flex min-h-8 items-center rounded-md border-s-2 border-transparent px-2 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current=page]:border-s-primary aria-[current=page]:bg-accent aria-[current=page]:font-semibold"
                        onClick={(event) =>
                          onNavigate?.(event, href, id, value)
                        }
                      >
                        {name}
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
            {active && children}
          </>
        ),
      };
    }),
  ];

  return (
    <ContextSidebar
      key={scope}
      label="設計の画面"
      items={items}
      scope={scope}
      locationKey={locationKey ?? pathname}
      sidebarRef={sidebarRef}
      previousMode={previousMode}
      previousWidth={previousWidth}
      hoverDisabled={hoverDisabled}
    />
  );
}

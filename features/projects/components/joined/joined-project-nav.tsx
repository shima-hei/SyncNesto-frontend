"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronRightIcon,
  SettingsIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react";

import { AppNavigationLink } from "@/features/app-shell/components/navigation/app-navigation-link";
import {
  canManageProjectMembers,
  canUpdateDocument,
  canViewProjectFeature,
} from "@/features/auth/utils/authorization";
import { specificationKeys } from "@/features/specifications/lib/specification";
import { readSpecificationProjectsProjectIdSpecificationsSpecificationIdGet as readSpecification } from "@/lib/api/generated/specifications/specifications";
import { cn } from "@/lib/utils";

import {
  defaultProjectNavigation,
  designSubviewLinks,
  planningSubviewLinks,
  planningViewFromQuery,
  getJoinedProjectHref,
  getProjectSection,
  getProjectSectionHref,
  getSpecificationId,
  isJoinedProjectNavigationActive,
  projectNavigationSections,
  projectSubviewLinks,
} from "../../constants/joined-project-navigation";
import { useCurrentProjectRole } from "../../hooks/use-current-project-role";
import { useProject } from "../../hooks/use-project";
import { useProjectViewNavigation } from "./project-view-navigation";

const linkStyle =
  "flex min-h-8 min-w-0 items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring";
const activeStyle =
  "bg-sidebar-accent font-semibold text-sidebar-accent-foreground";

export function JoinedProjectNav({
  projectId,
  onSelect,
}: {
  projectId: number;
  onSelect?: React.MouseEventHandler<HTMLAnchorElement>;
}) {
  const pathname = usePathname();
  const { currentProjectRole, isLoading } = useCurrentProjectRole(projectId);
  const { project } = useProject(projectId);
  if (isLoading) return <div aria-busy="true" className="h-8" />;
  if (!canViewProjectFeature(currentProjectRole)) return null;

  return (
    <ProjectNavigation
      projectId={projectId}
      project={project}
      pathname={pathname}
      canManage={canManageProjectMembers(currentProjectRole)}
      canOpenTrash={canUpdateDocument(currentProjectRole)}
      onSelect={onSelect}
    />
  );
}

function ProjectNavigation({
  projectId,
  project,
  pathname,
  canManage,
  canOpenTrash,
  onSelect,
}: {
  projectId: number;
  project: ReturnType<typeof useProject>["project"];
  pathname: string;
  canManage: boolean;
  canOpenTrash: boolean;
  onSelect?: React.MouseEventHandler<HTMLAnchorElement>;
}) {
  const params = useSearchParams();
  const handlers = useProjectViewNavigation();
  const navigation = project?.navigation ?? defaultProjectNavigation;
  const activeSection = getProjectSection(pathname, projectId);
  // 詳細画面のURLは種類を持たないため、開いている設計書から判断する。
  const specificationId = getSpecificationId(pathname, projectId);
  const specification = useQuery({
    queryKey: specificationKeys.detail(projectId, specificationId ?? 0),
    queryFn: ({ signal }) =>
      readSpecification(projectId, specificationId ?? 0, { signal }),
    enabled: specificationId !== null,
    retry: false,
  });
  const designKind =
    specificationId === null
      ? (params.get("kind") ?? "all")
      : specification.data?.content.type;

  const management = [
    { path: "members", label: "メンバー", icon: UsersIcon },
    ...(canOpenTrash
      ? [{ path: "trash", label: "ごみ箱", icon: Trash2Icon }]
      : []),
    ...(canManage
      ? [{ path: "navigation", label: "案件メニュー設定", icon: SettingsIcon }]
      : []),
  ];

  const entries = navigation.items.flatMap(({ key, placement }) => {
    const section = projectNavigationSections.find(
      (candidate) => candidate.key === key,
    );
    if (!section || placement === "hidden") return [];
    const Icon = section.icon;
    const href = getProjectSectionHref(projectId, section, navigation);
    const active = activeSection === key;
    const children =
      key === "requirements" || key === "tests" || key === "tasks"
        ? projectSubviewLinks[key]
        : key === "design"
          ? designSubviewLinks.map(({ value, label }) => ({
              path:
                value === "all"
                  ? "specifications"
                  : `specifications?kind=${value}`,
              label,
              view: value,
              current: designKind === value,
            }))
          : key === "planning"
            ? planningSubviewLinks.map(({ value, label }) => ({
                path:
                  value === "gantt"
                    ? "planning"
                    : `planning?planningView=${value}`,
                label,
                view: value,
                current:
                  planningViewFromQuery(
                    params.get("planningView"),
                    params.get("effortView"),
                  ) === value,
              }))
            : [];
    const onNavigation: React.MouseEventHandler<HTMLAnchorElement> = (
      event,
    ) => {
      const view = event.currentTarget.dataset.projectView;
      if (
        active &&
        view &&
        (key === "design" || key === "planning") &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        event.button === 0
      ) {
        const handler = handlers?.get(key);
        if (handler?.projectId === projectId) {
          event.preventDefault();
          handler.navigate(view);
        }
      }
      onSelect?.(event);
    };
    return [
      {
        placement,
        active,
        node: (
          <li key={key} className="relative">
            <AppNavigationLink
              href={href}
              data-project-view={
                key === "design"
                  ? "all"
                  : key === "planning"
                    ? "gantt"
                    : undefined
              }
              onClick={onNavigation}
              className={cn(
                linkStyle,
                children.length > 0 && "mr-9",
                active && activeStyle,
              )}
              aria-current={
                active ? (pathname === href ? "page" : "location") : undefined
              }
            >
              <Icon aria-hidden className="size-4 shrink-0" />
              {section.label}
            </AppNavigationLink>
            {children.length > 0 && (
              <details className="group" open={active}>
                <summary
                  aria-label={`${section.label}のメニュー`}
                  className="absolute top-0 right-0 grid size-8 cursor-pointer list-none place-items-center rounded-md hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden"
                >
                  <ChevronRightIcon
                    aria-hidden
                    className="size-4 group-open:rotate-90"
                  />
                </summary>
                <ul className="ml-4 border-l pl-1.5">
                  {children.map((child) => {
                    const { path, label } = child;
                    const view = "view" in child ? child.view : undefined;
                    const childHref = getJoinedProjectHref(projectId, path);
                    const relatedPaths =
                      path === "fixed-approvals"
                        ? ["requirement-workflow"]
                        : path === "requirements"
                          ? [
                              "requirement-verifications",
                              "requirement-verdicts",
                            ]
                          : [];
                    const current =
                      "current" in child
                        ? active && child.current
                        : isJoinedProjectNavigationActive(
                            pathname,
                            childHref,
                            projectId,
                          ) ||
                          relatedPaths.some((prefix) =>
                            isJoinedProjectNavigationActive(
                              pathname,
                              getJoinedProjectHref(projectId, prefix),
                              projectId,
                            ),
                          );
                    return (
                      <li key={path}>
                        <AppNavigationLink
                          href={childHref}
                          data-project-view={view}
                          className={cn(linkStyle, current && activeStyle)}
                          aria-current={
                            current
                              ? pathname === childHref ||
                                (view && pathname === childHref.split("?")[0])
                                ? "page"
                                : "location"
                              : undefined
                          }
                          onClick={onNavigation}
                        >
                          {label}
                        </AppNavigationLink>
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}
          </li>
        ),
      },
    ];
  });

  return (
    <nav
      aria-label="プロジェクト内ナビゲーション"
      className="border-t border-sidebar-border py-2"
    >
      <p
        className="mb-1 truncate px-2 text-xs font-medium text-muted-foreground"
        title={project?.name}
      >
        {project?.name ?? "案件"}
      </p>
      <ul className="space-y-0.5">
        {entries
          .filter(({ placement }) => placement === "primary")
          .map(({ node }) => node)}
      </ul>
      <details
        open={
          entries.some(
            ({ placement, active }) => placement !== "primary" && active,
          ) ||
          management.some(({ path }) =>
            isJoinedProjectNavigationActive(
              pathname,
              getJoinedProjectHref(projectId, path),
              projectId,
            ),
          )
        }
      >
        <summary
          className={cn(
            linkStyle,
            "group cursor-pointer list-none [&::-webkit-details-marker]:hidden",
          )}
        >
          <ChevronRightIcon
            aria-hidden
            className="size-4 shrink-0 group-open:rotate-90"
          />
          その他の案件メニュー
        </summary>
        <ul className="ml-4 space-y-0.5 border-l pl-1.5">
          {entries
            .filter(({ placement }) => placement !== "primary")
            .map(({ node }) => node)}
          {management.map(({ path, label, icon: Icon }) => {
            const href = getJoinedProjectHref(projectId, path);
            const active = isJoinedProjectNavigationActive(
              pathname,
              href,
              projectId,
            );
            return (
              <li key={path}>
                <AppNavigationLink
                  href={href}
                  onClick={onSelect}
                  className={cn(linkStyle, active && activeStyle)}
                  aria-current={
                    active
                      ? pathname === href
                        ? "page"
                        : "location"
                      : undefined
                  }
                >
                  <Icon aria-hidden className="size-4 shrink-0" />
                  {label}
                </AppNavigationLink>
              </li>
            );
          })}
        </ul>
      </details>
      {navigation.items.some(
        ({ key, placement }) => key === activeSection && placement === "hidden",
      ) && (
        <p className="px-2 py-1 text-xs text-muted-foreground">
          現在の画面は案件メニューで非表示に設定されています。
        </p>
      )}
    </nav>
  );
}

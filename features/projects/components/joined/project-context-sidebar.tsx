"use client";

import { REQUIREMENT_DOCUMENT_TABS } from "@/features/requirements/lib/requirement-document-tabs";
import type { ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  ClipboardCheckIcon,
  ClipboardListIcon,
  FileTextIcon,
  FlaskConicalIcon,
  ListTreeIcon,
} from "lucide-react";
import {
  ContextSidebar,
  type ContextNavItem,
} from "@/components/shared/layout/context-sidebar";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { canViewProjectFeature } from "@/features/auth/utils/authorization";
import { useTenant } from "@/features/tenants/providers/tenant-provider";
import { useCurrentProjectRole } from "../../hooks/use-current-project-role";
import {
  getJoinedProjectHref,
  getProjectSection,
  isJoinedProjectNavigationActive,
  projectSubviewLinks,
} from "../../constants/joined-project-navigation";

export function useProjectSidebarScope(projectId: number, feature: string) {
  const { user } = useAuth();
  const { tenant } = useTenant();
  return user && tenant
    ? [user.demo?.id ?? "normal", user.id, tenant.id, projectId, feature].join(
        ":",
      )
    : "";
}

const contextLinks = {
  requirements: [FileTextIcon, ClipboardCheckIcon],
  tests: [ClipboardListIcon, FlaskConicalIcon],
} as const;

export function ProjectContextSidebar({
  projectId,
  documentOutline,
}: {
  projectId: number;
  documentOutline?: ReactNode;
}) {
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  const documentOverview =
    /\/requirements\/\d+$/.test(pathname) &&
    !REQUIREMENT_DOCUMENT_TABS.some(
      (value) => value !== "overview" && value === tab,
    );
  const section = getProjectSection(pathname, projectId);
  const scope = useProjectSidebarScope(projectId, section ?? "");
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  if (
    (section !== "requirements" && section !== "tests") ||
    !canViewProjectFeature(currentProjectRole) ||
    (documentOverview && !documentOutline)
  )
    return null;

  const activeAt = (path: string) =>
    isJoinedProjectNavigationActive(
      pathname,
      getJoinedProjectHref(projectId, path),
      projectId,
    );
  const items = projectSubviewLinks[section].map(
    ({ path, label }, index): ContextNavItem => {
      const href = getJoinedProjectHref(projectId, path);
      const active =
        activeAt(path) ||
        (path === "fixed-approvals" && activeAt("requirement-workflow")) ||
        (path === "requirements" &&
          ["requirement-verifications", "requirement-verdicts"].some(activeAt));

      return {
        id: path,
        label,
        href,
        icon: contextLinks[section][index],
        current: active ? (pathname === href ? "page" : "location") : undefined,
      };
    },
  );

  if (documentOutline)
    items.push({
      id: "document-outline",
      label: "この文書の目次",
      icon: ListTreeIcon,
      active: true,
      content: documentOutline,
    });

  return (
    <ContextSidebar
      key={scope}
      scope={scope}
      label={section === "requirements" ? "要件の画面" : "テストの画面"}
      items={items}
      locationKey={pathname}
      sticky
    />
  );
}

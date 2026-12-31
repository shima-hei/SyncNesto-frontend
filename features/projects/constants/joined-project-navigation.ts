import type { ProjectNavigation } from "@/lib/api/generated/model";
import {
  CalendarRangeIcon,
  FilesIcon,
  FileTextIcon,
  FlaskConicalIcon,
  LayersIcon,
  LayoutDashboardIcon,
  ListChecksIcon,
} from "lucide-react";

export const projectNavigationSections = [
  {
    key: "overview",
    label: "概要",
    icon: LayoutDashboardIcon,
    paths: ["", "activities"],
  },
  {
    key: "requirements",
    label: "要件",
    icon: FileTextIcon,
    paths: [
      "requirements",
      "fixed-approvals",
      "requirement-workflow",
      "requirement-verifications",
      "requirement-verdicts",
    ],
  },
  { key: "design", label: "設計", icon: LayersIcon, paths: ["specifications"] },
  // キーは案件メニュー設定の保存値なので変えない（表示名だけ作業管理にする）。
  {
    key: "tasks",
    label: "作業管理",
    icon: ListChecksIcon,
    paths: ["tasks", "todos", "qa"],
  },
  {
    key: "planning",
    label: "計画",
    icon: CalendarRangeIcon,
    paths: ["planning"],
  },
  {
    key: "tests",
    label: "テスト",
    icon: FlaskConicalIcon,
    paths: ["test-designs", "test-cases"],
  },
  {
    key: "documents",
    label: "資料",
    icon: FilesIcon,
    paths: ["documents", "artifact-releases", "artifact-publications"],
  },
] as const;

export type ProjectSection = (typeof projectNavigationSections)[number];

export const defaultProjectNavigation: ProjectNavigation = {
  items: projectNavigationSections.map(({ key }) => ({
    key,
    placement: "primary",
  })),
  requirements_view: "requirements",
  tests_view: "test-designs",
};

export const projectSubviewLinks = {
  requirements: [
    { path: "requirements", label: "要件定義書" },
    { path: "fixed-approvals", label: "レビュー・承認一覧" },
  ],
  tests: [
    { path: "test-designs", label: "テスト設計書" },
    { path: "test-cases", label: "テストケース" },
  ],
  tasks: [
    { path: "tasks", label: "タスク" },
    { path: "todos", label: "ToDo" },
    { path: "qa", label: "Q&A" },
  ],
} as const;

export const designSubviewLinks = [
  { value: "all", label: "設計概要" },
  { value: "screen", label: "画面設計" },
  { value: "api", label: "API設計" },
  { value: "database", label: "DB設計" },
] as const;

export const planningSubviewLinks = [
  { value: "gantt", label: "ガント" },
  { value: "dependencies", label: "前提・依存" },
  { value: "phases", label: "工程管理" },
  { value: "estimate", label: "工数見積" },
  { value: "summary", label: "工数分析" },
] as const;

export function planningViewFromQuery(
  view: string | null,
  effort: string | null,
) {
  const candidate = view === "effort" ? (effort ?? "phases") : view;
  return (
    planningSubviewLinks.find(({ value }) => value === candidate)?.value ??
    "gantt"
  );
}

export function getProjectSection(pathname: string, projectId: number) {
  return projectNavigationSections.find((section) =>
    section.paths.some((path) =>
      isJoinedProjectNavigationActive(
        pathname,
        getJoinedProjectHref(projectId, path),
        projectId,
      ),
    ),
  )?.key;
}

export function getProjectSectionHref(
  projectId: number,
  section: ProjectSection,
  navigation: ProjectNavigation,
) {
  let target: string = section.paths[0];
  if (section.key === "requirements")
    target = navigation.requirements_view ?? target;
  if (section.key === "tests") target = navigation.tests_view ?? target;
  return getJoinedProjectHref(projectId, target);
}

export function getJoinedProjectHref(projectId: number, path = "") {
  return `/projects/joined/${projectId}${path ? `/${path}` : ""}`;
}

export function getJoinedProjectId(pathname: string): number | null {
  const match = /^\/projects\/joined\/([1-9]\d*)(?:\/|$)/.exec(pathname);
  const id = match ? Number(match[1]) : 0;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function getSpecificationId(
  pathname: string,
  projectId: number,
): number | null {
  const base = getJoinedProjectHref(projectId, "specifications/");
  if (!pathname.startsWith(base)) return null;
  const segment = pathname.slice(base.length).split("/", 1)[0];
  return /^[1-9]\d*$/.test(segment) ? Number(segment) : null;
}

export function isJoinedProjectNavigationActive(
  pathname: string,
  href: string,
  projectId: number,
): boolean {
  if (href === getJoinedProjectHref(projectId)) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

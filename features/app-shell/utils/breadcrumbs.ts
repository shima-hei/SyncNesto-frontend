export type BreadcrumbItem = {
  label: string;
  href?: string;
  dynamicType?: "project" | (typeof RESOURCE_SEGMENTS)[string]["type"];
  dynamicId?: number;
  workflowId?: string;
};

export type NamedResource = {
  id?: number | string;
  kind?: string;
  title?: string;
  name?: string;
  project_id?: number;
  requirement?: { id: number; title: string; document_id: number };
};

export function breadcrumbResourceLabel(
  item: BreadcrumbItem,
  record: NamedResource,
  projectId: number | null,
  documentId?: number,
) {
  if (
    !projectId ||
    (record.project_id != null && record.project_id !== projectId)
  )
    return;
  if (item.workflowId) {
    if (record.id !== item.workflowId || record.project_id !== projectId)
      return;
    if (record.kind === "formal_approval") return "正式承認";
    if (record.kind === "review") return "レビュー";
    return;
  }
  if (!item.dynamicId || !item.dynamicType) return;
  if (item.dynamicType === "requirement") {
    const requirement = record.requirement;
    if (
      requirement?.id === item.dynamicId &&
      documentId &&
      requirement.document_id === documentId
    )
      return requirement.title;
    return;
  }
  if (record.id !== item.dynamicId) return;
  if (
    item.dynamicType === "project"
      ? record.id !== projectId
      : record.project_id !== projectId
  )
    return;
  return record.title ?? record.name;
}

const RESOURCE_SEGMENTS: Record<
  string,
  {
    label: string;
    type:
      | "task"
      | "requirement-document"
      | "requirement"
      | "specification"
      | "test-design"
      | "document"
      | "qa";
  }
> = {
  tasks: { label: "タスク詳細", type: "task" },
  requirements: { label: "要件定義書詳細", type: "requirement-document" },
  items: { label: "要件詳細", type: "requirement" },
  specifications: { label: "設計書詳細", type: "specification" },
  "test-designs": { label: "テスト設計書詳細", type: "test-design" },
  documents: { label: "ドキュメント詳細", type: "document" },
  qa: { label: "Q&A詳細", type: "qa" },
};

const SEGMENT_LABELS: Record<string, string> = {
  account: "アカウント",
  activities: "最近の動き",
  "artifact-releases": "固定版と添付",
  "artifact-publications": "公開内容を確認",
  "fixed-approvals": "合意・承認",
  "audit-logs": "監査ログ",
  documents: "ドキュメント",
  specifications: "設計",
  forbidden: "アクセス権限なし",
  help: "ヘルプ",
  joined: "プロジェクト",
  management: "プロジェクト管理",
  members: "メンバー",
  "my-work": "自分の作業",
  navigation: "案件メニュー設定",
  notifications: "通知",
  organization: "組織",
  tenants: "全体の組織管理",
  projects: "プロジェクト",
  planning: "計画",
  qa: "Q&A",
  todos: "ToDo",
  requirements: "要件定義書",
  search: "横断検索",
  system: "システム管理",
  tasks: "タスク",
  trash: "ごみ箱",
  "test-cases": "テストケース",
  "test-designs": "テスト設計書",
  users: "全体のユーザー管理",
};

const TECHNICAL_SEGMENTS = new Set([
  "items",
  "requirement-workflow",
  "requirement-verifications",
  "requirement-verdicts",
]);
const LINK_DISABLED_SEGMENTS = new Set(["projects"]);

export const getBreadcrumbItems = (pathname: string): BreadcrumbItem[] => {
  if (pathname === "/") {
    return [{ label: "ホーム" }];
  }

  const segments = pathname.split("/").filter(Boolean);
  const items = segments.reduce<BreadcrumbItem[]>(
    (currentItems, segment, index) => {
      if (segment === "projects" && segments[index + 1] === "joined")
        return currentItems;
      if (segment === "projects" && segments[index + 1] === "management")
        return [...currentItems, { label: "現在の組織" }];
      const href = `/${segments.slice(0, index + 1).join("/")}`;
      const previousSegment = segments[index - 1];
      const nextItem = getBreadcrumbItemForSegment({
        segment,
        previousSegment,
        href,
      });

      return nextItem ? [...currentItems, nextItem] : currentItems;
    },
    [],
  );

  return items.length ? markLastItemAsCurrent(items) : [{ label: "Syncnesto" }];
};

export const getProjectIdFromBreadcrumbItems = (
  items: readonly BreadcrumbItem[],
) => {
  return (
    items.find((item) => item.dynamicType === "project")?.dynamicId ?? null
  );
};

const getBreadcrumbItemForSegment = ({
  segment,
  previousSegment,
  href,
}: {
  segment: string;
  previousSegment?: string;
  href: string;
}): BreadcrumbItem | null => {
  if (TECHNICAL_SEGMENTS.has(segment)) {
    return null;
  }

  if (segment === "new") {
    return {
      label: getNewPageLabel(previousSegment),
    };
  }

  if (segment === "edit") {
    return {
      label: "編集",
    };
  }

  if (isNumericSegment(segment)) {
    return getDynamicBreadcrumbItem({ segment, previousSegment, href });
  }
  if (
    previousSegment === "requirement-workflow" &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(segment)
  ) {
    return { label: "レビュー", workflowId: segment };
  }
  if (
    previousSegment === "requirement-verifications" &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(segment)
  ) {
    return { label: "要件の確認表" };
  }
  if (
    previousSegment === "requirement-verdicts" &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(segment)
  ) {
    return { label: "要件の最終判断" };
  }
  if (
    previousSegment === "fixed-approvals" &&
    /^[0-9a-f-]{36}$/i.test(segment)
  ) {
    return { label: "判断対象・履歴", href };
  }

  return {
    label: SEGMENT_LABELS[segment] ?? formatUnknownSegment(segment),
    href: LINK_DISABLED_SEGMENTS.has(segment) ? undefined : href,
  };
};

const getDynamicBreadcrumbItem = ({
  segment,
  previousSegment,
  href,
}: {
  segment: string;
  previousSegment?: string;
  href: string;
}): BreadcrumbItem | null => {
  const id = Number(segment);

  if (isProjectIdSegment(previousSegment)) {
    return {
      label: "プロジェクト詳細",
      href,
      dynamicType: "project",
      dynamicId: id,
    };
  }

  if (previousSegment === "users") {
    return {
      label: "ユーザー詳細",
      href,
    };
  }

  if (previousSegment === "tenants") {
    return { label: "組織詳細", href };
  }

  const resource = previousSegment && RESOURCE_SEGMENTS[previousSegment];
  if (resource) {
    return {
      label: resource.label,
      href,
      dynamicType: resource.type,
      dynamicId: id,
    };
  }
  return null;
};

const getNewPageLabel = (previousSegment?: string) => {
  const labels: Record<string, string> = {
    items: "要件登録",
    management: "プロジェクト登録",
    requirements: "要件定義書登録",
    specifications: "設計書を作成",
    users: "ユーザー登録",
  };

  return previousSegment ? (labels[previousSegment] ?? "登録") : "登録";
};

const isProjectIdSegment = (previousSegment?: string) => {
  return previousSegment === "joined" || previousSegment === "management";
};

const isNumericSegment = (segment: string) => {
  return /^\d+$/.test(segment);
};

const formatUnknownSegment = (segment: string) => {
  return segment
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

const markLastItemAsCurrent = (items: BreadcrumbItem[]) => {
  return items.map((item, index) =>
    index === items.length - 1 ? { ...item, href: undefined } : item,
  );
};

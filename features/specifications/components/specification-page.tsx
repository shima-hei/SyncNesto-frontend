"use client";

import { defaultDesignTab } from "@/features/specifications/lib/design-view";
import Link from "next/link";
import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useState,
  type RefObject,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/layout/page-header";
import { ArtifactReleaseLink } from "@/features/artifact-releases/components/artifact-release-link";
import { ArtifactPublicationLink } from "@/features/artifact-publications/components/artifact-publication-link";
import { ActivityPanel } from "@/components/shared/detail/activity-panel";
import { ResponsiveInspector } from "@/components/shared/detail/responsive-inspector";
import { useInspectorRegistration } from "@/components/shared/detail/inspector-form-guard";
import { draftTraversal } from "@/components/shared/navigation/draft-traversal";
import { useGridViewportWidth } from "@/hooks/use-grid-viewport-width";
import { SourceCommentTabs } from "@/features/artifact-publications/components/source-comment-tabs";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { SaveStatus } from "@/components/shared/forms/save-status";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { DraftRestoreDialog } from "@/components/shared/dialogs/draft-restore-dialog";
import { ConflictResolutionDialog } from "@/components/shared/dialogs/conflict-resolution-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DesignImplementationBadges,
  ImplementConfirmDialog,
  useImplementationStatus,
} from "./workspace/design-implementation-status";
import {
  DesignRevisionActions,
  RevisionViewSwitch,
} from "./workspace/design-revision-actions";
import { DesignRevisionChanges } from "./workspace/design-revision-changes";
import {
  ChangedValueNote,
  EditComparisonProvider,
  RevisionEditBand,
  WordingConfirmDialog,
} from "./workspace/design-revision-editing";
import { DesignStatusBadge } from "./workspace/design-status-badge";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  canCreateDocument,
  canUpdateDocument,
  canDeleteDocument,
  canReviewRequirement,
} from "@/features/auth/utils/authorization";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useFormDraft } from "@/hooks/use-form-draft";
import { createDraftScope } from "@/lib/draft/draft-key";
import { ApiError } from "@/lib/api/error";
import { getConflictCurrent, getConflictFields } from "@/lib/api/conflict";
import { cn } from "@/lib/utils";
import {
  SectionLinks,
  sectionTargetClass,
} from "@/components/shared/navigation/section-links";
import { formatDateTime } from "@/lib/format/date";
import type {
  SpecificationApprovalRequestRead,
  SpecificationRead,
  SpecificationReadStatus,
  RelatedDraftCreate,
  ScreenSpecification,
} from "@/lib/api/generated/model";
import {
  readSpecification,
  updateSpecification,
  updateStatus,
  readApprovalRequest,
  deleteSpecification,
  readRevision,
  listLinks,
} from "../lib/api";
import {
  changedTargets,
  revisionView,
  wordingConcerns,
  type EditPurpose,
  type RevisionView,
} from "../lib/design-revision";
import { isPlanned } from "../lib/implementation-status";
import { proxyApprovalSummary } from "../lib/proxy-approval";
import {
  specificationComments,
  specificationHistory,
} from "../lib/specification-activity-queries";
import {
  initialValues,
  kindLabels,
  reviewElementId,
  reviewPathLabel,
  specificationCode,
  specificationHref,
  specificationKeys,
  type Kind,
  type Values,
  type DesignReviewQuote,
  type DesignReviewTarget,
} from "../lib/specification";
import {
  designKey,
  createRelatedDesignDraft,
  readDesignApiUses,
  readDesignCollections,
  readDesignDiagram,
  readMemberships,
  readSharedLayoutUses,
  screenKinds,
  updateMemberships,
} from "../lib/workspace";
import { designListHref, designRevisionSearch } from "../lib/design-navigation";
import { ScreenGroupOptions } from "./workspace/screen-list-popovers";
import { mergeSpecifications, sameSpecificationValues } from "../lib/merge";
import { CompactScreenCreate } from "./workspace/screen-create-pane";
import { SpecificationForm } from "./specification-form";
import { SpecificationReview } from "./specification-review";
import { SpecificationLinks } from "./specification-links";
import { RelatedSpecifications } from "./related-specifications";
import {
  RelatedQaCountButton,
  RelatedQaSection,
} from "@/features/qa/components/sections/related-qa-section";
import { QaActionDialog } from "@/features/qa/components/sections/qa-action-dialog";
import {
  DesignDetails,
  ScreenElementField,
  ScreenEventSteps,
  triggerExample,
  designTabs,
  detailsTab,
} from "./workspace/design-details";
import { DesignImpactPanel, DesignMappings } from "./workspace/design-impact";
import { DesignFormats } from "./workspace/design-formats";
import { useScreenViewPreference } from "../lib/screen-view-preference";
import { DesignDetailShell } from "./workspace/design-detail-shell";
import { DesignDetailOutline } from "./workspace/design-detail-outline";
import { ScreenNavigation } from "./workspace/screen-navigation";
import { ApiUseSummary } from "./workspace/screen-api-use";
import { ApiMergePanel } from "./workspace/api-merge-panel";
import { ScreenRepresentativePreview } from "./workspace/screen-representative-preview";
import {
  ScreenDesignWorkspace,
  type LayoutKind,
} from "./workspace/screen-design-workspace";
import { ScreenApiSection } from "./workspace/screen-api-section";
import { ScreenRelatedWorkspace } from "./workspace/screen-related-workspace";
import { SharedLayoutUses } from "./workspace/shared-layout-uses";
import {
  FixedDesignDependencies,
  type DesignSnapshot,
} from "./workspace/fixed-design-dependencies";

export function SpecificationPage({
  projectId,
  id,
  kind = "api",
  inline = false,
  routeRole,
  onGuard,
  workspaceActions,
  outlinePane,
}: {
  projectId: number;
  id?: number;
  mode?: "create" | "view" | "edit";
  kind?: Kind;
  inline?: boolean;
  routeRole?: ReturnType<typeof useCurrentProjectRole>;
  onGuard?: (guard: (() => boolean) | null) => void;
  workspaceActions?: ReactNode;
  outlinePane?: { target: HTMLElement | null; onSelect: () => void };
}) {
  const localRole = useCurrentProjectRole(projectId, !routeRole);
  const role = routeRole ?? localRole;
  const { currentProjectRole, isLoading } = role;
  const query = useQuery({
    queryKey: specificationKeys.detail(projectId, id ?? 0),
    queryFn: () => readSpecification(projectId, id!),
    enabled: Boolean(id),
    // 詳細ルートでは親が設計書と権限を購読している。
    refetchOnMount: !routeRole,
    retry: false,
  });
  const createParams = useSearchParams();
  const canCreate = canCreateDocument(currentProjectRole);
  const groups = useQuery({
    queryKey: [...designKey(projectId), "collections", "group"],
    queryFn: ({ signal }) =>
      readDesignCollections(projectId, { kind: "group" }, { signal }),
    enabled: !id && kind === "screen" && canCreate,
    retry: false,
  });
  if (isLoading || (id && query.isPending))
    return <p role="status">設計書を読み込み中…</p>;
  if (
    query.error instanceof ApiError &&
    [403, 404].includes(query.error.status)
  ) {
    const denied = query.error.status === 403;
    const origin = createParams.get("kind");
    const href = inline
      ? designListHref(projectId, kind, createParams, false)
      : origin === "screen" || origin === "api" || origin === "database"
        ? designListHref(projectId, origin, createParams, true)
        : specificationHref(projectId);
    return (
      <section className="space-y-2 rounded-md border p-3" role="alert">
        <p>
          {denied
            ? "この設計を閲覧する権限がありません。"
            : "指定された設計を確認できません。設計の削除やURL変更を確認してください。"}
        </p>
        <Button asChild size="sm" variant="outline">
          <Link href={href}>
            {inline
              ? kind === "screen"
                ? "画面一覧に戻る"
                : "API一覧に戻る"
              : "設計一覧に戻る"}
          </Link>
        </Button>
      </section>
    );
  }
  if (query.error)
    return (
      <DataLoadError
        error={query.error}
        resourceName="設計書"
        isRetrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  if (!id)
    return canCreateDocument(currentProjectRole) ? (
      <div className="space-y-4">
        <PageHeader title={`${kindLabels[kind]}を作成`} />
        {kind === "screen" ? (
          groups.isPending ? (
            <p role="status">機能グループを読み込み中…</p>
          ) : groups.isError ? (
            <DataLoadError
              error={groups.error}
              isRetrying={groups.isFetching}
              resourceName="機能グループ"
              onRetry={() => void groups.refetch()}
            />
          ) : (
            <CompactScreenCreate
              projectId={projectId}
              canEdit={canUpdateDocument(currentProjectRole)}
              group={
                groups.data.some(
                  (group) => group.id === createParams.get("group"),
                )
                  ? (createParams.get("group") ?? "")
                  : ""
              }
              groups={groups.data}
              fromList={createParams.get("from") === "list"}
              unclassified={createParams.get("unclassified") === "1"}
            />
          )
        ) : (
          <SpecificationForm key={kind} projectId={projectId} kind={kind} />
        )}
      </div>
    ) : (
      <p role="alert">設計書を作成する権限がありません。</p>
    );
  if (!query.data) return null;
  const merged =
    query.data.content.type === "api" && !!query.data.content.superseded_by_id;
  return (
    <DesignEditor
      key={id}
      projectId={projectId}
      row={query.data}
      inline={inline}
      onGuard={onGuard}
      workspaceActions={workspaceActions}
      outlinePane={outlinePane}
      canEdit={canUpdateDocument(currentProjectRole) && !merged}
      canRegisterParts={canCreateDocument(currentProjectRole)}
      canDelete={canDeleteDocument(currentProjectRole)}
      canApprove={canReviewRequirement(currentProjectRole)}
      projectRoleKey={currentProjectRole?.role?.key ?? null}
      roleFailure={
        role.error instanceof ApiError && role.error.status === 403 ? (
          <p role="alert" className="text-sm">
            案件の権限を確認できないため、閲覧専用で表示しています。
          </p>
        ) : (
          role.error && (
            <DataLoadError
              resourceName="案件の権限情報"
              error={role.error}
              isRetrying={role.isFetching}
              onRetry={() => void role.refetch()}
            />
          )
        )
      }
    />
  );
}

function SpecificationActions({
  condensed,
  trigger,
  children,
}: {
  condensed: boolean;
  trigger: RefObject<HTMLButtonElement | null>;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  if (!condensed)
    return (
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {children}
      </div>
    );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button ref={trigger} size="sm" variant="outline" className="ml-auto">
          レビュー・履歴ほか
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label="設計の補助操作"
        className="items-start"
        align="end"
        onClick={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("button,a")
          )
            setOpen(false);
        }}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

type Draft = {
  values: Values;
  original: Values;
  version: number;
  purpose?: EditPurpose | null;
};
function focusedLayout(content: ScreenSpecification, path: string | null) {
  if (!path) return undefined;
  const parts = path.split("/");
  const kind: LayoutKind | undefined =
    parts[1] === "artboards"
      ? "wireframe"
      : parts[1] === "mockups"
        ? "html"
        : parts[1] === "layout_images"
          ? "image"
          : parts[1] === "annotations"
            ? content.annotations?.find((item) => item.id === parts[2])
                ?.target_kind
            : undefined;
  return kind ? { kind, target: path } : undefined;
}
const screenTabs = [
  ["content", "画面設計"],
  ["spec", "画面仕様書"],
  ["links", "関連・影響"],
] as const;
const screenSections = [
  ["basic", "基本情報"],
  ["layout", "画面レイアウト"],
  ["fields", "項目定義"],
  ["events", "イベント・遷移"],
  ["api", "利用API・要求"],
  ["references", "画面参照"],
  ["states", "状態・権限"],
  ["pending", "未確定事項"],
  ["evidence", "実装参照・調査根拠"],
] as const;

function DesignEditor({
  projectId,
  row,
  canEdit,
  canRegisterParts,
  canDelete,
  canApprove,
  projectRoleKey,
  roleFailure,
  inline,
  onGuard,
  workspaceActions,
  outlinePane,
}: {
  projectId: number;
  row: SpecificationRead;
  canEdit: boolean;
  canRegisterParts: boolean;
  canDelete: boolean;
  canApprove: boolean;
  projectRoleKey: string | null;
  roleFailure: ReactNode;
  inline: boolean;
  onGuard?: (guard: (() => boolean) | null) => void;
  workspaceActions?: ReactNode;
  outlinePane?: { target: HTMLElement | null; onSelect: () => void };
}) {
  const router = useRouter();
  const params = useSearchParams();
  const returnView = params.get("from");
  const workspaceHref = designListHref(projectId, row.kind, params, !inline);
  const returnLabel = inline
    ? row.kind === "screen"
      ? "画面一覧"
      : "API一覧"
    : returnView === "list"
      ? row.kind === "screen"
        ? "画面一覧"
        : row.kind === "api"
          ? "API一覧"
          : "テーブル一覧"
      : returnView === "dictionary"
        ? "データ辞書"
        : returnView === "diagram" && row.kind === "database"
          ? "ER図"
          : kindLabels[row.kind];
  const cache = useQueryClient();
  const { user } = useAuth();
  const {
    draft,
    setDraft,
    conflict,
    setConflict,
    initial,
    current,
    original,
    dirty,
  } = useDesignDraft(row);
  const planned = isPlanned(row);
  const [chosenPurpose, setPurpose] = useState<EditPurpose | null>(null);
  // 改修予定がある間は、記載の直しも改修案に含める。
  const purpose: EditPurpose | null =
    row.implementation_status !== "implemented"
      ? null
      : chosenPurpose || dirty
        ? planned
          ? "revision"
          : (chosenPurpose ?? "revision")
        : null;
  // 実装済みの設計は目的を選んでから、廃止した設計は状態を戻してから編集する。
  const controlled =
    row.implementation_status === "implemented" ||
    row.implementation_status === "deprecated";
  const canEditContent = canEdit && (!controlled || Boolean(purpose) || dirty);
  const view = planned ? revisionView(params.get("rev")) : "after";
  const liveRevision = useQuery({
    queryKey: [
      ...specificationKeys.detail(projectId, row.id),
      "revision",
      row.implemented_version,
    ],
    queryFn: () => readRevision(projectId, row.id, row.implemented_version!),
    enabled: planned && (view !== "after" || purpose === "revision"),
    retry: false,
  });
  const live = useMemo(
    () =>
      liveRevision.data &&
      initialValues(
        row.kind,
        liveRevision.data.snapshot as unknown as SpecificationRead,
      ),
    [liveRevision.data, row.kind],
  );
  const compared = planned ? live : original;
  const [wordingDoubts, setWordingDoubts] = useState<string[] | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const successorId =
    row.content.type === "api" ? row.content.superseded_by_id : undefined;
  const {
    tabs,
    specSection,
    supplementary,
    tab,
    selectedTab,
    retainedSection,
    tabList,
    detailTrigger,
    detailWidth,
    measureDetail,
  } = useEditorTabs(row, params);
  const [treeOpen, setTreeOpen] = useState<boolean>();
  const [specOpened, setSpecEditing] = useState(false);
  const specEditing = canEditContent && (controlled || specOpened);
  const [definitionEditing, setDefinitionEditing] = useState(false);
  const [selectedPreviewField, setSelectedPreviewField] = useState<string>();
  const [layoutMode, setLayoutMode] = useState<
    | {
        kind: LayoutKind;
        target?: string;
      }
    | undefined
  >(() =>
    row.content.type === "screen"
      ? focusedLayout(row.content, params.get("focus"))
      : undefined,
  );
  const [lastScreen, setLastScreen] = useScreenViewPreference<string>(
    projectId,
    "last-screen",
    "",
  );
  useEffect(() => {
    if (
      row.kind !== "screen" ||
      inline ||
      !["content", "spec", "links"].includes(tab)
    )
      return;
    const next = `${row.id}/${tab}`;
    if (lastScreen !== next) setLastScreen(next);
  }, [inline, lastScreen, row.id, row.kind, setLastScreen, tab]);
  const [target, setTarget] = useState<DesignReviewTarget | null>(() => {
    const path = params.get("review");
    return !inline && canEdit && path && path.length <= 300 ? { path } : null;
  });
  const [internalRequest, setInternalRequest] = useState(0);
  const [reviewDirty, setReviewDirty] = useState(false);
  const [reviewSending, setReviewSending] = useState(false);
  const [sharedDirty, setSharedDirty] = useState(false);
  const unsent = reviewDirty || sharedDirty;
  const activityOpen =
    supplementary === "review" || supplementary === "history";
  const [activityMode, setActivityMode] = useState<"all" | "comments">(
    "comments",
  );
  const focused = params.get("focus");
  const [focusedQuote, setFocusedQuote] = useState<DesignReviewQuote>();
  const requestedVersion = Number(params.get("version"));
  const requestedHistoryVersion =
    Number.isSafeInteger(requestedVersion) && requestedVersion >= 1
      ? requestedVersion
      : undefined;
  const [deleting, setDeleting] = useState(false);
  const [approving, setApproving] = useState(false);
  const [proxyRequest, setProxyRequest] =
    useState<SpecificationApprovalRequestRead | null>(null);
  const {
    groupPickerOpen,
    setGroupPickerOpen,
    groupDraft,
    setGroupDraft,
    memberships,
    collections,
    groups,
    selectedGroups,
  } = useDesignGroupPicker(projectId, row);
  const drafts = useFormDraft<Draft>({
    userId: canEdit ? user?.id : undefined,
    scope: createDraftScope(
      "design-workspace",
      row.kind,
      "update",
      projectId,
      row.id,
    ),
    values: {
      ...(draft ?? {
        values: initial,
        original: initial,
        version: row.version,
      }),
      purpose,
    },
    initialValues: {
      values: original,
      original,
      version: draft?.version ?? row.version,
      purpose,
    },
    onRestore: ({ purpose: restored, ...value }) => {
      setDraft(value);
      setPurpose(restored ?? null);
    },
  });
  const refresh = async (saved?: SpecificationRead) => {
    if (saved)
      cache.setQueryData(specificationKeys.detail(projectId, row.id), saved);
    await Promise.all([
      cache.invalidateQueries({ queryKey: specificationKeys.all(projectId) }),
      cache.invalidateQueries({ queryKey: designKey(projectId) }),
    ]);
  };
  const relatedSave = useMutation({
    mutationFn: (
      input: Omit<RelatedDraftCreate, "source_id" | "source" | "kind">,
    ) =>
      createRelatedDesignDraft(projectId, {
        ...input,
        source_id: row.id,
        source: {
          ...current,
          title: current.title.trim(),
          version: draft?.version ?? row.version,
          change_kind: purpose ?? undefined,
        },
        kind: "api",
      }),
    onSuccess: async (result) => {
      drafts.clearDraft();
      setDraft(null);
      setConflict(null);
      await refresh(result.source);
    },
    onError: (error) =>
      setConflict(getConflictCurrent<SpecificationRead>(error)),
  });
  const groupSave = useMutation({
    mutationFn: (value: { ids: string[]; version: number }) =>
      updateMemberships(projectId, row.id, {
        group_ids: value.ids,
        version: value.version,
      }),
    onSuccess: async (saved) => {
      setGroupDraft(undefined);
      await refresh(saved);
    },
  });
  function acknowledgeSaved(result: SpecificationRead, submitted: Values) {
    const latest = initialValues(row.kind, result);
    drafts.clearDraft();
    setDraft((existing) =>
      existing && !sameSpecificationValues(existing.values, submitted)
        ? {
            values: mergeSpecifications(submitted, existing.values, latest)
              .values,
            original: latest,
            version: result.version,
          }
        : null,
    );
    setConflict(null);
    setDefinitionEditing(false);
    setPurpose(null);
  }
  const saveInFlight = useRef(false);
  const primaryAction = useRef<HTMLButtonElement>(null);
  const verifyAction = useRef<HTMLButtonElement>(null);
  const [checkingSave, setCheckingSave] = useState(false);
  const saved = useMutation({
    mutationFn: ({
      values,
      version,
      purpose,
    }: {
      values: Values;
      version: number;
      purpose: EditPurpose | null;
    }) =>
      updateSpecification(projectId, row.id, {
        ...values,
        title: values.title.trim(),
        version,
        change_kind: purpose ?? undefined,
      }),
    onSuccess: async (result, submitted) => {
      acknowledgeSaved(result, submitted.values);
      if (submitted.purpose)
        toast.success(
          submitted.purpose === "wording"
            ? "記載を保存しました。「実装済み」のままです。"
            : isPlanned(result)
              ? `改修案を保存しました。今の実装との違いは${result.change_count}件です。`
              : "保存しました。今の実装と同じ内容のため、改修予定はありません。",
        );
      await refresh(result);
    },
    onError: (error) =>
      setConflict(getConflictCurrent<SpecificationRead>(error)),
    onSettled: () => {
      saveInFlight.current = false;
    },
  });
  const saveFailure = saved.error ? mutationFailure(saved.error) : undefined;
  async function reconcileSave() {
    const attempt = saved.variables;
    if (!attempt || checkingSave) return;
    setCheckingSave(true);
    try {
      const latest = await readSpecification(projectId, row.id);
      if (verifyAction.current === document.activeElement) {
        primaryAction.current?.focus();
      }
      if (latest.version === attempt.version) {
        saved.reset();
        return;
      }
      const expected = {
        ...attempt.values,
        title: attempt.values.title.trim(),
      };
      if (!sameSpecificationValues(expected, initialValues(row.kind, latest))) {
        setConflict(latest);
        saved.reset();
        return;
      }
      acknowledgeSaved(latest, attempt.values);
      saved.reset();
      await refresh(latest);
    } catch {
      toast.error("保存結果を取得できませんでした。再度確認してください。");
    } finally {
      setCheckingSave(false);
    }
  }
  const status = useMutation({
    mutationFn: ({
      status,
      acknowledged,
      proxyReason,
    }: {
      status: SpecificationReadStatus;
      acknowledged?: boolean;
      proxyReason?: string;
    }) =>
      updateStatus(projectId, row.id, {
        version: row.version,
        status,
        pending_api_acknowledged: acknowledged,
        proxy_reason: proxyReason,
      }),
    onSuccess: (result) => {
      setApproving(false);
      return refresh(result);
    },
    onError: () => setApproving(false),
  });
  const reviewSnapshot = useQuery({
    queryKey: [
      ...specificationKeys.detail(projectId, row.id),
      "revision",
      row.version,
    ],
    queryFn: () => readRevision(projectId, row.id, row.version),
    enabled: canApprove && row.kind === "screen" && row.status === "in_review",
  });
  const reviewDesign = reviewSnapshot.data?.snapshot as unknown as
    DesignSnapshot | undefined;
  const pendingApis =
    reviewDesign?.dependencies?.filter(
      (item) => item.api_contract?.defined === false,
    ).length ?? 0;
  const reviewedApiVersions = new Map(
    reviewDesign?.dependencies
      ?.filter((item) => item.kind === "api")
      .map((item) => [item.id, item.version]),
  );
  const pendingRequirements =
    reviewDesign?.content.type === "screen"
      ? (reviewDesign.content.actions ?? [])
          .flatMap((action) => action.steps ?? [])
          .flatMap((step) =>
            (step.api_use?.items ?? []).filter(
              (item) =>
                !item.contract_path ||
                item.contract_version !==
                  reviewedApiVersions.get(step.specification_id ?? 0),
            ),
          ).length
      : 0;
  const needsApiConfirmation =
    pendingApis > 0 ||
    pendingRequirements > 0 ||
    (row.kind === "screen" && reviewSnapshot.isError);
  const apiConfirmation = reviewSnapshot.isError
    ? "レビュー版のAPI状況を取得できませんでした。画面仕様の承認を続ける場合は、関連するAPIを確認してください。"
    : `レビュー版に契約未確定のAPIが${pendingApis}件、対応先が未確定の利用要求が${pendingRequirements}件あります。確認結果は画面の承認版に記録されます。`;
  // 表示後に届いた依頼も反映するため、承認の操作ごとに確認する。
  const approve = useMutation({
    mutationFn: () => readApprovalRequest(projectId, row.id),
    onSuccess: (request) => {
      if (request?.requires_proxy_reason) {
        // 押したボタンはメニューと一緒に消えるため、閉じた後の戻り先を移しておく。
        detailTrigger.current?.focus();
        setProxyRequest(request);
      } else if (needsApiConfirmation) setApproving(true);
      else status.mutate({ status: "approved" });
    },
  });
  const deleted = useMutation({
    mutationFn: () =>
      deleteSpecification(projectId, row.id, { version: row.version }),
    onSuccess: async () => {
      await refresh();
      router.push(workspaceHref);
    },
  });
  const links = useQuery({
    queryKey: [...specificationKeys.detail(projectId, row.id), "links"],
    queryFn: () => listLinks(projectId, row.id),
    enabled: deleting || (row.kind === "screen" && tab === "spec"),
  });
  const deleteReferences = useQuery({
    queryKey: [
      ...specificationKeys.detail(projectId, row.id),
      "delete-references",
      row.version,
    ],
    queryFn: async () => {
      if (row.kind === "api") {
        const uses = await readDesignApiUses(projectId, row.id, {
          page_size: 1,
        });
        return `このAPIは${uses.screen_count}画面・${uses.total}処理から参照されています。利用要求は${uses.requirement_count ?? 0}件です。参照元にはレビュー中が${uses.reviewing_screen_count ?? 0}画面、承認済みが${uses.approved_screen_count ?? 0}画面あります。`;
      }
      const [diagram, layoutUses] = await Promise.all([
        readDesignDiagram(projectId, {
          kind: "screen",
          screen_id: row.id,
          include_references: true,
        }),
        row.content.type === "screen" && row.content.screen_kind === "layout"
          ? readSharedLayoutUses(projectId, row.id, { page_size: 1 })
          : undefined,
      ]);
      const transitions = diagram.edges.filter(
        (edge) => edge.target_id === row.id && edge.source_id !== row.id,
      ).length;
      return [
        `表示範囲では他画面からの遷移が${transitions}件あります。`,
        layoutUses &&
          `この共通レイアウトを${layoutUses.total}画面で適用しています。`,
      ]
        .filter(Boolean)
        .join("");
    },
    enabled: deleting && row.kind !== "database",
  });
  const checkingDeletion =
    links.isPending || (row.kind !== "database" && deleteReferences.isPending);
  const deletionDescription = checkingDeletion
    ? "関連と参照元を確認しています。"
    : [
        links.isError
          ? "直接関連を取得できませんでした。"
          : `直接関連する成果物は${links.data?.length ?? 0}件です。`,
        deleteReferences.isError
          ? "参照元を取得できませんでした。"
          : deleteReferences.data,
        "ごみ箱に移動すると図と検索の表示対象から外れます。",
      ]
        .filter(Boolean)
        .join("");
  useEffect(() => {
    if (!dirty && !groupDraft && !unsent) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty, groupDraft, unsent]);
  useEffect(() => {
    if (
      !focused ||
      supplementary === "history" ||
      (tab !== detailsTab(row.kind, focused) &&
        !(row.kind === "api" && tab === "contract") &&
        !(row.kind === "screen" && tab === "spec"))
    )
      return;
    const frame = requestAnimationFrame(() => {
      const element = document.getElementById(reviewElementId(focused));
      element?.scrollIntoView({ block: "center" });
      element?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focused, row.kind, tab, supplementary]);
  useEffect(() => {
    if (!specSection || focused) return;
    const frame = requestAnimationFrame(() =>
      document
        .getElementById(`screen-spec-${specSection}`)
        ?.scrollIntoView({ block: "start" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [specSection, focused]);
  const chooseTab = (value: string, focus?: string, version?: number) => {
    // Start the requested first read alongside navigation. Mounted queries
    // own subsequent refreshes, including changes of version or permissions.
    if (!activityOpen && !unsent && user?.user_type === "internal") {
      if (value === "review") {
        const options = specificationComments(projectId, row.id);
        if (!cache.getQueryState(options.queryKey))
          void cache.prefetchInfiniteQuery(options);
      } else if (value === "history") {
        const options = specificationHistory(projectId, row.id);
        if (!cache.getQueryState(options.queryKey))
          void cache.prefetchQuery(options);
      }
    }
    const next = new URLSearchParams(window.location.search);
    next.set("tab", value);
    if (["links", "impact", "review", "history"].includes(value))
      next.set("section", retainedSection);
    else next.delete("section");
    if (focus) next.set("focus", focus);
    else next.delete("focus");
    // 変更点は設計全体の表示のため、タブを選んだら本文へ戻す。
    if (
      next.get("rev") === "diff" &&
      !["links", "impact", "review", "history"].includes(value)
    )
      next.delete("rev");
    if (version) next.set("version", String(version));
    else if (value !== "history") next.delete("version");
    const base = specificationHref(projectId, inline ? undefined : row.id);
    window.history.pushState(null, "", `${base}?${next}`);
  };
  const chooseView = (next: RevisionView) => {
    const search = new URLSearchParams(window.location.search);
    if (next === "after") search.delete("rev");
    else search.set("rev", next);
    window.history.pushState(null, "", `${window.location.pathname}?${search}`);
  };
  const review = (path: string, context?: string | DesignReviewQuote) => {
    if (reviewDirty) {
      toast.info(
        "入力中の指摘を投稿またはキャンセルしてから、指摘先を変更してください。",
      );
      setInternalRequest((value) => value + 1);
      chooseTab("review");
      return;
    }
    if (dirty) {
      toast.info("指摘を登録する前に設計を保存してください。");
      return;
    }
    setTarget({
      path,
      quote: typeof context === "object" ? context : undefined,
    });
    setInternalRequest((value) => value + 1);
    chooseTab("review");
  };
  const comparison = conflict
    ? mergeSpecifications(original, current, initialValues(row.kind, conflict))
    : null;
  const comparisonEntries = Object.entries(comparison?.conflicts ?? {});
  const canRequest =
    row.status === "draft" || row.status === "changes_requested";
  const identifier =
    current.content.type === "screen"
      ? current.content.route
      : current.content.type === "api"
        ? `${current.content.method ?? ""} ${current.content.path ?? ""}`.trim()
        : current.content.physical_name;
  const [cellDirty, setCellDirty] = useState(false);
  const { register } = useInspectorRegistration(setCellDirty);
  const hasUnsaved = dirty || Boolean(groupDraft) || unsent || cellDirty;
  const savePending = saved.isPending || groupSave.isPending || reviewSending;
  const allowDeparture = useCallback(() => {
    if (savePending) {
      toast.info("保存が完了してから移動してください。");
      return false;
    }
    return (
      !hasUnsaved ||
      window.confirm(
        unsent
          ? "未送信のコメントがあります。入力中の内容を破棄してこの画面を離れますか？"
          : "未保存の変更があります。この画面を離れますか？",
      )
    );
  }, [hasUnsaved, savePending, unsent]);
  useEffect(() => {
    if (!hasUnsaved && !savePending) return;
    const traverse = (event: NavigateEvent) => {
      const target = draftTraversal(event, location);
      if (!target) return;
      // 同一の設計内の目次・履歴では本文と未送信コメントが保持される。
      if (!cellDirty && target.url.pathname === location.pathname) {
        const current = new URL(location.href);
        if (
          !inline ||
          ["kind", "api", "screen", "view"].every(
            (key) =>
              target.url.searchParams.get(key) ===
              current.searchParams.get(key),
          )
        )
          return;
      }
      if (!allowDeparture()) event.preventDefault();
    };
    window.navigation?.addEventListener("navigate", traverse);
    return () => window.navigation?.removeEventListener("navigate", traverse);
  }, [allowDeparture, hasUnsaved, savePending, inline, cellDirty]);
  useEffect(() => {
    if (!onGuard) return;
    onGuard(allowDeparture);
    return () => onGuard(null);
  }, [allowDeparture, onGuard]);
  const guardNavigation = (event: { preventDefault: () => void }) => {
    if (!allowDeparture()) event.preventDefault();
  };
  const navigationOpen = treeOpen ?? false;
  const startLayout = (kind: LayoutKind, targetId?: string) =>
    setLayoutMode({
      kind,
      target:
        targetId &&
        `content/${kind === "wireframe" ? "artboards" : kind === "html" ? "mockups" : "layout_images"}/${targetId}`,
    });
  const layoutFocus = layoutMode?.target ?? focused;
  const changeContent = (content: Values["content"]) =>
    setDraft({
      values: { ...current, content },
      original,
      version: draft?.version ?? row.version,
    });
  // APIの新規登録は設計も同時に保存するため、記載の編集では行わない。
  const registerScreenApi =
    canEditContent &&
    purpose !== "wording" &&
    canRegisterParts &&
    current.title.trim() &&
    !conflict
      ? relatedSave.mutateAsync
      : undefined;
  const opensEditor =
    row.kind !== "screen" && !controlled && !definitionEditing && !dirty;
  const saveDisabled =
    !dirty ||
    !current.title.trim() ||
    saved.isPending ||
    groupSave.isPending ||
    Boolean(conflict) ||
    saveFailure === "conflict" ||
    saveFailure === "unknown";
  const save = (kind: EditPurpose | null) => {
    if (saveDisabled || saveInFlight.current) return;
    const concerns =
      kind === "wording" && !wordingDoubts
        ? wordingConcerns(original, current)
        : [];
    if (concerns.length) {
      setWordingDoubts(concerns);
      return;
    }
    setWordingDoubts(null);
    saveInFlight.current = true;
    saved.mutate({
      values: current,
      version: draft?.version ?? row.version,
      purpose: kind,
    });
  };
  const discard = () => {
    drafts.clearDraft();
    setDraft(null);
    setConflict(null);
    saved.reset();
    setDefinitionEditing(false);
    setPurpose(null);
    setDiscarding(false);
  };
  const showsLive = view === "live";
  const shown = showsLive && live ? live : current;
  const shownEditable = canEditContent && !showsLive;
  const changeValues = (values: Values) =>
    setDraft({ values, original, version: draft?.version ?? row.version });
  const details = (
    section: string,
    readOnly = !shownEditable || opensEditor,
    editingLayout = false,
  ) => (
    <DesignDetails
      inline={inline}
      key={
        section === "events" || section === "content"
          ? `${section}:${view}:${editingLayout ? (layoutFocus ?? "") : (focused ?? "")}`
          : `${section}:${view}`
      }
      projectId={projectId}
      id={row.id}
      version={row.version}
      revision={showsLive ? (row.implemented_version ?? undefined) : undefined}
      values={shown}
      tab={section}
      readOnly={readOnly}
      canRegisterParts={canRegisterParts}
      focusPath={
        editingLayout
          ? layoutFocus
          : supplementary === "history"
            ? undefined
            : focused
      }
      startLayout={editingLayout ? layoutMode?.kind : undefined}
      layoutOnly={editingLayout}
      selectedPreviewField={tab === "spec" ? selectedPreviewField : undefined}
      onPreviewField={tab === "spec" ? setSelectedPreviewField : undefined}
      focusQuote={focusedQuote}
      onSelectProcessingStep={(id) =>
        chooseTab("processing", `content/processing_steps/${id}`)
      }
      registerApi={!readOnly ? registerScreenApi : undefined}
      defaultGroup={selectedGroups[0]}
      openSpecification={() => chooseTab("spec")}
      openField={(id) => {
        const path = `content/fields/${id}/name`;
        chooseTab("fields", path);
      }}
      openCanvas={(boardId, componentId) => {
        if (tab === "spec" && current.content.type === "screen") {
          const fieldId = current.content.artboards
            ?.find((board) => board.id === boardId)
            ?.components?.find((item) => item.id === componentId)?.field_id;
          if (fieldId) setSelectedPreviewField(fieldId);
          document
            .getElementById("screen-spec-layout")
            ?.scrollIntoView({ block: "start" });
          return;
        }
        const path = `content/artboards/${boardId}/components/${componentId}/name`;
        setLayoutMode({ kind: "wireframe", target: path });
        chooseTab("content", path);
      }}
      onChange={changeValues}
      dirty={dirty}
      onReview={canEdit && !showsLive ? review : undefined}
    />
  );
  const detailOutline = row.kind !== "screen" && (
    <DesignDetailOutline
      kind={row.kind === "api" ? "API" : "DB"}
      sections={
        row.kind === "database"
          ? designTabs.database
          : [
              ["content", "基本情報"],
              ["request", "リクエスト"],
              ["responses", "レスポンス"],
              ["processing", "処理仕様"],
              ["security", "認証・認可"],
              ["output", "OpenAPI"],
              ["usage", "利用元・要件"],
            ]
      }
      active={retainedSection}
      changed={
        new Set(
          shownEditable && compared
            ? [...changedTargets(compared, current).paths].map((path) =>
                detailsTab(row.kind, path),
              )
            : [],
        )
      }
      onSelect={(value) => {
        chooseTab(value);
        outlinePane?.onSelect();
      }}
    />
  );
  const editor = (
    <DesignDetailShell
      register={register}
      title={row.title}
      code={specificationCode(row)}
      identifier={identifier || undefined}
      returnHref={workspaceHref}
      returnLabel={returnLabel}
      onNavigate={guardNavigation}
      badges={
        <>
          <DesignImplementationBadges row={row} icon />
          <DesignStatusBadge
            status={row.status}
            version={row.version}
            title={formatDateTime(row.updated_at)}
          />
        </>
      }
      actions={
        <>
          {workspaceActions}
          {(!controlled || Boolean(purpose)) && (
            <SaveStatus
              readOnly={!canEdit}
              saving={saved.isPending || groupSave.isPending}
              conflict={Boolean(conflict) || saveFailure === "conflict"}
              unknown={saveFailure === "unknown"}
              failed={Boolean(saved.error)}
              dirty={dirty || !!groupDraft}
            />
          )}
          {(saveFailure === "unknown" ||
            (saveFailure === "conflict" && !conflict)) && (
            <Button
              ref={verifyAction}
              type="button"
              size="sm"
              variant="outline"
              aria-disabled={checkingSave || undefined}
              className="aria-disabled:opacity-50"
              onClick={() => void reconcileSave()}
            >
              {checkingSave
                ? "確認中…"
                : saveFailure === "unknown"
                  ? "保存結果を確認"
                  : "最新版を取得"}
            </Button>
          )}
          {purpose && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saved.isPending}
              onClick={() => (dirty ? setDiscarding(true) : discard())}
            >
              やめる
            </Button>
          )}
          {canEditContent && (
            <Button
              ref={primaryAction}
              type="button"
              size="sm"
              variant={opensEditor ? "outline" : "default"}
              aria-disabled={(!opensEditor && saveDisabled) || undefined}
              tabIndex={!opensEditor && !dirty ? -1 : undefined}
              className="aria-disabled:opacity-50"
              onClick={() =>
                opensEditor ? setDefinitionEditing(true) : save(purpose)
              }
            >
              {opensEditor
                ? "編集"
                : purpose === "wording"
                  ? "記載を保存"
                  : purpose === "revision"
                    ? "改修案を保存"
                    : "保存"}
            </Button>
          )}
          {canEdit && !purpose && !dirty && !definitionEditing && (
            <DesignRevisionActions
              projectId={projectId}
              row={row}
              disabled={hasUnsaved || savePending}
              editable={row.implementation_status === "implemented"}
              onEdit={(next) => {
                if (view !== "after") chooseView("after");
                setPurpose(next);
              }}
              onHistory={() => chooseTab("history")}
              onSaved={refresh}
            />
          )}
        </>
      }
      navigation={
        <>
          {!outlinePane && (
            <Tabs
              value={selectedTab}
              onValueChange={chooseTab}
              activationMode="manual"
              className="min-w-0 max-w-full"
            >
              <TabsList
                ref={tabList}
                aria-label={`${kindLabels[row.kind]}の表示切替`}
                variant="line"
                className="max-w-full justify-start overflow-x-auto group-data-horizontal/tabs:h-auto [&>button]:h-8 [&>button]:flex-none"
              >
                {tabs.map(([key, label]) => (
                  <TabsTrigger key={key} value={key}>
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}
          {unsent && !activityOpen && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => chooseTab("review")}
            >
              未送信のコメントに戻る
            </Button>
          )}
          <SpecificationActions condensed trigger={detailTrigger}>
            <RelatedQaCountButton
              projectId={projectId}
              target={{ kind: "specification", id: String(row.id) }}
              onClick={() => chooseTab("links")}
            />
            {row.kind !== "screen" && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => chooseTab("links")}
              >
                関連
              </Button>
            )}
            {row.kind !== "screen" && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => chooseTab("impact")}
              >
                変更影響
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => chooseTab("review")}
            >
              {row.kind === "screen" ? "コメント" : "レビュー指摘"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => chooseTab("history")}
            >
              版履歴
            </Button>
            {!purpose && (dirty || definitionEditing) && (
              <Button
                size="sm"
                variant="ghost"
                disabled={saved.isPending}
                onClick={discard}
              >
                変更を取り消す
              </Button>
            )}
            {canEdit && canRequest && (
              <Button
                size="sm"
                variant="outline"
                disabled={dirty || status.isPending}
                onClick={() => status.mutate({ status: "in_review" })}
              >
                レビューを依頼
              </Button>
            )}
            {canEdit && canApprove && row.status === "in_review" && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={dirty || status.isPending}
                  onClick={() => status.mutate({ status: "changes_requested" })}
                >
                  修正を依頼
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={
                    dirty ||
                    status.isPending ||
                    approve.isPending ||
                    (row.kind === "screen" && reviewSnapshot.isPending)
                  }
                  onClick={() => approve.mutate()}
                >
                  この版を承認
                </Button>
              </>
            )}
            {canEdit && row.status === "approved" && (
              <Button
                size="sm"
                variant="ghost"
                disabled={dirty || status.isPending}
                onClick={() => status.mutate({ status: "draft" })}
              >
                次版の下書き
              </Button>
            )}
            <ArtifactReleaseLink
              projectId={projectId}
              kind="specification"
              sourceId={row.id}
              version={row.version}
              label={row.kind === "screen" ? "固定版・添付資料" : undefined}
            />
            <ArtifactPublicationLink
              projectId={projectId}
              kind="specification"
              id={row.id}
              version={row.version}
            />
            {canDelete && (
              <Button
                size="sm"
                variant="ghost"
                disabled={dirty}
                onClick={() => setDeleting(true)}
              >
                削除
              </Button>
            )}
          </SpecificationActions>
        </>
      }
    >
      {outlinePane?.target && createPortal(detailOutline, outlinePane.target)}
      {successorId && (
        <p className="rounded-md border px-3 py-2 text-sm" role="status">
          この仮APIの利用元は
          <Link
            className="mx-1 text-primary underline"
            href={`${specificationHref(projectId, successorId)}?tab=usage`}
            onNavigate={guardNavigation}
          >
            {specificationCode({ kind: "api", id: successorId })}
          </Link>
          に統合済みです。
        </p>
      )}
      {roleFailure}
      <FormApiError
        error={
          saved.error ??
          (proxyRequest ? null : status.error) ??
          approve.error ??
          deleted.error
        }
      />
      {row.kind === "screen" && tab === "spec" && specEditing && (
        <div className="flex min-w-0 items-center gap-2 rounded-md border px-2 py-1 text-sm">
          <span className="shrink-0 font-medium">機能グループ</span>
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            {groups
              .filter((group) => selectedGroups.includes(group.id))
              .map((group) => (
                <Badge key={group.id} variant="secondary" title={group.name}>
                  {group.name}
                </Badge>
              ))}
            {!selectedGroups.length && (
              <span className="text-muted-foreground">未分類</span>
            )}
          </div>
          <Popover open={groupPickerOpen} onOpenChange={setGroupPickerOpen}>
            <PopoverTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                disabled={!memberships.data || groupSave.isPending}
              >
                変更
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 p-0">
              <ScreenGroupOptions
                groups={groups}
                initial={selectedGroups}
                saveLabel="選択を適用"
                onSave={(ids) => {
                  if (memberships.data)
                    setGroupDraft({
                      version: groupDraft?.version ?? memberships.data.version,
                      ids,
                    });
                  setGroupPickerOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>
          {groupDraft && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={dirty || groupSave.isPending}
                onClick={() => groupSave.mutate(groupDraft)}
              >
                所属を保存
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={groupSave.isPending}
                onClick={() => {
                  setGroupDraft(undefined);
                  groupSave.reset();
                  void memberships.refetch();
                }}
              >
                選択を戻す
              </Button>
            </>
          )}
        </div>
      )}
      {row.kind === "screen" && tab === "spec" && specEditing && (
        <FormApiError
          error={groupSave.error ?? memberships.error ?? collections.error}
        />
      )}
      {canEdit && purpose && view === "after" && (
        <RevisionEditBand
          kind={row.kind}
          purpose={purpose}
          planned={planned}
          implementedVersion={row.implemented_version}
          base={compared}
          current={current}
          onSwitch={setPurpose}
          onChange={changeValues}
        />
      )}
      {planned && (
        <RevisionViewSwitch view={view} row={row} onChange={chooseView} />
      )}
      {planned && liveRevision.error && (
        <DataLoadError
          error={liveRevision.error}
          resourceName="今の実装"
          isRetrying={liveRevision.isFetching}
          onRetry={() => void liveRevision.refetch()}
        />
      )}
      <EditComparisonProvider
        purpose={shownEditable ? purpose : null}
        base={compared}
        current={current}
        onChange={changeValues}
      >
        <div ref={measureDetail} className="min-w-0">
          <div className="flex min-w-0 items-start gap-3 [&>[data-responsive-inspector]]:max-h-[max(20rem,calc(100dvh-14rem))]">
            <div className="min-w-0 flex-1">
              {view !== "after" && !live ? (
                !liveRevision.error && (
                  <p role="status">今の実装を読み込み中…</p>
                )
              ) : view === "diff" && live ? (
                <DesignRevisionChanges
                  projectId={projectId}
                  row={row}
                  live={live}
                  dirty={dirty}
                />
              ) : row.kind !== "screen" ? (
                <div className="@container">
                  <div
                    className={cn(
                      "grid min-w-0 items-start gap-3",
                      !outlinePane && "@3xl:grid-cols-[9rem_minmax(0,1fr)]",
                    )}
                  >
                    {!outlinePane && detailOutline}
                    <div className="min-w-0">
                      {tab === "usage" && row.kind === "api" ? (
                        <div className="space-y-3">
                          <ApiUseSummary
                            projectId={projectId}
                            apiId={row.id}
                            canEdit={canEdit}
                            onContract={() => chooseTab("content")}
                          />
                          {canEdit &&
                            !dirty &&
                            row.content.type === "api" &&
                            row.content.provisional &&
                            !row.content.operation && (
                              <ApiMergePanel
                                projectId={projectId}
                                sourceId={row.id}
                              />
                            )}
                        </div>
                      ) : (
                        details(
                          retainedSection === "responses" ? "responses" : tab,
                        )
                      )}
                    </div>
                  </div>
                </div>
              ) : tab === "spec" &&
                showsLive &&
                shown.content.type === "screen" ? (
                <FixedScreenSpecification
                  projectId={projectId}
                  past={
                    liveRevision.data?.snapshot as unknown as DesignSnapshot
                  }
                  content={shown.content}
                />
              ) : tab === "spec" && current.content.type === "screen" ? (
                <div className="flex min-w-0 flex-col gap-4 xl:flex-row">
                  <aside className="w-full min-w-0 self-start xl:sticky xl:top-3 xl:w-40 xl:shrink-0">
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-pressed={!navigationOpen}
                        onClick={() => setTreeOpen(false)}
                      >
                        目次
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-pressed={navigationOpen}
                        onClick={() => setTreeOpen(true)}
                      >
                        画面切替
                      </Button>
                    </div>
                    {navigationOpen ? (
                      <ScreenNavigation
                        projectId={projectId}
                        activeId={row.id}
                        onClose={() => setTreeOpen(false)}
                        onNavigate={guardNavigation}
                      />
                    ) : (
                      <SectionLinks
                        label="画面仕様書の目次"
                        variant="outline"
                        className="text-muted-foreground"
                        sections={screenSections.map(([key, name]) => ({
                          id: `screen-spec-${key}`,
                          name,
                        }))}
                      />
                    )}
                  </aside>
                  <div className="min-w-0 flex-1 space-y-6">
                    {canEdit && !controlled && (
                      <div className="flex justify-end border-b pb-2">
                        <Button
                          variant={specEditing ? "secondary" : "outline"}
                          size="sm"
                          aria-pressed={specEditing}
                          onClick={() => setSpecEditing(!specEditing)}
                        >
                          {specEditing
                            ? "閲覧表示に切り替え"
                            : "画面仕様書を編集"}
                        </Button>
                      </div>
                    )}
                    {screenSections.map(([key, label]) => (
                      <section
                        className={cn(
                          "min-w-0 scroll-mt-5 space-y-3",
                          sectionTargetClass,
                        )}
                        tabIndex={-1}
                        key={key}
                        id={`screen-spec-${key}`}
                      >
                        <h2 className="border-b pb-2 text-base font-semibold">
                          {label}
                        </h2>
                        {key === "basic" &&
                        !specEditing &&
                        current.content.type === "screen" ? (
                          <dl className="grid gap-x-5 gap-y-2 text-sm sm:grid-cols-[7rem_1fr]">
                            <dt className="text-muted-foreground">画面種別</dt>
                            <dd>
                              {
                                screenKinds[
                                  current.content.screen_kind ?? "other"
                                ]
                              }
                            </dd>
                            <dt className="text-muted-foreground">URL</dt>
                            <dd className="break-all font-mono">
                              {current.content.route || "未定"}
                            </dd>
                            <dt className="text-muted-foreground">目的</dt>
                            <dd className="whitespace-pre-wrap">
                              {current.summary || "未定"}
                            </dd>
                            {screenNotes(current.content.notes).summary && (
                              <>
                                <dt className="text-muted-foreground">補足</dt>
                                <dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                                  {screenNotes(current.content.notes).summary}
                                </dd>
                              </>
                            )}
                            {(current.content.shared_layouts ?? []).map(
                              (layout) => (
                                <div key={layout.id} className="contents">
                                  <dt className="text-muted-foreground">
                                    共通レイアウト
                                  </dt>
                                  <dd>
                                    <Link
                                      className="text-primary underline"
                                      onNavigate={guardNavigation}
                                      href={`${specificationHref(projectId, layout.target_id)}?tab=history&version=${layout.version}`}
                                    >
                                      {layout.name || `SCR-${layout.target_id}`}
                                      　版 {layout.version}
                                    </Link>
                                  </dd>
                                </div>
                              ),
                            )}
                          </dl>
                        ) : key === "api" &&
                          current.content.type === "screen" ? (
                          <ScreenApiSection
                            projectId={projectId}
                            content={current.content}
                            onEvent={(id) => {
                              const path = `content/actions/${id}/name`;
                              chooseTab("events", path);
                            }}
                          />
                        ) : key === "references" &&
                          current.content.type === "screen" ? (
                          <div className="space-y-2 text-sm">
                            <Button size="sm" variant="outline" asChild>
                              <Link
                                onNavigate={guardNavigation}
                                href={`${specificationHref(projectId)}?kind=screen&screen=${row.id}`}
                              >
                                この画面の遷移図
                              </Link>
                            </Button>
                            <ul className="space-y-1">
                              {[
                                ...new Set(
                                  current.content.transitions?.map(
                                    (item) => item.target_id,
                                  ) ?? [],
                                ),
                              ].map((id) => (
                                <li key={id}>
                                  <Link
                                    className="font-mono text-primary underline"
                                    href={specificationHref(projectId, id)}
                                    onNavigate={guardNavigation}
                                  >
                                    {specificationCode({ id, kind: "screen" })}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => chooseTab("links")}
                            >
                              関連情報を開く
                            </Button>
                          </div>
                        ) : key === "evidence" &&
                          current.content.type === "screen" ? (
                          current.content.notes && (
                            <details className="rounded border px-3 py-2 text-sm">
                              <summary className="cursor-pointer">
                                {screenNotes(current.content.notes).evidence
                                  ? "実装参照・調査根拠を表示"
                                  : "補足の原文を表示"}
                              </summary>
                              <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
                                {current.content.notes}
                              </p>
                            </details>
                          )
                        ) : key === "layout" ? (
                          <ScreenRepresentativePreview
                            projectId={projectId}
                            content={screenWithLayoutPreview(current.content)}
                            readOnly={!specEditing}
                            initialOpen
                            selectedField={selectedPreviewField}
                            onField={(id) => {
                              setSelectedPreviewField(id);
                              document
                                .getElementById(
                                  reviewElementId(`content/fields/${id}/name`),
                                )
                                ?.scrollIntoView({ block: "center" });
                            }}
                            onChange={(
                              representative_preview,
                              layout_images,
                            ) => {
                              if (current.content.type === "screen")
                                setDraft({
                                  values: {
                                    ...current,
                                    content: {
                                      ...current.content,
                                      representative_preview,
                                      layout_images:
                                        layout_images ??
                                        current.content.layout_images,
                                    },
                                  },
                                  original,
                                  version: draft?.version ?? row.version,
                                });
                            }}
                          />
                        ) : key === "pending" ? (
                          <ScreenReviewCounts current={current} />
                        ) : (
                          details(key, !specEditing)
                        )}
                      </section>
                    ))}
                  </div>
                </div>
              ) : tab === "content" && shown.content.type === "screen" ? (
                <div className="space-y-4">
                  <div hidden={!!layoutMode}>
                    {shown.content.screen_kind === "layout" && (
                      <SharedLayoutUses
                        key={row.id}
                        projectId={projectId}
                        layoutId={row.id}
                        transitions={shown.content.transitions ?? []}
                        onNavigate={guardNavigation}
                      />
                    )}
                    <ScreenDesignWorkspace
                      projectId={projectId}
                      content={shown.content}
                      marks={
                        shownEditable && compared
                          ? changedTargets(compared, current).marks
                          : undefined
                      }
                      readOnly={!shownEditable}
                      onChange={(content) =>
                        changeContent({ ...content, type: "screen" })
                      }
                      onEditLayout={startLayout}
                      onOpenSpec={() => chooseTab("spec")}
                      onOpenEvent={(id) =>
                        chooseTab("events", `content/actions/${id}/name`)
                      }
                      switchScreen={
                        <ScreenNavigation
                          projectId={projectId}
                          activeId={row.id}
                          onNavigate={guardNavigation}
                        />
                      }
                      renderEditor={(selection) => {
                        const content = shown.content;
                        if (content.type !== "screen") return null;
                        if (selection.type === "field") {
                          const field = content.fields?.find(
                            (item) => item.id === selection.id,
                          );
                          return (
                            field && (
                              <>
                                <h2 className="text-sm font-semibold">
                                  項目仕様
                                </h2>
                                <ScreenElementField
                                  key={field.id}
                                  projectId={projectId}
                                  groupId={selectedGroups[0]}
                                  field={field}
                                  readOnly={!shownEditable}
                                  register={registerScreenApi}
                                  update={(next) =>
                                    changeContent({
                                      ...content,
                                      fields: content.fields?.map((item) =>
                                        item.id === field.id ? next : item,
                                      ),
                                    })
                                  }
                                />
                              </>
                            )
                          );
                        }
                        if (selection.type === "event") {
                          const event = content.actions?.find(
                            (item) => item.id === selection.id,
                          );
                          if (!event) return null;
                          const update = (values: Partial<typeof event>) =>
                            changeContent({
                              ...content,
                              actions: content.actions?.map((item) =>
                                item.id === event.id
                                  ? { ...item, ...values }
                                  : item,
                              ),
                            });
                          return (
                            <div className="space-y-2 text-sm">
                              <h2 className="text-sm font-semibold">
                                イベント仕様
                              </h2>
                              <label className="grid gap-1">
                                イベント名
                                <Input
                                  value={event.name}
                                  readOnly={!shownEditable}
                                  maxLength={200}
                                  onChange={(input) =>
                                    update({ name: input.target.value })
                                  }
                                />
                              </label>
                              <ChangedValueNote
                                path={`content/actions/${event.id}/name`}
                              />
                              <label className="grid gap-1">
                                実行のきっかけ
                                <Input
                                  value={event.trigger ?? ""}
                                  readOnly={!shownEditable}
                                  placeholder={
                                    shownEditable ? triggerExample : undefined
                                  }
                                  maxLength={200}
                                  onChange={(input) =>
                                    update({ trigger: input.target.value })
                                  }
                                />
                              </label>
                              <ChangedValueNote
                                path={`content/actions/${event.id}/trigger`}
                              />
                              <label className="grid gap-1">
                                対象項目
                                <select
                                  className="h-8 min-w-0 rounded border bg-background px-2"
                                  disabled={!shownEditable}
                                  value={event.field_id ?? ""}
                                  onChange={(input) =>
                                    update({
                                      field_id: input.target.value || null,
                                    })
                                  }
                                >
                                  <option value="">画面全体</option>
                                  {content.fields?.map((field) => (
                                    <option key={field.id} value={field.id}>
                                      {field.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <ChangedValueNote
                                path={`content/actions/${event.id}/field_id`}
                              />
                              <ScreenEventSteps
                                key={event.id}
                                compact
                                projectId={projectId}
                                groupId={selectedGroups[0]}
                                content={content}
                                event={event}
                                readOnly={!shownEditable}
                                register={registerScreenApi}
                                onReview={
                                  canEdit && !showsLive ? review : undefined
                                }
                                onChange={(next) =>
                                  changeContent({ ...next, type: "screen" })
                                }
                              />
                            </div>
                          );
                        }
                        if (selection.type === "layout")
                          return (
                            <>
                              <h2 className="text-sm font-semibold">
                                レイアウト
                              </h2>
                              <p className="text-sm text-muted-foreground">
                                見本の番号か、設計アウトラインから編集する操作・項目を選べます。
                              </p>
                              <Button size="sm" variant="ghost" asChild>
                                <Link
                                  onNavigate={guardNavigation}
                                  href={`${specificationHref(projectId)}?kind=screen&screen=${row.id}`}
                                >
                                  この画面の遷移
                                </Link>
                              </Button>
                            </>
                          );
                        return (
                          <>
                            <h2 className="text-sm font-semibold">
                              {selection.type === "states"
                                ? "状態・権限"
                                : "基本情報"}
                            </h2>
                            <div className="[&>section]:grid-cols-1 [&>section>*]:col-span-1">
                              {details(selection.type)}
                            </div>
                          </>
                        );
                      }}
                    />
                  </div>
                  {layoutMode && (
                    <section
                      className="min-w-0 space-y-3"
                      aria-label="専用レイアウト編集"
                    >
                      <header className="flex flex-wrap items-center gap-2 border-b pb-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setLayoutMode(undefined)}
                        >
                          画面設計へ戻る
                        </Button>
                        <h2 className="mr-auto text-base font-semibold">
                          レイアウト編集
                        </h2>
                        <Button
                          size="sm"
                          onClick={() => setLayoutMode(undefined)}
                        >
                          編集完了
                        </Button>
                      </header>
                      {details(tab, !shownEditable, true)}
                    </section>
                  )}
                </div>
              ) : (
                details(tab)
              )}
            </div>
            <ResponsiveInspector
              projectId={projectId}
              preference={`specification-${row.kind}`}
              title="設計の補助情報"
              trigger={detailTrigger}
              open={Boolean(supplementary)}
              availableWidth={detailWidth}
              keepMounted={unsent}
              closeLabel="本文に戻る"
              onOpenChange={(open) => {
                if (open || reviewSending) return false;
                chooseTab(retainedSection);
              }}
            >
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <div className="flex min-h-12 shrink-0 items-center border-b px-3 pe-28">
                  <h2 className="text-sm font-semibold">
                    {
                      {
                        links: "関連・影響",
                        impact: "変更影響",
                        review: "レビュー・コメント",
                        history: "版履歴",
                      }[supplementary ?? "review"]
                    }
                  </h2>
                </div>
                <div className="min-h-0 min-w-0 space-y-2 overflow-auto p-3">
                  {(supplementary === "links" || supplementary === "impact") &&
                  current.content.type === "screen" ? (
                    <>
                      <ScreenRelatedWorkspace
                        key={supplementary}
                        projectId={projectId}
                        id={row.id}
                        content={current.content}
                        canEdit={canEdit}
                        canEditContent={canEditContent}
                        defaultView={
                          supplementary === "impact" ? "impact" : "related"
                        }
                        onChange={(next) =>
                          changeContent({ ...next, type: "screen" })
                        }
                        onReview={canEdit ? review : undefined}
                        onFocus={(path) => {
                          const section = detailsTab("screen", path);
                          if (
                            canEditContent &&
                            ["basic", "fields", "events", "states"].includes(
                              section,
                            )
                          )
                            setSpecEditing(true);
                          chooseTab(section, path);
                        }}
                      />
                      {supplementary === "links" ? (
                        <RelatedQaSection
                          projectId={projectId}
                          target={{ kind: "specification", id: String(row.id) }}
                          targetLabel={`${specificationCode(row)} ${row.title}`}
                        />
                      ) : null}
                    </>
                  ) : supplementary === "links" ? (
                    <div className="space-y-5">
                      <DesignMappings
                        projectId={projectId}
                        id={row.id}
                        content={current.content}
                        readOnly={!canEditContent}
                        onReview={review}
                        onChange={(content) =>
                          setDraft({
                            values: { ...current, content },
                            original,
                            version: draft?.version ?? row.version,
                          })
                        }
                      />
                      <SpecificationLinks
                        projectId={projectId}
                        id={row.id}
                        canEdit={canEdit}
                      />
                      <RelatedSpecifications
                        projectId={projectId}
                        targetType="specification"
                        targetId={String(row.id)}
                      />
                      <RelatedQaSection
                        projectId={projectId}
                        target={{ kind: "specification", id: String(row.id) }}
                        targetLabel={`${specificationCode(row)} ${row.title}`}
                      />
                    </div>
                  ) : supplementary === "impact" ? (
                    <DesignImpactPanel
                      projectId={projectId}
                      id={row.id}
                      canEdit={canEdit}
                      onFocus={(path) =>
                        chooseTab(detailsTab(row.kind, path), path)
                      }
                    />
                  ) : null}
                  {(activityOpen || unsent) && (
                    <div hidden={!activityOpen}>
                      <SourceCommentTabs
                        projectId={projectId}
                        sourceKind="specification"
                        sourceId={row.id}
                        projectRoleKey={projectRoleKey}
                        onSharedDirty={setSharedDirty}
                        internalRequest={
                          internalRequest * 2 +
                          Number(supplementary === "history")
                        }
                      >
                        <ActivityPanel
                          supportsCombined
                          activationMode="manual"
                          value={
                            supplementary === "history"
                              ? "history"
                              : activityMode
                          }
                          onValueChange={(value) => {
                            if (value === "history") {
                              chooseTab("history");
                              return;
                            }
                            setActivityMode(
                              value === "all" ? "all" : "comments",
                            );
                            if (supplementary === "history")
                              chooseTab("review");
                          }}
                          comments={
                            <div className="max-w-3xl">
                              <SpecificationReview
                                projectId={projectId}
                                row={row}
                                canEdit={canEdit}
                                target={target}
                                onTarget={setTarget}
                                onDirty={setReviewDirty}
                                onSending={setReviewSending}
                                guardNavigation={guardNavigation}
                                active={supplementary === "review"}
                                showRevisions={
                                  supplementary === "review" &&
                                  activityMode === "all"
                                }
                                onOpenRevision={(version) => {
                                  setFocusedQuote(undefined);
                                  chooseTab("history", undefined, version);
                                }}
                                onNavigate={(path, quote) => {
                                  setFocusedQuote(quote);
                                  if (current.content.type === "screen")
                                    setLayoutMode(
                                      focusedLayout(current.content, path),
                                    );
                                  chooseTab(detailsTab(row.kind, path), path);
                                }}
                                onHistory={(version, path, quote) => {
                                  setFocusedQuote(quote);
                                  chooseTab("history", path, version);
                                }}
                              />
                            </div>
                          }
                          history={
                            <DesignHistory
                              projectId={projectId}
                              row={row}
                              canEdit={canEdit && !hasUnsaved}
                              key={
                                inline
                                  ? JSON.stringify([
                                      requestedHistoryVersion,
                                      focused,
                                    ])
                                  : (focused ?? "")
                              }
                              requestedVersion={requestedHistoryVersion}
                              inline={inline}
                              focusPath={focused}
                              focusQuote={focusedQuote}
                            />
                          }
                        />
                      </SourceCommentTabs>
                    </div>
                  )}
                </div>
              </div>
            </ResponsiveInspector>
          </div>
        </div>
      </EditComparisonProvider>
      <WordingConfirmDialog
        kind={row.kind}
        concerns={wordingDoubts}
        onClose={() => setWordingDoubts(null)}
        onSave={(next) => {
          setPurpose(next);
          save(next);
        }}
      />
      <ConfirmDialog
        open={discarding}
        onOpenChange={setDiscarding}
        title="入力した変更を破棄しますか？"
        description="保存していない変更は元に戻せません。"
        confirmLabel="破棄する"
        cancelLabel="編集を続ける"
        onConfirm={discard}
      />
      <ConfirmDialog
        open={approving && canApprove && canEdit}
        onOpenChange={setApproving}
        title="画面仕様を承認しますか？"
        description={apiConfirmation}
        confirmLabel="画面仕様を承認"
        isPending={status.isPending}
        onConfirm={() =>
          status.mutate({
            status: "approved",
            acknowledged: !reviewSnapshot.isError,
          })
        }
      />
      <QaActionDialog
        request={
          proxyRequest && canApprove && canEdit
            ? {
                title: "代理で承認を記録しますか？",
                description: `${proxyRequest.reviewer_name}さんに承認を依頼中の設計です。口頭などで受けた承認を、あなたが代理で記録します。理由（例：定例会議で口頭承認）は版履歴に残り、${proxyRequest.reviewer_name}さんに通知されます。${needsApiConfirmation ? apiConfirmation : ""}`,
                label: "代理で記録する理由",
                submitLabel: "代理で承認を記録",
                required: true,
                run: (proxyReason) =>
                  status.mutateAsync({
                    status: "approved",
                    acknowledged:
                      needsApiConfirmation && !reviewSnapshot.isError,
                    proxyReason,
                  }),
              }
            : null
        }
        onClose={() => setProxyRequest(null)}
      />
      <ConfirmDialog
        open={deleting && canDelete}
        onOpenChange={setDeleting}
        title="設計書をごみ箱に移動しますか？"
        description={deletionDescription}
        confirmLabel="ごみ箱へ移動"
        destructive
        isPending={deleted.isPending || checkingDeletion}
        onConfirm={() => deleted.mutateAsync()}
      />
      <DraftRestoreDialog
        open={Boolean(drafts.pendingDraft)}
        onRestore={drafts.restoreDraft}
        onDiscard={drafts.discardDraft}
      />
      {conflict && comparison && (
        <ConflictResolutionDialog
          open={Boolean(conflict)}
          description="項目ごとに選んだ内容を未保存の編集に反映します。確認後に「保存」で更新します。"
          submitLabel="入力に反映"
          onOpenChange={(open) => {
            if (!open) setConflict(null);
          }}
          fields={getConflictFields({
            original: Object.fromEntries(
              comparisonEntries.map(([key, value]) => [key, value.original]),
            ),
            local: Object.fromEntries(
              comparisonEntries.map(([key, value]) => [key, value.local]),
            ),
            current: Object.fromEntries(
              comparisonEntries.map(([key, value]) => [key, value.current]),
            ),
          })}
          localValues={Object.fromEntries(
            comparisonEntries.map(([key, value]) => [key, value.local]),
          )}
          currentValues={Object.fromEntries(
            comparisonEntries.map(([key, value]) => [key, value.current]),
          )}
          fieldLabels={Object.fromEntries(
            comparisonEntries.map(([key]) => [
              key,
              reviewPathLabel(current, key),
            ]),
          )}
          onResolve={(choices) => {
            const next = initialValues(row.kind, conflict);
            const merged = mergeSpecifications(
              original,
              current,
              next,
              Object.fromEntries(
                comparisonEntries.map(([key, entry]) => [
                  key,
                  JSON.stringify(choices[key]) === JSON.stringify(entry.current)
                    ? "current"
                    : "local",
                ]),
              ),
            );
            setDraft({
              values: merged.values,
              original: next,
              version: conflict.version,
            });
            setConflict(null);
            saved.reset();
          }}
        />
      )}
    </DesignDetailShell>
  );
  return editor;
}

function screenWithLayoutPreview(
  content: Values["content"],
): ScreenSpecification {
  if (content.type !== "screen") return {};
  if (content.representative_preview) return content;
  const board = content.artboards?.[0];
  const mockup = content.mockups?.[0];
  return {
    ...content,
    representative_preview: board?.id
      ? { kind: "wireframe", target_id: board.id }
      : mockup?.id
        ? { kind: "html", target_id: mockup.id }
        : null,
  };
}

function screenNotes(notes: string | undefined) {
  const source = notes ?? "";
  const marker =
    /^\s*(?:実装参照|調査根拠|根拠[：:]|稼働版ソース|\d{4}稼働版|コミット[：:]|ソースパス[：:])/m.exec(
      source,
    );
  const purpose = (marker ? source.slice(0, marker.index) : source).trim();
  return {
    summary: purpose.length > 300 ? `${purpose.slice(0, 300)}…` : purpose,
    evidence: !!marker,
  };
}

const changeKindLabels = {
  revision: "改修案",
  wording: "記載の編集",
  withdrawn: "改修の取りやめ",
} as const;

function DesignHistory({
  projectId,
  row,
  canEdit,
  requestedVersion,
  inline,
  focusPath,
  focusQuote,
}: {
  projectId: number;
  row: SpecificationRead;
  /** 未保存の内容がなく、実装済みの版を変えられるとき。 */
  canEdit: boolean;
  requestedVersion?: number;
  inline: boolean;
  focusPath?: string | null;
  focusQuote?: DesignReviewQuote;
}) {
  const revisions = useQuery(specificationHistory(projectId, row.id));
  const implementation = useImplementationStatus(projectId);
  const [marking, setMarking] = useState<{
    row: SpecificationRead;
    version: number;
  } | null>(null);
  // Inline panels share the workspace URL, so their selected version stays local.
  const [inlineVersion, setInlineVersion] = useState(requestedVersion);
  const candidate = inline ? inlineVersion : requestedVersion;
  const version =
    candidate &&
    (candidate <= row.version ||
      revisions.data?.some((entry) => entry.number === candidate))
      ? candidate
      : undefined;
  const [selection, setSelection] = useState<{
    version: number;
    tab: string;
  }>();
  const tab =
    selection && selection.version === version
      ? selection.tab
      : focusPath
        ? detailsTab(row.kind, focusPath)
        : row.kind === "screen"
          ? "screen-spec"
          : "content";
  const setTab = (tab: string) => {
    if (version) setSelection({ version, tab });
  };
  const selectVersion = (next: number) => {
    if (next === version) return;
    if (inline) {
      setInlineVersion(next);
      return;
    }
    const search = designRevisionSearch(window.location.search, next);
    if (search)
      window.history.pushState(null, "", search + window.location.hash);
  };
  const fixed = useQuery({
    queryKey: [
      ...specificationKeys.detail(projectId, row.id),
      "revision",
      version,
    ],
    queryFn: () => readRevision(projectId, row.id, version!),
    enabled: Boolean(version),
    retry: false,
  });
  const past = fixed.data?.snapshot as unknown as DesignSnapshot | undefined;
  const history = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!past || !focusPath) return;
    const frame = requestAnimationFrame(() => {
      const anchor = history.current?.querySelector<HTMLElement>(
        `#${CSS.escape(reviewElementId(focusPath))}`,
      );
      anchor?.scrollIntoView({ block: "center" });
      anchor?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusPath, past, tab]);
  return (
    <section ref={history} className="space-y-3">
      {revisions.isPending && <p role="status">版履歴を読み込み中…</p>}
      <FormApiError error={revisions.error ?? fixed.error} />
      {revisions.data && revisions.data.length >= 100 && (
        <p className="text-sm text-muted-foreground">
          版履歴は最新100版まで表示します。
        </p>
      )}
      <ul className="divide-y border-y" aria-label="版の一覧">
        {revisions.data?.map((entry, index) => (
          <li
            key={entry.number}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-sm"
          >
            <Button
              variant={entry.number === version ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={entry.number === version}
              onClick={() => selectVersion(entry.number)}
            >
              版{entry.number}
            </Button>
            <time
              className="text-xs text-muted-foreground"
              dateTime={entry.created_at}
            >
              {formatDateTime(entry.created_at)}
            </time>
            {index === 0 && <Badge variant="outline">最新</Badge>}
            {entry.number === row.implemented_version && (
              <DesignImplementationBadges
                row={{ implementation_status: "implemented" }}
                icon
              />
            )}
            {entry.change_kind && (
              <span className="text-xs text-muted-foreground">
                {changeKindLabels[entry.change_kind]}
              </span>
            )}
            {canEdit &&
              isPlanned(row) &&
              entry.number > (row.implemented_version ?? 0) && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto"
                  disabled={implementation.pending}
                  onClick={() => setMarking({ row, version: entry.number })}
                >
                  この版を実装済みにする
                </Button>
              )}
          </li>
        ))}
      </ul>
      <ImplementConfirmDialog
        rows={marking && [marking.row]}
        version={marking?.version}
        pending={implementation.pending}
        onClose={() => setMarking(null)}
        onConfirm={async () => {
          if (marking)
            await implementation.apply(
              [marking.row],
              "implemented",
              marking.version,
            );
          setMarking(null);
        }}
      />
      {past && (
        <div className="space-y-3 border-t pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">
              <DesignStatusBadge status={past.status} version={past.version} />{" "}
              · 閲覧専用
            </h2>
            {past.status === "approved" && (
              <ArtifactPublicationLink
                projectId={projectId}
                kind="specification"
                id={past.id}
                version={past.version}
                label="この承認版を共有"
              />
            )}
          </div>
          {fixed.data?.proxy_approval && (
            <p className="rounded-md bg-muted p-2 text-sm whitespace-pre-wrap wrap-anywhere">
              {proxyApprovalSummary(fixed.data.proxy_approval)}（
              {formatDateTime(fixed.data.proxy_approval.recorded_at)}）{"\n"}
              理由：{fixed.data.proxy_approval.reason}
            </p>
          )}
          {past.pending_api_acknowledged && (
            <p className="text-sm text-muted-foreground">
              APIの未確定事項を確認した上で、画面仕様を承認した版です。
            </p>
          )}
          <div className="flex flex-wrap gap-1">
            {(past.kind === "screen"
              ? [
                  ["screen-spec", "画面仕様書"],
                  ["content", "レイアウト原本"],
                ]
              : designTabs[past.kind]
            ).map(([key, label]) => (
              <Button
                size="sm"
                key={key}
                variant={tab === key ? "secondary" : "ghost"}
                onClick={() => setTab(key)}
              >
                {label}
              </Button>
            ))}
            {past.dependencies && (
              <Button
                size="sm"
                variant={tab === "fixed-dependencies" ? "secondary" : "ghost"}
                onClick={() => setTab("fixed-dependencies")}
              >
                固定版の関連・配置
              </Button>
            )}
            {!!past.content.mappings?.length && (
              <Button
                size="sm"
                variant={tab === "links" ? "secondary" : "ghost"}
                onClick={() => setTab("links")}
              >
                項目の対応・変換
              </Button>
            )}
          </div>
          {(tab === "screen-spec" ||
            (past.kind === "screen" &&
              ["basic", "fields", "events", "states"].includes(tab))) &&
          past.content.type === "screen" ? (
            <FixedScreenSpecification
              key={past.version}
              projectId={projectId}
              past={past}
              content={past.content}
              focusPath={focusPath}
            />
          ) : tab === "fixed-dependencies" ? (
            <FixedDesignDependencies
              key={past.version}
              projectId={projectId}
              snapshot={past}
            />
          ) : tab === "links" ? (
            <DesignMappings
              projectId={projectId}
              id={past.id}
              content={past.content}
              onChange={() => undefined}
              readOnly
            />
          ) : tab === "output" && past.kind !== "screen" ? (
            <DesignFormats
              key={past.version}
              projectId={projectId}
              kind={past.kind}
              designId={past.id}
              revision={past.version}
              title={past.title}
              collectionId={
                past.content.type === "screen"
                  ? undefined
                  : (past.content.collection_id ?? undefined)
              }
              namespace={
                past.content.type === "database"
                  ? past.content.namespace
                  : undefined
              }
            />
          ) : (
            <DesignDetails
              key={past.version}
              projectId={projectId}
              id={past.id}
              values={initialValues(past.kind, past)}
              onChange={() => undefined}
              readOnly
              tab={tab}
              revision={past.version}
              focusPath={focusPath}
              focusQuote={focusQuote}
            />
          )}
        </div>
      )}
    </section>
  );
}

function FixedScreenSpecification({
  projectId,
  past,
  content,
  focusPath,
}: {
  projectId: number;
  past: DesignSnapshot;
  content: ScreenSpecification;
  focusPath?: string | null;
}) {
  const [field, setField] = useState<string>();
  const api = past.dependencies?.filter((item) => item.kind === "api") ?? [];
  const references =
    past.dependencies?.filter((item) => item.kind === "screen") ?? [];
  const values = initialValues("screen", past);
  return (
    <div className="flex min-w-0 flex-col gap-3 xl:flex-row">
      <SectionLinks
        label="固定版仕様の目次"
        variant="outline"
        className="self-start bg-muted/30 xl:sticky xl:top-3 xl:w-40"
        sections={screenSections
          .filter(([key]) => key !== "pending")
          .map(([key, name]) => ({
            id: `fixed-screen-${past.version}-${key}`,
            name,
          }))}
      />
      <div className="min-w-0 flex-1 space-y-4">
        {screenSections
          .filter(([key]) => key !== "pending")
          .map(([key, label]) => (
            <section
              className={cn(
                "min-w-0 scroll-mt-4 space-y-2",
                sectionTargetClass,
              )}
              tabIndex={-1}
              key={key}
              id={`fixed-screen-${past.version}-${key}`}
            >
              <h3 className="border-b pb-1 text-sm font-semibold">{label}</h3>
              {key === "basic" ? (
                <dl className="grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[6rem_1fr]">
                  <dt>画面名</dt>
                  <dd>{past.title}</dd>
                  <dt>目的</dt>
                  <dd className="whitespace-pre-wrap break-words">
                    {past.summary || "未定"}
                  </dd>
                  <dt>画面種別</dt>
                  <dd>{screenKinds[content.screen_kind ?? "other"]}</dd>
                  <dt>URL</dt>
                  <dd className="font-mono break-all">
                    {content.route || "未定"}
                  </dd>
                </dl>
              ) : key === "layout" ? (
                <ScreenRepresentativePreview
                  projectId={projectId}
                  content={screenWithLayoutPreview(values.content)}
                  readOnly
                  initialOpen
                  selectedField={field}
                  onChange={() => undefined}
                  onField={(id) => {
                    setField(id);
                    document
                      .getElementById(
                        reviewElementId(`content/fields/${id}/name`),
                      )
                      ?.scrollIntoView({ block: "center" });
                  }}
                />
              ) : key === "api" ? (
                api.length ? (
                  <ul className="divide-y text-sm">
                    {api.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap gap-2 py-1 break-words"
                      >
                        <span>{item.title}</span>
                        <span className="text-muted-foreground">
                          版 {item.version}
                        </span>
                        {item.api_contract && (
                          <span>
                            {item.api_contract.defined
                              ? `${item.api_contract.method} ${item.api_contract.path}`
                              : "契約未確定"}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    この版に固定したAPI契約情報はありません。利用要求はイベントから確認できます。
                  </p>
                )
              ) : key === "references" ? (
                <ul className="space-y-1 text-sm">
                  {references.map((item) => (
                    <li key={item.id}>
                      <Link
                        className="text-primary underline"
                        href={`${specificationHref(projectId, item.id)}?tab=history&version=${item.version}`}
                      >
                        {item.title} · 版 {item.version}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : key === "evidence" ? (
                content.notes && (
                  <details className="text-sm">
                    <summary className="cursor-pointer">原文を表示</summary>
                    <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {content.notes}
                    </p>
                  </details>
                )
              ) : (
                <DesignDetails
                  projectId={projectId}
                  id={past.id}
                  values={values}
                  readOnly
                  revision={past.version}
                  tab={key}
                  focusPath={focusPath}
                  selectedPreviewField={field}
                  onPreviewField={setField}
                  onChange={() => undefined}
                />
              )}
            </section>
          ))}
      </div>
    </div>
  );
}

function useDesignDraft(row: SpecificationRead) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [conflict, setConflict] = useState<SpecificationRead | null>(null);
  const initial = initialValues(row.kind, row);
  const current = draft?.values ?? initial;
  const original = draft?.original ?? initial;
  const dirty = JSON.stringify(current) !== JSON.stringify(original);

  return {
    draft,
    setDraft,
    conflict,
    setConflict,
    initial,
    current,
    original,
    dirty,
  };
}

function useEditorTabs(
  row: SpecificationRead,
  params: ReturnType<typeof useSearchParams>,
) {
  const defaultTab = defaultDesignTab(
    row.kind,
    row.status,
    row.content.type === "api" && !!row.content.provisional,
  );
  const rawTab =
    params.get("tab") ??
    (params.get("focus")
      ? detailsTab(row.kind, params.get("focus")!)
      : defaultTab);
  const tabs =
    row.kind === "screen"
      ? screenTabs
      : row.kind === "api"
        ? [...designTabs.api, ["usage", "利用元・要求"] as const]
        : designTabs.database;
  const specSection =
    row.kind === "screen" &&
    ["basic", "fields", "events", "states"].includes(rawTab)
      ? rawTab
      : undefined;
  const supplementary = ["links", "impact", "review", "history"].includes(
    rawTab,
  )
    ? rawTab
    : null;
  const retainedTab = params.get("section");
  const candidateTab = supplementary ? (retainedTab ?? defaultTab) : rawTab;
  const tab =
    row.kind === "api" && ["request", "responses"].includes(candidateTab)
      ? "contract"
      : specSection
        ? "spec"
        : tabs.some(([key]) => key === candidateTab) && candidateTab !== "links"
          ? candidateTab
          : "content";
  const selectedTab =
    supplementary === "links" && row.kind === "screen" ? "links" : tab;
  const contractPart = candidateTab === "responses" ? "responses" : "request";
  const retainedSection =
    row.kind === "api" && tab === "contract" ? contractPart : tab;
  const tabList = useRef<HTMLDivElement>(null);
  const detailTrigger = useRef<HTMLButtonElement>(null);
  const { width: detailWidth, measureRef: measureDetail } =
    useGridViewportWidth();
  useLayoutEffect(() => {
    const list = tabList.current;
    if (!list) return;
    const revealActive = () => {
      const active = list.querySelector('[aria-selected="true"]');
      if (!active || list.scrollWidth <= list.clientWidth) return;
      const strip = list.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      if (item.left < strip.left) list.scrollLeft += item.left - strip.left;
      else if (item.right > strip.right)
        list.scrollLeft += item.right - strip.right;
    };
    revealActive();
    const resize = new ResizeObserver(revealActive);
    resize.observe(list);
    return () => resize.disconnect();
  }, [selectedTab]);

  return {
    tabs,
    specSection,
    supplementary,
    tab,
    selectedTab,
    retainedSection,
    tabList,
    detailTrigger,
    detailWidth,
    measureDetail,
  };
}

function useDesignGroupPicker(projectId: number, row: SpecificationRead) {
  const [groupPickerOpen, setGroupPickerOpen] = useState(false);
  const [groupDraft, setGroupDraft] = useState<{
    ids: string[];
    version: number;
  }>();
  const memberships = useQuery({
    queryKey: [...designKey(projectId), "memberships", row.id],
    queryFn: () => readMemberships(projectId, row.id),
    enabled: row.kind === "screen",
  });
  const collections = useQuery({
    queryKey: [...designKey(projectId), "collections"],
    queryFn: () => readDesignCollections(projectId),
    enabled: row.kind === "screen",
  });
  const groups =
    collections.data?.filter((item) => item.kind === "group") ?? [];
  const selectedGroups = groupDraft?.ids ?? memberships.data?.group_ids ?? [];

  return {
    groupPickerOpen,
    setGroupPickerOpen,
    groupDraft,
    setGroupDraft,
    memberships,
    collections,
    groups,
    selectedGroups,
  };
}

function ScreenReviewCounts({ current }: { current: Values }) {
  return (
    <div className="space-y-1 text-sm">
      <p>
        処理未定義　
        {current.content.type === "screen"
          ? (current.content.actions?.filter((event) => !event.steps?.length)
              .length ?? 0)
          : 0}
        件
      </p>
      <p>
        関連イベントのないボタン　
        {current.content.type === "screen"
          ? (current.content.artboards
              ?.flatMap((board) => board.components ?? [])
              .filter((item) => item.kind === "button" && !item.event_id)
              .length ?? 0)
          : 0}
        件
      </p>
    </div>
  );
}

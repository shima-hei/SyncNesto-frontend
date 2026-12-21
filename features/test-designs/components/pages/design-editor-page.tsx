"use client";

import { SaveStatus } from "@/components/shared/forms/save-status";
import { LinkTextarea } from "@/components/shared/smart-links/link-textarea";
import { MarkdownBodyText } from "@/components/shared/forms/markdown-body-text";
import { OverviewReturn } from "@/components/shared/navigation/overview-return";
import { VerificationReturn } from "@/features/requirement-verifications/components/verification-return";
import { RelatedSpecifications } from "@/features/specifications/components/related-specifications";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";

import {
  Activity,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useListReturnKey } from "@/hooks/use-list-return-focus";
import { useDesignTargets } from "../../hooks/use-design-targets";
import { useQuery } from "@tanstack/react-query";
import {
  ClipboardListIcon,
  LinkIcon,
  MessageSquareIcon,
  Redo2Icon,
  Settings2Icon,
  Undo2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ArtifactReleaseLink } from "@/features/artifact-releases/components/artifact-release-link";
import { ArtifactPublicationLink } from "@/features/artifact-publications/components/artifact-publication-link";
import { SourceCommentTabs } from "@/features/artifact-publications/components/source-comment-tabs";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { PageHeader } from "@/components/shared/layout/page-header";
import {
  InspectorFormRegistration,
  useInspectorFormGuard,
} from "@/components/shared/detail/inspector-form-guard";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useUrlTabState } from "@/hooks/use-url-tab-state";
import { DesignInspector } from "../shared/design-inspector";
import { PatternCell } from "../shared/pattern-cell";
import { readTestDesignProjectsProjectIdTestDesignsDesignIdGet as readDesign } from "@/lib/api/generated/test-designs/test-designs";
import { useDesignEditor } from "../../hooks/use-design-editor";
import { useConfirmAction } from "../../hooks/use-confirm-action";
import { useDesignPermissions } from "../../hooks/use-design-permissions";
import { insertItem, uid, type Design } from "../../lib/design";
import {
  addRow,
  deleteRows,
  editCells,
  gridData,
  sheetLabels,
  sheets,
} from "../../lib/sheets";
import { DesignGrid } from "../tables/design-grid";
import { CasesSection } from "../sections/cases-section";
import { DesignSaveComparison } from "../sections/design-save-comparison";
import {
  PatternTablesManager,
  type PatternTab,
} from "../sections/pattern-tables-manager";
import { useDesignComments } from "../../hooks/use-design-comments";
import {
  commentCounts,
  commentTargetKey,
  patternCommentIndex,
  patternNotificationTarget,
  matrixCommentFocus,
} from "../../lib/pattern-comments";
import {
  DesignCommentsPanel,
  type DesignCommentTarget,
} from "../sections/design-comments-panel";
import {
  RequirementLinksPanel,
  requirementLinksScope,
} from "../sections/requirement-links-panel";
import {
  caseCounts,
  createPatternTable,
  tableDesign,
} from "../../lib/pattern-tables";

export function DesignEditorPage({
  projectId,
  designId,
}: {
  projectId: number;
  designId: number;
}) {
  const permissions = useDesignPermissions(projectId);
  const query = useQuery({
    queryKey: ["test-design", projectId, designId],
    queryFn: () => readDesign(projectId, designId),
    retry: false,
    refetchOnWindowFocus: false,
  });
  if (query.isPending) return <p>テスト設計を読み込み中…</p>;
  if (query.error) return <p role="alert">{query.error.message}</p>;
  if (query.data.project_id !== projectId || query.data.id !== designId)
    return <p role="alert">案件とテスト設計書の組み合わせを確認できません。</p>;
  return (
    <Editor
      key={query.data.id}
      initial={query.data}
      permissions={permissions}
    />
  );
}

function Editor({
  initial,
  permissions,
}: {
  initial: Design;
  permissions: ReturnType<typeof useDesignPermissions>;
}) {
  const params = useSearchParams();
  const state = useDesignEditor(initial, permissions.edit);
  const { confirm, confirmDialogProps } = useConfirmAction();
  const { design, change } = state;
  const [sheet, setSheet] = useUrlTabState({
    values: sheets,
    defaultValue: "items",
    clearOnTabChange: ["case", "execution", "patternComment"],
  });
  const grid = useMemo(() => gridData(design, "items"), [design]);
  const readOnly =
    !permissions.edit ||
    state.loadingDraft ||
    state.saving ||
    state.pendingSave;
  const canSave = !readOnly && state.dirty && !state.saveForbidden;
  const saveButton = useRef<HTMLButtonElement>(null);
  const [runPending, setRunPending] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(
    params.get("item") ?? initial.items[0]?.id ?? "",
  );
  const [focusColumnKey, setFocusColumnKey] = useState<string | undefined>();
  const [focusRequest, setFocusRequest] = useState(0);
  const [activeItemId, setActiveItemId] = useState(selectedItem);
  const [commentTarget, setCommentTarget] =
    useState<DesignCommentTarget | null>(null);
  const [internalCommentRequest, setInternalCommentRequest] = useState(0);
  const [commentTargetLabel, setCommentTargetLabel] =
    useState("テスト設計書全体");
  const commentGuard = useInspectorFormGuard();
  const sharedCommentDirty = useRef(false);
  const [commentsOpened, setCommentsOpened] = useState(false);
  const activeItem = design.items.find(
    (item) => item.id === activeItemId && !item.is_spacer,
  );
  const [activeTable, setActiveTable] = useState<string | null>(
    params.get("table"),
  );
  const [inspector, updateInspector] = useState<
    "patterns" | "comments" | "requirements" | null
  >(
    params.get("tab") === "patterns" || params.get("table") ? "patterns" : null,
  );
  const setInspector = (value: typeof inspector) => {
    if (value === "comments") setCommentsOpened(true);
    updateInspector(value);
  };
  const [patternTab, setPatternTab] = useState<PatternTab>("combinations");

  const [commentFocus, setCommentFocus] = useState<{
    target: DesignCommentTarget;
    request: number;
  } | null>(null);
  const commentsQuery = useDesignComments(design.project_id, design.id);
  const counts = useMemo(
    () => commentCounts(commentsQuery.data ?? [], design),
    [commentsQuery.data, design],
  );
  const commentIndex = useMemo(() => patternCommentIndex(design), [design]);
  const scopeTargets = useMemo(
    () =>
      new Set(
        [...commentIndex.tables]
          .filter(([, tableId]) => tableId === activeTable)
          .map(([key]) => key),
      ),
    [commentIndex, activeTable],
  );

  const expandedCount = [...caseCounts(design).values()].reduce(
    (n, count) => n + count,
    0,
  );
  const changeCommentTarget = (target: DesignCommentTarget, label: string) => {
    const currentKey = commentTargetKey(
      commentTarget ?? { target_type: "design" },
    );
    if (currentKey !== commentTargetKey(target) && !commentGuard.allowLeave())
      return false;
    setCommentTarget(target);
    setCommentTargetLabel(label);
    return true;
  };
  const openTable = (id: string, tab: PatternTab = "combinations") => {
    const table = design.pattern_tables?.find((value) => value.id === id);
    if (
      !changeCommentTarget(
        { target_type: "pattern_table", target_id: id, field: "name" },
        `パターン表 · ${table?.name ?? "新規パターン"}`,
      )
    )
      return false;
    setActiveTable(id);
    setPatternTab(tab);
    setInspector("patterns");
    setCommentFocus(null);
    return true;
  };
  function selectItem(id: string) {
    setSelectedItem(id);
    setFocusColumnKey(undefined);
    setFocusRequest((request) => request + 1);
    setActiveItemId(id);
    setInspector(null);
  }

  const targets = useDesignTargets(state.saved, ({ kind, id }) => {
    if (kind === "item") {
      if (design.items.some((item) => item.id === id && !item.is_spacer))
        selectItem(id);
      return;
    }
    if (kind === "list") {
      setActiveTable(null);
      setCommentFocus(null);
      setInspector("patterns");
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(
            '[data-pattern-title="' + CSS.escape(id) + '"]',
          )
          ?.focus({ preventScroll: true }),
      );
      return;
    }
    if (design.pattern_tables?.some((table) => table.id === id))
      openTable(id, kind === "usage" ? "usage" : "combinations");
  });

  const openInternalComments = () => {
    setInternalCommentRequest((request) => request + 1);
    changeInspector("comments");
  };
  function selectPatternTarget(target: DesignCommentTarget, tableId: string) {
    setFocusColumnKey(undefined);
    setActiveTable(tableId);
    setPatternTab("combinations");
    setInspector("patterns");
    if (matrixCommentFocus(design, target))
      setCommentFocus((previous) => ({
        target,
        request: (previous?.request ?? 0) + 1,
      }));
  }

  const notice = params.get("patternComment");
  const readReturnItem = useListReturnKey(
    requirementLinksScope(design.project_id, design.id),
  );
  const restoreRequirements = useEffectEvent(() => {
    const key = readReturnItem();
    if (!key) return;
    const [itemId] = key.split(":");
    const item = design.items.find(
      (row) => !row.is_spacer && row.id === itemId,
    );
    if (
      !item ||
      sheet !== "items" ||
      (state.dirty && !state.numberingOnly) ||
      state.recovery ||
      state.pendingSave ||
      notice ||
      inspector ||
      document.activeElement !== document.body
    ) {
      readReturnItem(true);
      return;
    }
    setSelectedItem(item.id);
    setActiveItemId(item.id);
    setInspector("requirements");
  });
  useEffect(() => {
    if (permissions.isLoading || state.loadingDraft || !readReturnItem())
      return;
    const frame = requestAnimationFrame(() => restoreRequirements());
    return () => cancelAnimationFrame(frame);
  }, [permissions.isLoading, state.loadingDraft, readReturnItem]);
  const openedNotice = useRef<string | null>(null);
  const openNotification = useEffectEvent((id: string) => {
    if (commentsQuery.isError) {
      toast.error("通知のコメントを取得できませんでした。");
      return;
    }
    const target = patternNotificationTarget(
      design.id,
      commentsQuery.data ?? [],
      id,
    );
    const tableId =
      target &&
      commentIndex.tables.get(`${target.target_type}:${target.target_id}`);
    if (
      !target ||
      !tableId ||
      !design.pattern_tables?.some((table) => table.id === tableId) ||
      !matrixCommentFocus(tableDesign(design, tableId), target)
    ) {
      toast.info("通知の対象を現在の設計書で確認できません。");
      return;
    }
    const label =
      commentIndex.labels.get(commentTargetKey(target)) ??
      commentIndex.labels.get(
        commentTargetKey({
          ...target,
          field: target.target_type === "combination" ? "code" : "name",
        }),
      ) ??
      "組み合わせ";
    if (changeCommentTarget(target, label))
      selectPatternTarget(target, tableId);
  });
  // 再取得で作業中の選択を動かさず、下書きの確認を優先する。
  const waitForNotice =
    permissions.isLoading ||
    commentsQuery.isPending ||
    commentsQuery.isFetching ||
    state.loadingDraft ||
    (permissions.edit && !!state.recovery) ||
    state.pendingSave;
  useEffect(() => {
    if (!notice) {
      openedNotice.current = null;
      return;
    }
    if (waitForNotice || openedNotice.current === notice || sheet !== "items")
      return;
    openedNotice.current = notice;
    openNotification(notice);
  }, [notice, waitForNotice, sheet]);

  // 応答を待つ間に利用者が選んだペインや入力中のセルを優先する。
  function cancelPendingNotice() {
    if (!notice || openedNotice.current === notice) return;
    openedNotice.current = notice;
    targets.dismissNotice();
  }

  const commentsPanel = (
    <SourceCommentTabs
      projectId={design.project_id}
      sourceKind="test_design"
      sourceId={design.id}
      internalRequest={internalCommentRequest}
      className="scroll-mt-4"
      onSharedDirty={(dirty) => {
        sharedCommentDirty.current = dirty;
      }}
    >
      <DesignCommentsPanel
        projectId={design.project_id}
        designId={design.id}
        target={commentTarget}
        targetLabel={commentTargetLabel}
        disabled={state.dirty || state.saving}
        canComment={permissions.edit}
        customFieldLabels={Object.fromEntries(
          design.columns.map((column) => [column.key, column.label]),
        )}
        itemCodes={Object.fromEntries(
          design.items.map((item) => [item.id, item.code]),
        )}
        compact
        scopeTargets={
          commentTarget &&
          commentTarget.target_type !== "test_item" &&
          commentTarget?.target_type !== "design"
            ? scopeTargets
            : undefined
        }
        resolveTargetLabel={(target) => {
          const label = commentIndex.labels.get(commentTargetKey(target));
          if (label) return label;
          if (target.target_type === "combination") {
            const pattern = design.patterns.find(
              (pattern) => pattern.id === target.target_id,
            );
            const name = target.field?.startsWith("level:")
              ? commentIndex.factors.get(target.field.split(":")[1])?.name
              : target.field?.startsWith("expected:")
                ? commentIndex.expected.get(target.field.slice(9))?.name
                : undefined;
            if (pattern && name) return `${pattern.code} · ${name}`;
          }
        }}
        onSelectTarget={(target, label) => {
          if (!changeCommentTarget(target, label)) return;
          if (target.target_type === "test_item" && target.target_id) {
            if (design.items.some((item) => item.id === target.target_id)) {
              setActiveItemId(target.target_id);
              const columnKey = target.field ?? "code";
              if (
                gridData(design, "items").columns.some(
                  (column) => column.key === columnKey,
                )
              ) {
                setSelectedItem(target.target_id);
                setFocusColumnKey(columnKey);
                setFocusRequest((value) => value + 1);
              }
            } else {
              setActiveItemId("");
            }
            setInspector("comments");
            setSheet("items");
          } else if (target.target_type !== "design") {
            const tableId = commentIndex.tables.get(
              `${target.target_type}:${target.target_id ?? ""}`,
            );
            if (tableId) {
              selectPatternTarget(target, tableId);
              setSheet("items");
            }
          }
        }}
      />
    </SourceCommentTabs>
  );
  function changeInspector(next: typeof inspector) {
    if (inspector === "patterns" && next !== "patterns") targets.hidePanel();
    setInspector(next);
  }
  const manager = (
    <PatternTablesManager
      design={design}
      change={change}
      readOnly={readOnly}
      onUndo={state.undo}
      onRedo={state.redo}
      activeId={activeTable}
      targetHref={targets.href}
      onSaveAfterRename={() =>
        requestAnimationFrame(() => saveButton.current?.click())
      }
      onOpen={openTable}
      onView={(id) => {
        if (openTable(id)) targets.visit("table", id);
      }}
      onClose={() => {
        targets.closeTable();
        setActiveTable(null);
        setCommentFocus(null);
      }}
      onItem={(id) => {
        if (!commentGuard.allowLeave()) return;
        selectItem(id);
        if (targets.href("item", id))
          targets.visit("item", id, activeTable ?? undefined);
        else setSheet("items");
      }}
      onCommentTarget={changeCommentTarget}
      onOpenComments={openInternalComments}
      comments={commentsQuery.data ?? []}
      tab={patternTab}
      onTabChange={setPatternTab}
      commentFocus={commentFocus}
    />
  );
  return (
    <div
      className="flex min-w-0 flex-col gap-2"
      onPointerDownCapture={cancelPendingNotice}
      onKeyDownCapture={cancelPendingNotice}
      onClickCapture={cancelPendingNotice}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          if (canSave) void state.save();
        }
      }}
    >
      <OverviewReturn projectId={design.project_id} />
      <VerificationReturn projectId={design.project_id} />
      <Link
        href={`/projects/joined/${design.project_id}/test-designs`}
        onNavigate={(event) => {
          if (
            runPending ||
            (sharedCommentDirty.current &&
              !window.confirm("保存していない共有コメントを取り消しますか？"))
          )
            event.preventDefault();
        }}
        className="w-fit text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        ← テスト設計書一覧
      </Link>
      <PageHeader
        title={design.name}
        description={`テスト項目 ${design.items.filter((item) => !item.is_spacer).length}件 · パターン展開後 ${expandedCount}テストケース`}
        actions={
          <>
            <Popover open={infoOpen} onOpenChange={setInfoOpen}>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" size="sm">
                  <Settings2Icon aria-hidden />
                  設計書情報
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                aria-label="設計書情報"
                className="max-h-[min(70dvh,36rem)] w-[min(34rem,calc(100vw-1.5rem))] overflow-y-auto"
              >
                <div>
                  <PopoverTitle>設計書情報</PopoverTitle>
                  <PopoverDescription>
                    名前と説明を確認・編集します。変更は設計書の保存時に確定します。
                  </PopoverDescription>
                </div>
                <FieldGroup className="grid gap-3">
                  <Field>
                    <FieldLabel htmlFor="design-name">設計書名</FieldLabel>
                    <Input
                      id="design-name"
                      value={design.name}
                      maxLength={200}
                      disabled={!permissions.edit}
                      readOnly={readOnly}
                      onChange={(e) =>
                        change((d) => {
                          d.name = e.target.value;
                        })
                      }
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="design-description">説明</FieldLabel>
                    {!permissions.edit ? (
                      <div
                        id="design-description"
                        className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]"
                      >
                        <MarkdownBodyText
                          value={design.description || "未入力"}
                        />
                      </div>
                    ) : (
                      <LinkTextarea
                        id="design-description"
                        images={{
                          projectId: design.project_id,
                          kind: "test_design",
                        }}
                        value={design.description ?? ""}
                        rows={2}
                        readOnly={readOnly}
                        onValueChange={(value) =>
                          change((d) => {
                            d.description = value;
                          })
                        }
                      />
                    )}
                  </Field>
                </FieldGroup>
                <div className="flex justify-end">
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => setInfoOpen(false)}
                  >
                    閉じる
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
            {permissions.edit && (
              <>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="元に戻す"
                  title="元に戻す"
                  disabled={readOnly || !state.canUndo}
                  onClick={state.undo}
                >
                  <Undo2Icon aria-hidden />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="やり直す"
                  title="やり直す"
                  disabled={readOnly || !state.canRedo}
                  onClick={state.redo}
                >
                  <Redo2Icon aria-hidden />
                </Button>
              </>
            )}
            <ArtifactReleaseLink
              projectId={design.project_id}
              projectRoleKey={permissions.projectRoleKey}
              kind="test_design"
              sourceId={design.id}
              version={design.version}
            />
            <ArtifactPublicationLink
              projectId={design.project_id}
              projectRoleKey={permissions.projectRoleKey}
              kind="test_design"
              id={design.id}
              version={design.version}
              dirty={state.dirty}
            />
            {permissions.edit && (
              <Button
                ref={saveButton}
                type="button"
                aria-disabled={!canSave || undefined}
                tabIndex={state.dirty ? undefined : -1}
                className="aria-disabled:opacity-50"
                onClick={() => {
                  if (canSave) void state.save();
                }}
              >
                保存
              </Button>
            )}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-3 border-y py-2">
        <SaveStatus
          readOnly={!permissions.edit}
          saving={state.saving}
          conflict={Boolean(state.conflict)}
          unknown={
            state.checkFailed
              ? "保存結果を取得できませんでした。入力を保持しています。"
              : state.pendingSave
          }
          failed={state.saveFailed}
          dirty={state.dirty && (permissions.edit || !state.numberingOnly)}
          version={state.saved.version}
        />
        {(!permissions.edit || state.dirty) && (
          <span className="text-xs text-muted-foreground">
            {state.dirty && permissions.edit ? "編集元" : "参照版"} v
            {state.saved.version}
          </span>
        )}
        {state.numberingOnly && (
          <span className="text-xs text-muted-foreground">
            項目番号は表示順に振り直しています。
            {permissions.edit && "保存すると新しい番号を反映します。"}
          </span>
        )}
        {permissions.edit && state.pendingSave && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-disabled={state.checkingSave || undefined}
            className="aria-disabled:opacity-50"
            onClick={({ currentTarget }) =>
              void state.reconcileSave(() => {
                if (document.activeElement === currentTarget)
                  saveButton.current?.focus();
              })
            }
          >
            {state.checkingSave ? "確認中…" : "保存結果を確認"}
          </Button>
        )}
        {permissions.edit && (
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <Button size="sm" variant="outline" onClick={state.exportDraft}>
              編集内容を退避
            </Button>
          </div>
        )}
      </div>
      {permissions.edit && state.recovery && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-md border p-3"
        >
          <p className="text-sm">このブラウザに未保存の編集内容があります。</p>
          <Button
            variant="outline"
            disabled={readOnly}
            onClick={state.restoreDraft}
          >
            下書きを復元
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              confirm({
                title: "下書きを破棄しますか？",
                description: "ブラウザに残った未保存の下書きを削除します。",
                confirmLabel: "破棄",
                destructive: true,
                onConfirm: state.discardDraft,
              })
            }
          >
            下書きを破棄
          </Button>
        </div>
      )}
      {permissions.edit && state.draftError && (
        <p role="alert" className="text-sm">
          ブラウザへの下書き保存ができません。保存または「編集内容を退避」を使用してください。
        </p>
      )}
      {!design.items.some((item) => !item.is_spacer) && (
        <Alert className="mb-4">
          <AlertTitle>まず確認する操作を1件書きましょう</AlertTitle>
          <AlertDescription>
            対象の機能、手順、期待する結果から始めます。関連要件・画面・API設計を確認し、正常時と失敗時を具体的にします。条件の組合せが必要なら「パターン」を追加できます。
          </AlertDescription>
        </Alert>
      )}
      <Tabs
        value={sheet === "cases" ? "cases" : "items"}
        onValueChange={setSheet}
      >
        <TabsList
          variant="line"
          wrap
          className="flex w-full justify-start border-b"
        >
          {(["items", "cases"] as const).map((s) => (
            <TabsTrigger
              key={s}
              value={s}
              className="flex-none px-4 py-2"
              disabled={s !== "cases" && runPending}
            >
              {sheetLabels[s]}
              {s !== "cases" &&
                ` (${design.items.filter((item) => !item.is_spacer).length})`}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="flex min-w-0 items-start">
        <div className="min-w-0 flex-1">
          {sheet === "cases" && (
            <CasesSection
              onPendingChange={setRunPending}
              projectId={design.project_id}
              designId={design.id}
              version={design.version}
              dirty={state.dirty}
              onEditDesign={(itemId, tableId) => {
                setSelectedItem(itemId);
                setFocusColumnKey(undefined);
                setActiveTable(tableId ?? null);
                setSheet("items");
                setInspector(tableId ? "patterns" : null);
              }}
            />
          )}
          <Activity mode={sheet === "cases" ? "hidden" : "visible"}>
            <DesignGrid
              key={`${selectedItem}:${focusColumnKey ?? ""}:${focusRequest}`}
              focusRowId={selectedItem}
              focusColumnKey={focusColumnKey}
              sheet="items"
              viewScope={{ projectId: design.project_id, designId: design.id }}
              appendRow
              onSelection={(rowId, columnKey) => {
                const item = design.items.find((value) => value.id === rowId);
                if (!item || item.is_spacer) {
                  setActiveItemId("");
                  return;
                }
                setActiveItemId(item.id);
                if (columnKey !== "code") {
                  changeCommentTarget(
                    {
                      target_type: "test_item",
                      target_id: item.id,
                      field: columnKey,
                    },
                    `${item.code} · ${grid.columns.find((column) => column.key === columnKey)?.label ?? columnKey}`,
                  );
                } else {
                  changeCommentTarget(
                    {
                      target_type: "test_item",
                      target_id: item.id,
                    },
                    item.code,
                  );
                }
              }}
              {...grid}
              cellCommentCount={(row, column) =>
                counts.get(
                  commentTargetKey({
                    target_type: "test_item",
                    target_id: row.id,
                    field: column.key === "code" ? undefined : column.key,
                  }),
                ) ?? 0
              }
              onCellComment={openInternalComments}
              renderCell={(row, column) => {
                if (column.key !== "pattern_table_id") return undefined;
                const item = design.items.find((i) => i.id === row.id);
                if (!item || item.is_spacer) return null;
                const table = design.pattern_tables?.find(
                  (t) => t.id === item.pattern_table_id,
                );
                return (
                  <PatternCell
                    itemCode={item.code}
                    table={table}
                    tables={design.pattern_tables ?? []}
                    readOnly={readOnly}
                    onOpen={() => table && openTable(table.id)}
                    onSelect={(id) =>
                      change((d) => {
                        d.items.find(
                          (i) => i.id === item.id,
                        )!.pattern_table_id = id || null;
                        d.links = d.links.filter((l) => l.item_id !== item.id);
                      })
                    }
                    onCreate={() =>
                      change((d) => {
                        openTable(
                          createPatternTable(d, item.id),
                          "definitions",
                        );
                      })
                    }
                  />
                );
              }}
              layout={design.layout}
              readOnly={readOnly}
              onUndo={state.undo}
              onRedo={state.redo}
              onEdit={(edits, count) =>
                change((d) => {
                  editCells(d, "items", edits, count);
                })
              }
              onLayout={(layout) =>
                change((d) => {
                  d.layout = layout;
                })
              }
              onAdd={() => change((d) => addRow(d, "items"))}
              onInsert={
                sheet !== "cases"
                  ? (beforeId, spacer) =>
                      change((d) => insertItem(d, beforeId, spacer))
                  : undefined
              }
              onDelete={(ids) => {
                confirm({
                  title: `${ids.length}行を削除しますか？`,
                  description: `関連する紐付けも削除します。生成済みケースは保持します。保存前は元に戻せます。`,
                  confirmLabel: "削除",
                  destructive: true,
                  onConfirm: () => change((d) => deleteRows(d, "items", ids)),
                });
              }}
              onAddColumn={
                sheet !== "cases"
                  ? () => {
                      const label = window.prompt("追加する列名");
                      if (label?.trim())
                        change((d) => {
                          if (d.columns.length >= 100)
                            throw new Error("任意列は100列までです");
                          const id = uid();
                          d.columns.push({
                            id,
                            key: `custom_${id}`,
                            label: label.trim(),
                            position: d.columns.length,
                          });
                        });
                    }
                  : undefined
              }
              onDeleteColumn={
                sheet !== "cases"
                  ? (key) => {
                      confirm({
                        title: "選択した列を削除しますか？",
                        description:
                          "この列の入力値も削除します。保存前は元に戻せます。",
                        confirmLabel: "削除",
                        destructive: true,
                        onConfirm: () =>
                          change((d) => {
                            d.columns = d.columns.filter((c) => c.key !== key);
                            d.items.forEach((i) => {
                              if (i.custom_values) delete i.custom_values[key];
                            });
                            d.layout.cells = Object.fromEntries(
                              Object.entries(d.layout.cells ?? {}).filter(
                                ([k]) => !k.endsWith(`:${key}`),
                              ),
                            );
                          }),
                      });
                    }
                  : undefined
              }
            />
          </Activity>
        </div>
        <div
          className="sticky top-2 order-last ml-2 flex shrink-0 flex-col gap-1 rounded-md border bg-background p-0.5"
          role="group"
          aria-label="関連情報を開く"
        >
          {(
            [
              ["patterns", "パターン", ClipboardListIcon],
              ["comments", "コメント", MessageSquareIcon],
              ["requirements", "関連要件", LinkIcon],
            ] as const
          ).map(([value, label, Icon]) => (
            <Button
              key={value}
              type="button"
              size="icon-sm"
              variant={inspector === value ? "secondary" : "ghost"}
              aria-label={label}
              title={label}
              aria-expanded={inspector === value}
              onClick={() =>
                changeInspector(inspector === value ? null : value)
              }
            >
              <Icon aria-hidden />
            </Button>
          ))}
        </div>
        <DesignInspector
          active={inspector}
          projectId={design.project_id}
          targetLabel={inspector === "comments" ? undefined : activeItem?.code}
          onChange={changeInspector}
          onClose={() => changeInspector(null)}
        >
          <Activity mode={inspector === "patterns" ? "visible" : "hidden"}>
            {manager}
          </Activity>
          {commentsOpened && (
            <div hidden={inspector !== "comments"}>
              <InspectorFormRegistration.Provider value={commentGuard.register}>
                {commentsPanel}
              </InspectorFormRegistration.Provider>
            </div>
          )}
          <Activity mode={inspector === "requirements" ? "visible" : "hidden"}>
            {activeItem ? (
              <div className="flex flex-col gap-5">
                <RequirementLinksPanel
                  projectId={design.project_id}
                  designId={design.id}
                  itemId={activeItem.id}
                  itemCode={activeItem.code}
                  disabled={readOnly || state.dirty}
                  disabledMessage={
                    state.dirty
                      ? "設計書を保存すると紐付けを変更できます。"
                      : state.saving
                        ? "保存完了後に紐付けを変更できます。"
                        : !permissions.edit
                          ? "紐付けを変更する権限がありません。"
                          : undefined
                  }
                />
                {!state.dirty && !state.saving && (
                  <RelatedSpecifications
                    projectId={design.project_id}
                    targetType="test_item"
                    targetId={activeItem.id}
                  />
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                テスト項目を選択してください。
              </p>
            )}
          </Activity>
        </DesignInspector>
      </div>
      <Dialog
        open={permissions.edit && !!state.conflict}
        onOpenChange={(open) => {
          if (!open) state.dismissConflict();
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="pe-6">
              ほかのユーザーが設計を更新しました
            </DialogTitle>
            <DialogDescription>
              編集内容は保持されています。最新版を読み込む前に、必要な入力をファイルに退避してください。
            </DialogDescription>
          </DialogHeader>
          {permissions.edit && state.conflict && (
            <DesignSaveComparison
              saved={state.saved}
              input={design}
              latest={state.conflict}
              baseAvailable={state.baseAvailable}
            />
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={state.exportDraft}>
              自分の編集内容を退避
            </Button>
            <Button
              onClick={() =>
                confirm({
                  title: "未保存の変更を破棄しますか？",
                  description:
                    "最新の設計を読み込みます。自分の編集内容は失われるため、必要であれば先に退避してください。",
                  confirmLabel: "破棄して読み込む",
                  destructive: true,
                  onConfirm: state.useLatest,
                })
              }
            >
              最新の設計を読み込む
            </Button>
            <Button variant="outline" onClick={state.dismissConflict}>
              編集に戻る
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog {...state.confirmDialogProps} />
      <ConfirmDialog {...confirmDialogProps} />
    </div>
  );
}

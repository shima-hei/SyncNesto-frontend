"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  GridContextMenu,
  GridContextMenuItem,
} from "@/components/shared/grids/grid-context-menu";
import { guardCellComposition } from "@/lib/tables/cell-composition";
import {
  DesignTargetLink,
  type DesignTargetHref,
} from "../shared/design-target-link";
import {
  ArrowLeftIcon,
  MessageSquareIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import type { TestDesignCommentRead } from "@/lib/api/generated/model";
import { type Design } from "../../lib/design";
import {
  createPatternTable,
  deletePatternTable,
  tableDesign,
  editPatternTable,
} from "../../lib/pattern-tables";
import { PatternMatrix } from "../tables/pattern-matrix";
import { PatternDefinitions } from "./pattern-definitions";
import { useConfirmAction } from "../../hooks/use-confirm-action";
import {
  commentCounts,
  commentScopeKey,
  matrixCommentFocus,
  patternCommentIndex,
  type DesignCommentTarget,
} from "../../lib/pattern-comments";

export type PatternTab = "definitions" | "combinations" | "usage";

function PatternUsage({
  targetHref,
  items,
  onItem,
}: {
  targetHref: DesignTargetHref;
  items: Design["items"];
  onItem: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLocaleLowerCase();
  const visible = items.filter((item) =>
    `${item.code} ${item.content ?? ""} ${item.viewpoint ?? ""} ${item.target_feature ?? ""}`
      .toLocaleLowerCase()
      .includes(term),
  );
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-semibold">このパターンを使用しているテスト項目</h3>
      <Input
        type="search"
        aria-label="使用テスト項目を検索"
        placeholder="項目番号・テスト内容で検索"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <p className="text-xs text-muted-foreground">
        {visible.length} / {items.length}件
      </p>
      <div className="max-h-[560px] overflow-y-auto divide-y border-y">
        {visible.map((item) => (
          <DesignTargetLink
            key={item.id}
            id={item.id}
            kind="item"
            href={targetHref}
            className="flex w-full items-start gap-2 py-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            onOpen={onItem}
          >
            <span className="shrink-0 font-medium">{item.code}</span>
            <span className="min-w-0 line-clamp-2 break-words">
              {item.content || "テスト内容未入力"}
            </span>
          </DesignTargetLink>
        ))}
        {!visible.length && (
          <p className="p-4 text-sm text-muted-foreground">
            {items.length
              ? "該当するテスト項目はありません。"
              : "このパターンを使用しているテスト項目はありません。テスト項目の「パターン」セルから紐付けできます。"}
          </p>
        )}
      </div>
    </section>
  );
}

function PatternTitleInput({
  name,
  readOnly,
  onRename,
}: {
  name: string;
  readOnly: boolean;
  onRename: (name: string) => void;
}) {
  // Keep conversion candidates out of the design draft and its undo history.
  const [composition, setComposition] = useState<string | null>(null);
  return (
    <Input
      aria-label="パターン表名"
      className="h-10 border-transparent px-0 text-base font-semibold shadow-none hover:border-input focus-visible:border-input md:text-base"
      disabled={readOnly}
      value={composition ?? name}
      onCompositionStart={(event) => setComposition(event.currentTarget.value)}
      onCompositionEnd={(event) => {
        setComposition(null);
        if (event.currentTarget.value !== name)
          onRename(event.currentTarget.value);
      }}
      onChange={(event) => {
        const value = event.currentTarget.value;
        if (composition !== null) setComposition(value);
        else if (value !== name) onRename(value);
      }}
      onKeyDown={(event) => {
        guardCellComposition(event, composition !== null);
      }}
    />
  );
}

export function PatternTablesManager({
  design,
  change,
  readOnly,
  onUndo,
  onRedo,
  activeId,
  onSaveAfterRename,
  targetHref,
  onView,
  onOpen,
  onClose,
  onItem,
  onCommentTarget,
  onOpenComments,
  comments,
  tab,
  onTabChange,
  commentFocus,
}: {
  design: Design;
  change: (f: (d: Design) => void) => void;
  readOnly: boolean;
  onUndo: () => void;
  onRedo: () => void;
  activeId: string | null;
  onSaveAfterRename: () => void;
  targetHref: DesignTargetHref;
  onView: (id: string) => void;
  onOpen: (id: string, tab?: PatternTab) => void;
  onClose: () => void;
  onItem: (id: string) => void;
  onCommentTarget: (target: DesignCommentTarget, label: string) => void;
  onOpenComments: () => void;
  comments: TestDesignCommentRead[];
  tab: PatternTab;
  onTabChange: (tab: PatternTab) => void;
  commentFocus: { target: DesignCommentTarget; request: number } | null;
}) {
  const { confirm, confirmDialogProps } = useConfirmAction();
  const [editing, setEditing] = useState<string | null>(null);
  const cancelled = useRef(false);
  const nameField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!editing) return;
    const guard = (event: BeforeUnloadEvent) => {
      const input = nameField.current;
      if (input && input.value !== input.defaultValue) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [editing]);
  const renameAfterClose = useRef<string | null>(null);
  const [menuHost, setMenuHost] = useState<HTMLElement | null>(null);
  function startRename(id: string) {
    if (readOnly) return;
    cancelled.current = false;
    setEditing(id);
  }
  function finishRename(id: string, before: string, value: string) {
    setEditing(null);
    if (readOnly || cancelled.current || value === before) return;
    change((draft) => {
      const target = draft.pattern_tables?.find((t) => t.id === id);
      if (target) target.name = value;
    });
  }
  function focusTitle(id: string) {
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>(
          '[data-pattern-title="' + CSS.escape(id) + '"]',
        )
        ?.focus({ preventScroll: true }),
    );
  }
  const table = design.pattern_tables?.find((value) => value.id === activeId);
  const scoped = useMemo(
    () => (table ? tableDesign(design, table.id) : null),
    [design, table],
  );
  const counts = useMemo(
    () => commentCounts(comments, design),
    [comments, design],
  );
  const index = useMemo(() => patternCommentIndex(design), [design]);
  const stats = useMemo(() => {
    const result = new Map(
      (design.pattern_tables ?? []).map((table) => [
        table.id,
        { factors: 0, combinations: 0, used: 0, comments: 0 },
      ]),
    );
    for (const factor of design.factors) {
      const row = result.get(factor.table_id ?? "");
      if (row) row.factors++;
    }
    for (const pattern of design.patterns) {
      const row = result.get(pattern.table_id ?? "");
      if (row && pattern.enabled !== false) row.combinations++;
    }
    for (const item of design.items) {
      const row = result.get(item.pattern_table_id ?? "");
      if (row && !item.is_spacer) row.used++;
    }
    for (const comment of comments) {
      const row = result.get(index.tables.get(commentScopeKey(comment)) ?? "");
      if (row && !comment.deleted_at) row.comments++;
    }
    return result;
  }, [design, comments, index]);
  const openComment = (target: DesignCommentTarget, label: string) => {
    onCommentTarget(target, label);
    onOpenComments();
  };
  const tableComment = (id: string, name: string) =>
    openComment(
      { target_type: "pattern_table", target_id: id, field: "name" },
      `パターン表 · ${name}`,
    );
  const deleteMenu = (id: string, name: string) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="icon-sm"
          variant="ghost"
          disabled={readOnly}
          aria-label={`${name}の操作`}
        >
          <MoreHorizontalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-56"
        portalContainer={menuHost}
        onCloseAutoFocus={(event) => {
          if (renameAfterClose.current !== id) return;
          event.preventDefault();
          renameAfterClose.current = null;
          requestAnimationFrame(() => startRename(id));
        }}
      >
        <DropdownMenuGroup>
          {!activeId && !readOnly && (
            <DropdownMenuItem
              onSelect={() => {
                renameAfterClose.current = id;
              }}
            >
              <PencilIcon />
              名称変更
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            variant="destructive"
            onSelect={() =>
              confirm({
                title: `「${name}」を削除しますか？`,
                description: `使用中の${stats.get(id)?.used ?? 0}件の項目はパターン表なしになります。既存のケース結果は保持します。`,
                confirmLabel: "削除",
                destructive: true,
                onConfirm: () => {
                  change((d) => deletePatternTable(d, id));
                  if (activeId === id) onClose();
                },
              })
            }
          >
            <Trash2Icon />
            パターン表を削除
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  return (
    <>
      {table && scoped ? (
        <section className="@container flex min-w-0 flex-col gap-3">
          <Button
            variant="link"
            size="sm"
            className="self-start px-0 text-muted-foreground"
            onClick={onClose}
          >
            <ArrowLeftIcon data-icon="inline-start" />
            パターン管理一覧
          </Button>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="sr-only">{table.name}</h2>
              <PatternTitleInput
                key={table.id}
                name={table.name}
                readOnly={readOnly}
                onRename={(name) =>
                  change((d) => {
                    d.pattern_tables!.find(
                      (value) => value.id === table.id,
                    )!.name = name;
                  })
                }
              />
              <button
                type="button"
                className="rounded text-xs text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                onClick={() => onTabChange("usage")}
              >
                {stats.get(table.id)?.used ?? 0}テスト項目で使用
              </button>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => tableComment(table.id, table.name)}
            >
              <MessageSquareIcon data-icon="inline-start" />
              コメント {stats.get(table.id)?.comments ?? 0}件
            </Button>
            {deleteMenu(table.id, table.name)}
          </div>
          <Tabs
            value={tab}
            onValueChange={(value) => onTabChange(value as PatternTab)}
          >
            <TabsList variant="line" className="max-w-full">
              <TabsTrigger value="definitions">因子・水準</TabsTrigger>
              <TabsTrigger value="combinations">組み合わせ</TabsTrigger>
              <TabsTrigger value="usage">使用テスト項目</TabsTrigger>
            </TabsList>
            <div className="mt-2 min-w-0">
              <div className="min-w-0">
                <TabsContent value="definitions" className="mt-0">
                  <PatternDefinitions
                    design={scoped}
                    change={(mutate) =>
                      change((d) => editPatternTable(d, table.id, mutate))
                    }
                    readOnly={readOnly}
                    counts={counts}
                    onComment={openComment}
                  />
                </TabsContent>
                <TabsContent value="combinations" className="mt-0">
                  <PatternMatrix
                    key={`${table.id}:${commentFocus?.request ?? 0}`}
                    tableId={table.id}
                    design={scoped}
                    change={(mutate) =>
                      change((d) => editPatternTable(d, table.id, mutate))
                    }
                    readOnly={readOnly}
                    onUndo={onUndo}
                    onRedo={onRedo}
                    counts={counts}
                    focus={
                      commentFocus
                        ? matrixCommentFocus(scoped, commentFocus.target)
                        : null
                    }
                    onCommentTarget={onCommentTarget}
                    onOpenComments={onOpenComments}
                  />
                </TabsContent>
                <TabsContent value="usage" className="mt-0">
                  <PatternUsage
                    key={table.id}
                    targetHref={targetHref}
                    items={scoped.items.filter((item) => !item.is_spacer)}
                    onItem={onItem}
                  />
                </TabsContent>
              </div>
            </div>
          </Tabs>
        </section>
      ) : (
        <section
          ref={setMenuHost}
          className="@container flex min-w-0 flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">用途ごとのパターン表</h2>
            <Button
              disabled={readOnly}
              onClick={() =>
                change((d) => onOpen(createPatternTable(d), "definitions"))
              }
            >
              <PlusIcon data-icon="inline-start" />
              新しいパターン表を作成
            </Button>
          </div>
          <GridContextMenu
            portalContainer={menuHost}
            targetFrom={(element) => {
              if (element.closest("input,button:not([data-pattern-title])"))
                return;
              const id =
                element.closest<HTMLElement>("[data-pattern-row]")?.dataset
                  .patternRow;
              return design.pattern_tables?.find((t) => t.id === id);
            }}
            label={(row) => row.name + "の操作"}
            focusTarget={(element) =>
              element
                .closest("tr")
                ?.querySelector<HTMLElement>("[data-pattern-title]") ??
              undefined
            }
            actions={(row) => (
              <>
                <GridContextMenuItem afterClose onSelect={() => onView(row.id)}>
                  パターン表を開く
                </GridContextMenuItem>
                <GridContextMenuItem
                  afterClose
                  onSelect={() => onOpen(row.id, "usage")}
                >
                  使用テスト項目
                </GridContextMenuItem>
                {!readOnly && (
                  <GridContextMenuItem
                    afterClose
                    onSelect={() => startRename(row.id)}
                  >
                    名称変更
                  </GridContextMenuItem>
                )}
              </>
            )}
          >
            <Table className="table-fixed @min-[36rem]:table-auto">
              <TableHeader>
                <TableRow>
                  <TableHead>パターン表</TableHead>
                  <TableHead className="hidden @min-[36rem]:table-cell">
                    因子数
                  </TableHead>
                  <TableHead className="hidden @min-[36rem]:table-cell">
                    有効な組み合わせ
                  </TableHead>
                  <TableHead className="w-16 px-1 text-center @min-[36rem]:w-auto">
                    <span className="@min-[36rem]:hidden">使用</span>
                    <span className="hidden @min-[36rem]:inline">
                      使用テスト項目
                    </span>
                  </TableHead>
                  <TableHead className="w-20 px-1 text-center @min-[36rem]:w-auto">
                    コメント
                  </TableHead>
                  <TableHead className="w-10">
                    <span className="sr-only">操作</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(design.pattern_tables ?? []).map((value) => (
                  <TableRow
                    key={value.id}
                    data-pattern-row={value.id}
                    className="cursor-pointer hover:bg-muted/70"
                    aria-label={value.name + "を開く"}
                    onClick={(event) => {
                      if (
                        event.target instanceof Element &&
                        !event.target.closest("a,button,input")
                      )
                        onView(value.id);
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === "F2" &&
                        !readOnly &&
                        !editing &&
                        event.target instanceof Element &&
                        event.target.closest("[data-pattern-title]")
                      ) {
                        event.preventDefault();
                        startRename(value.id);
                      }
                    }}
                  >
                    <TableCell
                      className="max-w-72 font-medium whitespace-normal"
                      onClick={(event) => {
                        if (event.currentTarget !== event.target || readOnly)
                          return;
                        event.stopPropagation();
                        startRename(value.id);
                      }}
                    >
                      {editing === value.id && !readOnly ? (
                        <Input
                          autoFocus
                          ref={nameField}
                          aria-label="パターン表の名前"
                          data-design-editing=""
                          defaultValue={value.name}
                          maxLength={200}
                          onFocus={(event) => event.currentTarget.select()}
                          onKeyDown={(event) => {
                            if (guardCellComposition(event)) return;
                            // Blur commits to the design draft. Save from the next render
                            // so Ctrl/Cmd+S submits the edited value, not the previous name.
                            const save =
                              (event.ctrlKey || event.metaKey) &&
                              event.key.toLowerCase() === "s";
                            if (
                              !save &&
                              event.key !== "Enter" &&
                              event.key !== "Escape"
                            )
                              return;
                            event.preventDefault();
                            event.stopPropagation();
                            cancelled.current = event.key === "Escape";
                            event.currentTarget.blur();
                            focusTitle(value.id);
                            if (save) onSaveAfterRename();
                          }}
                          onBlur={(event) => {
                            const next = event.relatedTarget;
                            const dialog =
                              event.currentTarget.closest('[role="dialog"]');
                            finishRename(
                              value.id,
                              value.name,
                              event.currentTarget.value,
                            );
                            // Unmounting the editor can return focus to the sheet
                            // before the browser finishes moving to the next control.
                            if (dialog && next instanceof HTMLElement) {
                              requestAnimationFrame(() => {
                                if (
                                  document.activeElement === dialog &&
                                  dialog.contains(next)
                                )
                                  next.focus();
                              });
                            }
                          }}
                        />
                      ) : (
                        <DesignTargetLink
                          kind="table"
                          href={targetHref}
                          id={value.id}
                          onOpen={onView}
                          className="rounded-sm text-left wrap-anywhere underline underline-offset-4 decoration-muted-foreground/50 hover:decoration-current focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          {value.name || "名称未入力"}
                        </DesignTargetLink>
                      )}
                      <span className="mt-0.5 block text-xs font-normal text-muted-foreground tabular-nums @min-[36rem]:hidden">
                        因子 {stats.get(value.id)?.factors ?? 0}・有効{" "}
                        {stats.get(value.id)?.combinations ?? 0}組
                      </span>
                    </TableCell>
                    <TableCell className="hidden @min-[36rem]:table-cell">
                      {stats.get(value.id)?.factors ?? 0}
                    </TableCell>
                    <TableCell className="hidden @min-[36rem]:table-cell">
                      {stats.get(value.id)?.combinations ?? 0}
                    </TableCell>
                    <TableCell className="px-1 text-center">
                      <Button
                        className="max-w-full px-1 tabular-nums"
                        aria-label={
                          value.name +
                          "の使用テスト項目 " +
                          (stats.get(value.id)?.used ?? 0) +
                          "件"
                        }
                        variant="link"
                        size="sm"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpen(value.id, "usage");
                        }}
                      >
                        {stats.get(value.id)?.used ?? 0}件
                      </Button>
                    </TableCell>
                    <TableCell className="px-1 text-center">
                      <Button
                        className="max-w-full px-1 tabular-nums"
                        variant="ghost"
                        size="sm"
                        aria-label={`${value.name}のコメントを開く`}
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpen(value.id);
                          tableComment(value.id, value.name);
                        }}
                      >
                        <MessageSquareIcon data-icon="inline-start" />
                        {stats.get(value.id)?.comments ?? 0}件
                      </Button>
                    </TableCell>
                    <TableCell
                      className="px-1 text-center"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {deleteMenu(value.id, value.name)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </GridContextMenu>
          {!design.pattern_tables?.length && (
            <p className="text-sm text-muted-foreground">
              必要な用途ごとにパターン表を作成できます。表を使用しない項目も1ケースとして生成されます。
            </p>
          )}
        </section>
      )}
      <ConfirmDialog {...confirmDialogProps} />
    </>
  );
}

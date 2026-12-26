"use client";

import {
  useDeferredValue,
  useState,
  useMemo,
  type FormEvent,
  type ReactNode,
  type Ref,
} from "react";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import {
  CheckIcon,
  ArrowUpRightIcon,
  ChevronRightIcon,
  EllipsisIcon,
  ListIcon,
  NetworkIcon,
  PanelTopIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import type { CollectionRead, DesignNode } from "@/lib/api/generated/model";
import {
  designGroupRemovalImpactProjectsProjectIdDesignWorkspaceGroupsGroupIdRemovalImpactGet,
  removeDesignGroupProjectsProjectIdDesignWorkspaceGroupsGroupIdDelete,
} from "@/lib/api/generated/design-workspace/design-workspace";
import { cn } from "@/lib/utils";
import { specificationCode } from "../../lib/specification";
import {
  createDesignCollection,
  designKey,
  updateDesignCollection,
  updateMemberships,
} from "../../lib/workspace";
import { readScreenTreePage } from "../../lib/screen-graph";
import type { TreeScreen } from "../../lib/screen-tree";
import {
  DesignTreeStatus,
  DesignTreeCount,
  DesignTreeMore,
  deniedTreeRead,
} from "./design-tree-feedback";
import { DesignExplorer } from "./design-workspace-shell";
import { useScreenViewPreference } from "../../lib/screen-view-preference";
import { DesignTreeItem } from "./design-tree-item";
import { DiagramAction } from "./diagram-action";

export type GroupChange =
  | { kind: "add"; parent: string }
  | { kind: "rename" | "move" | "remove"; group: CollectionRead };
const rowButton =
  "min-h-8 w-full rounded px-2 text-start text-xs wrap-anywhere hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring";

function readTreeExpansion(value: string): Record<string, boolean> {
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

export function DiagramTree({
  searchRef,
  projectId,
  groups,
  groupStatus,
  group,
  overview,
  view = "diagram",
  unclassified = false,
  canCreate,
  canEdit,
  selected,
  selectedGroup,
  change,
  onChange,
  onGroup,
  onView,
  detailHref,
  onSelect,
  onOpen,
  onSave,
  onClose,
}: {
  searchRef?: Ref<HTMLInputElement>;
  projectId: number;
  groups: CollectionRead[];
  groupStatus?: ReactNode;
  group: string;
  overview: boolean;
  view?: "diagram" | "list" | "layouts";
  unclassified?: boolean;
  canCreate: boolean;
  canEdit: boolean;
  selected: Set<number>;
  selectedGroup?: string;
  change: GroupChange | null;
  onChange: (value: GroupChange | null) => void;
  onGroup: (id: string) => void;
  onView: (value: string) => void;
  detailHref?: (id: number) => string;
  onSelect: (node: TreeScreen, treeGroup: string, multiple: boolean) => void;
  onOpen: (node: TreeScreen) => void;
  onSave: () => Promise<void>;
  onClose?: () => void;
}) {
  const [serialized, saveOpen] = useScreenViewPreference<string>(
    projectId,
    "tree-expanded",
    "{}",
  );
  const open = useMemo(() => readTreeExpansion(serialized), [serialized]);
  const setOpen = (
    update: (state: Record<string, boolean>) => Record<string, boolean>,
  ) => saveOpen((value) => JSON.stringify(update(readTreeExpansion(value))));
  const [text, setText] = useScreenViewPreference<string>(
    projectId,
    "tree-search",
    "",
  );
  const [dragged, setDragged] = useState<string>();
  const [draggedScreen, setDraggedScreen] = useState<TreeScreen>();
  const addMembership = useMutation({
    mutationFn: ({
      node,
      destination,
    }: {
      node: TreeScreen;
      destination: CollectionRead;
    }) =>
      updateMemberships(projectId, node.id, {
        version: node.version,
        group_ids: [...(node.group_ids ?? []), destination.id],
      }),
    onSuccess: onSave,
  });
  const term = useDeferredValue(text.trim());
  const add = (parent: string) => {
    setOpen((previous) => ({ ...previous, [parent]: true }));
    onChange({ kind: "add", parent });
  };
  const inline = (parent: string) =>
    change?.kind === "add" &&
    change.parent === parent && (
      <li key={`add:${parent}`}>
        <InlineGroupName
          projectId={projectId}
          parent={parent}
          onClose={() => onChange(null)}
          onSave={onSave}
        />
      </li>
    );

  const branches = (parent: string | null): ReactNode =>
    groups
      .filter((item) => (item.parent_id ?? null) === parent)
      .map((item) => {
        const expanded =
          open[item.id] ??
          (item.id === group || isWithin(groups, group, item.id));
        return (
          <li key={item.id} className="space-y-0.5">
            {change?.kind === "rename" && change.group.id === item.id ? (
              <InlineGroupName
                key={item.id}
                projectId={projectId}
                parent={item.parent_id ?? ""}
                current={change.group}
                onClose={() => onChange(null)}
                onSave={onSave}
              />
            ) : (
              <div
                className={cn(
                  "group flex min-w-0 items-center rounded",
                  group === item.id && "bg-accent font-semibold",
                  selectedGroup === item.id &&
                    "bg-(--status-info-bg) font-semibold",
                )}
                draggable={canEdit && !change}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", item.id);
                  setDragged(item.id);
                }}
                onDragEnd={() => setDragged(undefined)}
                onDragOver={(event) => {
                  if (
                    draggedScreen &&
                    !draggedScreen.group_ids?.includes(item.id)
                  ) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "copy";
                  } else if (
                    dragged &&
                    dragged !== item.id &&
                    !isWithin(groups, item.id, dragged)
                  )
                    event.preventDefault();
                }}
                onDrop={(event) => {
                  if (draggedScreen) {
                    const source = draggedScreen;
                    setDraggedScreen(undefined);
                    if (
                      addMembership.isPending ||
                      source.group_ids?.includes(item.id)
                    )
                      return;
                    event.preventDefault();
                    if (
                      window.confirm(
                        `「${source.title}」を「${item.name}」にも追加しますか？現在の所属を保持します。`,
                      )
                    )
                      addMembership.mutate({ node: source, destination: item });
                    return;
                  }
                  const moving = groups.find((entry) => entry.id === dragged);
                  if (
                    !moving ||
                    moving.id === item.id ||
                    isWithin(groups, item.id, moving.id)
                  )
                    return;
                  event.preventDefault();
                  setDragged(undefined);
                  onChange({ kind: "move", group: { ...moving } });
                  setDropParent(item.id);
                }}
              >
                <DiagramAction
                  label={`${item.name}を${expanded ? "折りたたむ" : "展開"}`}
                  aria-expanded={expanded}
                  className="size-7 shrink-0"
                  onClick={() =>
                    setOpen((value) => ({ ...value, [item.id]: !expanded }))
                  }
                >
                  <ChevronRightIcon
                    className={cn("size-3.5", expanded && "rotate-90")}
                  />
                </DiagramAction>
                <button
                  type="button"
                  className={cn(rowButton, "min-w-0 px-0.5")}
                  aria-current={
                    group === item.id || selectedGroup === item.id
                      ? "true"
                      : undefined
                  }
                  onClick={() => onGroup(item.id)}
                >
                  {item.name}
                </button>
                {(canCreate || canEdit) && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`${item.name}の操作`}
                        title={`${item.name}の操作`}
                        className="size-7 shrink-0"
                      >
                        <EllipsisIcon />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {canCreate && (
                        <DropdownMenuItem onSelect={() => add(item.id)}>
                          子グループを追加
                        </DropdownMenuItem>
                      )}
                      {canEdit && (
                        <DropdownMenuItem
                          onSelect={() =>
                            onChange({ kind: "rename", group: item })
                          }
                        >
                          名称を変更
                        </DropdownMenuItem>
                      )}
                      {canEdit && (
                        <DropdownMenuItem
                          onSelect={() => {
                            setDropParent(undefined);
                            onChange({ kind: "move", group: item });
                          }}
                        >
                          グループを移動
                        </DropdownMenuItem>
                      )}
                      {canEdit && (
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() =>
                            onChange({ kind: "remove", group: item })
                          }
                        >
                          グループを削除
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            )}
            {expanded && (
              <ul className="ml-3 space-y-0.5 border-l pl-1">
                {inline(item.id)}
                <TreeScreens
                  projectId={projectId}
                  group={item.id}
                  selected={selected}
                  detailHref={detailHref}
                  onSelect={onSelect}
                  onOpen={onOpen}
                  onDrag={canEdit ? setDraggedScreen : undefined}
                />
                {branches(item.id)}
              </ul>
            )}
          </li>
        );
      });
  const [dropParent, setDropParent] = useState<string>();
  return (
    <DesignExplorer
      title="画面構成"
      actions={
        <>
          {canCreate && (
            <DiagramAction label="機能グループを追加" onClick={() => add("")}>
              <PlusIcon />
            </DiagramAction>
          )}
          {onClose && (
            <DiagramAction
              className="lg:hidden"
              label="画面構成を閉じる"
              onClick={onClose}
            >
              <XIcon />
            </DiagramAction>
          )}
        </>
      }
      search={
        <Input
          ref={searchRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={200}
          placeholder="画面・IDを検索"
          aria-label="画面構成を検索"
          className="h-8"
        />
      }
      views={
        <div className="space-y-0.5 border-b pb-2">
          <button
            type="button"
            className={cn(
              rowButton,
              "flex items-center gap-2",
              overview && "bg-accent font-semibold",
            )}
            aria-current={overview ? "true" : undefined}
            onClick={() => onGroup("")}
          >
            <NetworkIcon size={15} />
            全体構成
          </button>
          <button
            type="button"
            className={cn(
              rowButton,
              "flex items-center gap-2",
              view === "list" && "bg-accent font-semibold",
            )}
            aria-current={view === "list" ? "page" : undefined}
            onClick={() => onView("list")}
          >
            <ListIcon size={15} />
            画面一覧
          </button>
          <button
            type="button"
            className={cn(
              rowButton,
              "flex items-center gap-2",
              view === "layouts" && "bg-accent font-semibold",
            )}
            aria-current={view === "layouts" ? "page" : undefined}
            onClick={() => onView("layouts")}
          >
            <PanelTopIcon size={15} />
            共通レイアウト
          </button>
        </div>
      }
    >
      <FormApiError error={addMembership.error} />
      {groupStatus ??
        (term ? (
          <ul className="space-y-0.5">
            {inline("")}
            <TreeScreens
              projectId={projectId}
              query={term}
              group=""
              selected={selected}
              detailHref={detailHref}
              onSelect={onSelect}
              onOpen={onOpen}
              onDrag={canEdit ? setDraggedScreen : undefined}
            />
          </ul>
        ) : (
          <ul className="space-y-0.5">
            {inline("")}
            {branches(null)}
            <li>
              <div className="flex items-center">
                <DiagramAction
                  label="未分類を展開・折りたたむ"
                  className="size-7 shrink-0"
                  aria-expanded={!!open.unclassified}
                  onClick={() =>
                    setOpen((value) => ({
                      ...value,
                      unclassified: !value.unclassified,
                    }))
                  }
                >
                  <ChevronRightIcon
                    className={cn("size-3.5", open.unclassified && "rotate-90")}
                  />
                </DiagramAction>
                <button
                  type="button"
                  className={cn(
                    rowButton,
                    "px-0.5",
                    unclassified && "bg-accent font-semibold",
                  )}
                  aria-current={unclassified ? "true" : undefined}
                  onClick={() => onView("unclassified")}
                >
                  未分類
                </button>
              </div>
              {open.unclassified && (
                <ul className="ml-3 border-l pl-1">
                  <TreeScreens
                    projectId={projectId}
                    group=""
                    selected={selected}
                    detailHref={detailHref}
                    onSelect={onSelect}
                    onOpen={onOpen}
                    onDrag={canEdit ? setDraggedScreen : undefined}
                  />
                </ul>
              )}
            </li>
          </ul>
        ))}
      {(change?.kind === "move" || change?.kind === "remove") && (
        <GroupDialog
          key={`${change.kind}:${change.group.id}`}
          projectId={projectId}
          change={change}
          groups={groups}
          dropParent={dropParent}
          onSave={onSave}
          onClose={() => {
            setDropParent(undefined);
            onChange(null);
          }}
        />
      )}
    </DesignExplorer>
  );
}

function isWithin(groups: CollectionRead[], id: string, ancestor: string) {
  const seen = new Set<string>();
  let parent = groups.find((item) => item.id === id)?.parent_id;
  while (parent && !seen.has(parent)) {
    if (parent === ancestor) return true;
    seen.add(parent);
    parent = groups.find((item) => item.id === parent)?.parent_id;
  }
  return false;
}

function ScreenRow({
  href,
  node,
  active,
  onSelect,
  onOpen,
  onDrag,
}: {
  href?: string;
  node: TreeScreen;
  active: boolean;
  onSelect: (multiple: boolean) => void;
  onOpen: () => void;
  onDrag?: (node?: TreeScreen) => void;
}) {
  return (
    <li className="group/screen flex min-w-0 items-center">
      <DesignTreeItem
        href={href}
        className={cn(
          rowButton,
          "block min-h-7 min-w-0 truncate py-1",
          active && "bg-primary/12 font-semibold text-foreground",
        )}
        active={active}
        title={node.title}
        draggable={Boolean(onDrag)}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "copy";
          event.dataTransfer.setData("text/plain", specificationCode(node));
          onDrag?.(node);
        }}
        onDragEnd={() => onDrag?.()}
        onSelectItem={onSelect}
        onOpen={onOpen}
      >
        <span className="mr-1 font-mono text-[10px] text-muted-foreground">
          {specificationCode(node)}
        </span>
        {node.title}
      </DesignTreeItem>
      <DiagramAction
        label={`${node.title}の詳細を開く`}
        className="size-6 shrink-0 opacity-0 group-hover/screen:opacity-100 focus-visible:opacity-100"
        onClick={onOpen}
      >
        <ArrowUpRightIcon />
      </DiagramAction>
    </li>
  );
}

function TreeScreens({
  projectId,
  group,
  query = "",
  selected,
  detailHref,
  onSelect,
  onOpen,
  onDrag,
}: {
  projectId: number;
  group: string;
  query?: string;
  selected: Set<number>;
  detailHref?: (id: number) => string;
  onSelect: (node: TreeScreen, group: string, multiple: boolean) => void;
  onOpen: (node: TreeScreen) => void;
  onDrag?: (node?: TreeScreen) => void;
}) {
  const catalog = useInfiniteQuery({
    queryKey: [...designKey(projectId), "screen-tree", group, query],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      readScreenTreePage(projectId, group, query, pageParam, signal),
    getNextPageParam: (last) => last.next,
    retry: false,
  });
  if (
    catalog.isPending ||
    (catalog.isError &&
      (!catalog.isFetchNextPageError || deniedTreeRead(catalog.error)))
  ) {
    return (
      <li>
        <DesignTreeStatus query={catalog} />
      </li>
    );
  }
  const pages = catalog.data.pages;
  const rows = [
    ...new Map(
      pages.flatMap((page) => page.nodes).map((node) => [node.id, node]),
    ).values(),
  ];
  const total = pages[0].total;
  return (
    <>
      <li>
        <DesignTreeCount
          total={total}
          loaded={rows.length}
          empty={
            query ? "一致する画面はありません。" : "該当する画面はありません。"
          }
        />
      </li>
      {rows.map((node) => (
        <ScreenRow
          href={detailHref?.(node.id)}
          key={node.id}
          node={node}
          active={selected.has(node.id)}
          onSelect={(multiple) => onSelect(node, group, multiple)}
          onOpen={() => onOpen(node)}
          onDrag={onDrag}
        />
      ))}
      {catalog.hasNextPage && (
        <li>
          <DesignTreeMore query={catalog} />
        </li>
      )}
    </>
  );
}

function InlineGroupName({
  projectId,
  parent,
  current,
  onClose,
  onSave,
}: {
  projectId: number;
  parent: string;
  current?: CollectionRead;
  onClose: () => void;
  onSave: () => Promise<void>;
}) {
  const [name, setName] = useState(current?.name ?? "");
  const save = useMutation({
    mutationFn: () => {
      const data = {
        kind: "group" as const,
        name: name.trim(),
        parent_id: parent || null,
        configuration: current?.configuration ?? {},
        version: current?.version ?? 0,
      };
      return current
        ? updateDesignCollection(projectId, current.id, data)
        : createDesignCollection(projectId, data);
    },
    onSuccess: async () => {
      await onSave();
      onClose();
    },
  });
  return (
    <div>
      <form
        className="flex min-w-0 items-center gap-0.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() && !save.isPending) save.mutate();
        }}
      >
        <Input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-label="機能グループ名"
          maxLength={200}
          placeholder="機能グループ名"
          className="h-8 min-w-0"
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              (event.nativeEvent.isComposing || event.keyCode === 229)
            )
              event.preventDefault();
            if (
              event.key === "Escape" &&
              !event.nativeEvent.isComposing &&
              !save.isPending
            ) {
              event.preventDefault();
              event.stopPropagation();
              onClose();
            }
          }}
        />
        <DiagramAction
          type="submit"
          aria-disabled={save.isPending || !name.trim()}
          label="グループ名を保存"
        >
          <CheckIcon />
        </DiagramAction>
        <DiagramAction
          label="グループ編集を取消"
          onClick={onClose}
          disabled={save.isPending}
        >
          <XIcon />
        </DiagramAction>
      </form>
      <FormApiError error={save.error} />
    </div>
  );
}

function GroupDialog({
  projectId,
  change,
  groups,
  dropParent,
  onSave,
  onClose,
}: {
  projectId: number;
  change: { kind: "rename" | "move" | "remove"; group: CollectionRead };
  groups: CollectionRead[];
  dropParent?: string;
  onSave: () => Promise<void>;
  onClose: () => void;
}) {
  const { group, kind } = change;
  const removing = kind === "remove";
  const [parent, setParent] = useState(dropParent ?? group.parent_id ?? "");
  const impact = useQuery({
    queryKey: [...designKey(projectId), "group-removal", group.id],
    queryFn: () =>
      designGroupRemovalImpactProjectsProjectIdDesignWorkspaceGroupsGroupIdRemovalImpactGet(
        projectId,
        group.id,
      ),
    enabled: removing,
    retry: false,
  });
  const save = useMutation({
    mutationFn: async () => {
      if (removing) {
        if (!impact.data) return;
        await removeDesignGroupProjectsProjectIdDesignWorkspaceGroupsGroupIdDelete(
          projectId,
          group.id,
          { version: impact.data.version },
        );
      } else {
        await updateDesignCollection(projectId, group.id, {
          kind: "group",
          name: group.name,
          configuration: group.configuration,
          parent_id: parent || null,
          version: group.version,
        });
      }
    },
    onSuccess: async () => {
      await onSave();
      onClose();
    },
    onError: () => {
      if (removing) void impact.refetch();
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(value) => {
        if (!value && !save.isPending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {removing ? "グループを削除" : "グループを移動"}
          </DialogTitle>
          <DialogDescription>{group.name}</DialogDescription>
        </DialogHeader>
        {removing ? (
          <>
            <p className="text-sm">
              {impact.data
                ? `所属する設計 ${impact.data.members}件、子グループ ${impact.data.children}件。`
                : "削除の影響を確認しています。"}
            </p>
            <p className="text-sm text-muted-foreground">
              所属する設計と子グループを整理すると、グループとこの図の配置を削除できます。
            </p>
            <FormApiError error={impact.error} />
          </>
        ) : (
          <label className="grid gap-1 text-sm">
            移動先
            <select
              className="h-8 min-w-0 rounded border bg-background px-2"
              value={parent}
              onChange={(event) => setParent(event.target.value)}
            >
              <option value="">最上位</option>
              {groups
                .filter(
                  (item) =>
                    item.id !== group.id &&
                    !isWithin(groups, item.id, group.id),
                )
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        <FormApiError error={save.error} />
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="ghost"
            disabled={save.isPending}
            onClick={onClose}
          >
            取消
          </Button>
          <Button
            size="sm"
            variant={removing ? "destructive" : "default"}
            disabled={
              save.isPending ||
              (removing
                ? !impact.data ||
                  !!impact.data.members ||
                  !!impact.data.children
                : parent === (group.parent_id ?? ""))
            }
            onClick={() => save.mutate()}
          >
            {removing ? "削除" : "移動"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DiagramMemberships({
  projectId,
  node,
  groups,
  canEdit,
  onSaved,
}: {
  projectId: number;
  node: DesignNode;
  groups: CollectionRead[];
  canEdit: boolean;
  onSaved: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [choice, setChoice] = useState<string[]>([]);
  const [version, setVersion] = useState(node.version);
  const previous = node.group_ids ?? [];
  const save = useMutation({
    mutationFn: () =>
      updateMemberships(projectId, node.id, { version, group_ids: choice }),
    onSuccess: async () => {
      await onSaved();
      setOpen(false);
    },
  });
  const dirty =
    choice.length !== previous.length ||
    choice.some((id) => !previous.includes(id));
  const changeOpen = (value: boolean) => {
    if (
      save.isPending ||
      (!value &&
        dirty &&
        !window.confirm("保存していない所属の変更を取り消しますか？"))
    )
      return;
    if (value) {
      setChoice(previous);
      setVersion(node.version);
      setQuery("");
      save.reset();
    }
    setOpen(value);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (dirty && !save.isPending) save.mutate();
  };
  return (
    <section className="space-y-1.5">
      <div className="flex items-center justify-between gap-1">
        <h3 className="text-xs font-medium text-muted-foreground">
          所属グループ
        </h3>
        {canEdit && (
          <Popover open={open} onOpenChange={changeOpen}>
            <PopoverTrigger asChild>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="所属グループを編集"
                title="所属グループを編集"
                data-inspector-relation="edit-membership"
              >
                <PlusIcon />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="w-72 max-w-[calc(100vw-2rem)]"
            >
              <form className="grid min-w-0 gap-2" onSubmit={submit}>
                <h3 className="text-sm font-semibold">所属グループを編集</h3>
                <Input
                  aria-label="所属グループを検索"
                  placeholder="グループ名で検索"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <fieldset className="max-h-44 space-y-0.5 overflow-auto overscroll-contain">
                  <legend className="sr-only">追加・解除するグループ</legend>
                  {groups
                    .filter((group) =>
                      group.name
                        .toLowerCase()
                        .includes(query.trim().toLowerCase()),
                    )
                    .map((group) => (
                      <label
                        key={group.id}
                        className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs wrap-anywhere hover:bg-accent"
                      >
                        <input
                          type="checkbox"
                          checked={choice.includes(group.id)}
                          className="accent-primary"
                          onChange={(event) =>
                            setChoice((value) =>
                              event.target.checked
                                ? [...value, group.id]
                                : value.filter((id) => id !== group.id),
                            )
                          }
                        />
                        <span>{group.name}</span>
                        {previous.includes(group.id) && (
                          <span className="ml-auto shrink-0 text-muted-foreground">
                            現在の所属
                          </span>
                        )}
                      </label>
                    ))}
                  {!groups.some((group) =>
                    group.name
                      .toLowerCase()
                      .includes(query.trim().toLowerCase()),
                  ) && (
                    <p className="px-2 text-xs text-muted-foreground">
                      一致するグループがありません。
                    </p>
                  )}
                </fieldset>
                <FormApiError error={save.error} />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={save.isPending}
                    onClick={() => setOpen(false)}
                  >
                    取消
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!dirty || save.isPending}
                  >
                    所属を保存
                  </Button>
                </div>
              </form>
            </PopoverContent>
          </Popover>
        )}
      </div>
      <div className="flex flex-wrap gap-1">
        {previous.length ? (
          previous.map((id) => (
            <span
              key={id}
              className="max-w-full rounded bg-muted px-2 py-1 text-xs wrap-anywhere"
            >
              {groups.find((group) => group.id === id)?.name ?? id}
            </span>
          ))
        ) : (
          <span className="text-xs text-muted-foreground">未分類</span>
        )}
      </div>
    </section>
  );
}

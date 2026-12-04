"use client";

import { useDeferredValue, useMemo } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronRightIcon, EllipsisIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CollectionRead, DesignNode } from "@/lib/api/generated/model";
import { ApiError } from "@/lib/api/error";
import { apiClient } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { useScreenViewPreference } from "../../lib/screen-view-preference";
import { designKey, readDesignDiagram } from "../../lib/workspace";
import { DesignNodeList, type DesignExplorerNode } from "./design-node-list";
import {
  buildClassification,
  DesignClassifiedTree,
} from "./design-classified-tree";

type Kind = "api" | "database";
type Classification = "path" | "tag" | "group" | "set";

type ExplorerProps = {
  projectId: number;
  kind: Kind;
  groups: CollectionRead[];
  collections?: CollectionRead[];
  showEmptyGroups?: boolean;
  scope: string;
  set: string;
  schema: string;
  term: string;
  sort: Classification;
  selected: Set<number>;
  onSelect: (id: number) => void;
  onScope: (id: string) => void;
  onEdit?: (group: CollectionRead) => void;
};

const pageSize = 50;
const noGroup = "unclassified";
const indexPageSize = 100;

async function readExplorerIndex(
  { projectId, kind, set, schema }: ExplorerProps,
  scope: string,
  signal: AbortSignal,
) {
  const params = {
    kind,
    collection_id: set || undefined,
    namespace: schema || undefined,
    group_id: scope && scope !== noGroup ? scope : undefined,
    unclassified: scope === noGroup || undefined,
  };
  try {
    return await apiClient<DesignExplorerNode[]>(
      `/projects/${projectId}/design-workspace/explorer`,
      { signal, params },
    );
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404 && !error.code))
      throw error;
  }
  const read = (page: number) =>
    readDesignDiagram(
      projectId,
      {
        ...params,
        page,
        page_size: indexPageSize,
      },
      { signal },
    );
  const first = await read(1);
  const nodes = new Map(first.nodes.map((node) => [node.id, node]));
  const pages = Math.ceil(first.total / indexPageSize);
  for (let page = 2; page <= pages; page += 3) {
    const packets = await Promise.all(
      Array.from({ length: Math.min(3, pages - page + 1) }, (_, index) =>
        read(page + index),
      ),
    );
    for (const packet of packets) {
      for (const node of packet.nodes) nodes.set(node.id, node);
    }
  }
  if (nodes.size !== first.total) throw Error("探索の取得件数が一致しません");
  return [...nodes.values()];
}

function apiPaths(
  node: DesignExplorerNode,
  sort: Classification,
  names: Map<string, string>,
) {
  if (sort === "tag")
    return [...new Set(node.tags?.length ? node.tags : ["タグなし"])].map(
      (tag) => [tag],
    );
  if (sort === "set")
    return [
      [(node.collection_id && names.get(node.collection_id)) || "未分類"],
    ];
  if (node.identifier === "/") return [["/"]];
  const [root, ...parts] = node.identifier?.split("/").filter(Boolean) ?? [];
  return root ? [[`/${root}`, ...parts]] : [["パス未確定"]];
}

export function DesignCollectionTree(props: ExplorerProps) {
  const { projectId, kind, groups, scope, onScope, onEdit, sort, term } = props;
  const query = useDeferredValue(term.trim());
  const indexed = !query && kind === "api";
  const indexScope = sort === "group" ? "" : scope;
  const index = useQuery({
    queryKey: [
      ...designKey(projectId),
      "explorer-index",
      kind,
      props.set,
      props.schema,
      indexScope,
    ],
    queryFn: ({ signal }) => readExplorerIndex(props, indexScope, signal),
    enabled: indexed,
    retry: false,
    staleTime: 30_000,
  });
  const [stored, setStored] = useScreenViewPreference<string>(
    projectId,
    `design-tree-expanded:${kind}`,
    "",
  );
  const open = new Set(stored.split(",").filter(Boolean));
  const groupContents = useMemo(() => {
    const items = new Map(groups.map((group) => [group.id, group]));
    const members = new Map<string, Set<number>>();
    for (const node of index.data ?? []) {
      for (const groupId of node.group_ids?.length
        ? node.group_ids
        : [noGroup]) {
        let current: string | null | undefined = groupId;
        const visited = new Set<string>();
        while (current && !visited.has(current)) {
          visited.add(current);
          const entries = members.get(current) ?? new Set<number>();
          entries.add(node.id);
          members.set(current, entries);
          current = items.get(current)?.parent_id;
        }
      }
    }
    return members;
  }, [groups, index.data]);
  const selectedGroups = new Set([scope]);
  let ancestor = groups.find(({ id }) => id === scope)?.parent_id;
  while (ancestor && !selectedGroups.has(ancestor)) {
    selectedGroups.add(ancestor);
    ancestor = groups.find(({ id }) => id === ancestor)?.parent_id;
  }
  const grouped = Map.groupBy(
    kind !== "api" || props.showEmptyGroups
      ? groups
      : groups.filter(
          (group) =>
            groupContents.has(group.id) || selectedGroups.has(group.id),
        ),
    (group) => group.parent_id ?? "",
  );

  if (query) return <CollectionNodes {...props} query={query} group={scope} />;
  if (indexed && index.isPending)
    return (
      <p role="status" className="p-1 text-xs">
        探索を読み込み中…
      </p>
    );
  if (indexed && index.isError) {
    const rejected =
      index.error instanceof ApiError &&
      [401, 403].includes(index.error.status);
    return rejected ? (
      <p className="p-1 text-xs text-muted-foreground">
        探索を表示する権限がありません
      </p>
    ) : (
      <Button size="sm" variant="ghost" onClick={() => void index.refetch()}>
        探索の取得に失敗しました。再試行
      </Button>
    );
  }
  if (indexed && sort !== "group") {
    const names = new Map(props.collections?.map(({ id, name }) => [id, name]));
    const branches = buildClassification(index.data ?? [], (node) =>
      apiPaths(node, sort, names),
    );
    return branches.size ? (
      <DesignClassifiedTree
        projectId={projectId}
        kind={kind}
        classification={sort}
        branches={branches}
        selected={props.selected}
        onSelect={props.onSelect}
      />
    ) : (
      <p className="p-1 text-xs text-muted-foreground">
        該当するAPIはありません
      </p>
    );
  }

  function toggle(id: string) {
    const next = new Set(open);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setStored([...next].join(","));
  }

  function branch(group: CollectionRead | null, ancestry: Set<string>) {
    const id = group?.id ?? noGroup;
    if (ancestry.has(id)) return null;
    const children = grouped.get(id) ?? [];
    const expanded = open.has(id);
    const name = group?.name ?? "未分類";
    const lineage = new Set([...ancestry, id]);
    const direct = indexed
      ? (index.data?.filter(({ group_ids }) =>
          id === noGroup ? !group_ids?.length : group_ids?.includes(id),
        ) ?? [])
      : [];
    return (
      <li key={id}>
        <div className="flex min-w-0 items-center gap-0.5">
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={`${name}を${expanded ? "折り畳む" : "展開"}`}
            aria-expanded={expanded}
            onClick={() => toggle(id)}
          >
            <ChevronRightIcon className={cn(expanded && "rotate-90")} />
          </Button>
          <Button
            type="button"
            size="sm"
            variant={scope === id ? "secondary" : "ghost"}
            aria-current={scope === id ? "true" : undefined}
            className="min-w-0 flex-1 justify-start px-1"
            onClick={() => {
              onScope(id);
              if (!expanded) toggle(id);
            }}
          >
            <span className="truncate" title={name}>
              {name}
            </span>
            {indexed && (
              <span className="ml-auto text-muted-foreground">
                {groupContents.get(id)?.size ?? 0}
              </span>
            )}
          </Button>
          {group && onEdit && (
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`${name}の設定`}
              onClick={() => onEdit(group)}
            >
              <EllipsisIcon />
            </Button>
          )}
        </div>
        {expanded && (
          <div className="ms-3 border-s ps-1">
            {children.length > 0 && (
              <ul className="space-y-0.5">
                {children.map((child) => branch(child, lineage))}
              </ul>
            )}
            {indexed ? (
              direct.length > 0 ? (
                <DesignNodeList
                  nodes={direct}
                  selected={props.selected}
                  onSelect={props.onSelect}
                  sort="none"
                  groups={groups}
                  kind={kind}
                />
              ) : children.length === 0 ? (
                <p className="p-1 text-xs text-muted-foreground">
                  該当する設計はありません
                </p>
              ) : null
            ) : (
              <CollectionNodes
                {...props}
                query=""
                group={id}
                filterUnclassified={id === noGroup}
              />
            )}
          </div>
        )}
      </li>
    );
  }

  const root = new Set<string>();
  return (
    <ul className="space-y-0.5 border-t pt-2">
      {(grouped.get("") ?? []).map((group) => branch(group, root))}
      {branch(null, root)}
    </ul>
  );
}

function CollectionNodes({
  projectId,
  kind,
  groups,
  set,
  schema,
  sort,
  selected,
  onSelect,
  query,
  group,
  filterUnclassified = false,
}: ExplorerProps & {
  query: string;
  group: string;
  filterUnclassified?: boolean;
}) {
  const lookup = useInfiniteQuery({
    queryKey: [
      ...designKey(projectId),
      "explorer",
      kind,
      set,
      schema,
      group,
      query,
    ],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      readDesignDiagram(
        projectId,
        {
          kind,
          collection_id: set || undefined,
          group_id: group && group !== noGroup ? group : undefined,
          unclassified: group === noGroup || undefined,
          namespace: schema || undefined,
          q: query || undefined,
          page_size: pageSize,
          page: pageParam,
        },
        { signal },
      ),
    getNextPageParam: (last, _pages, current) =>
      current * pageSize < last.total ? current + 1 : undefined,
  });
  const nodes = useMemo(
    () =>
      lookup.data?.pages
        .flatMap((page) => page.nodes)
        .filter(
          (node: DesignNode) =>
            !(filterUnclassified || group === noGroup) ||
            !node.group_ids?.length,
        ) ?? [],
    [lookup.data, filterUnclassified, group],
  );

  if (lookup.isPending)
    return (
      <p role="status" className="p-1 text-xs">
        探索を読み込み中…
      </p>
    );
  if (lookup.isError && !lookup.data) {
    if (
      lookup.error instanceof ApiError &&
      [401, 403].includes(lookup.error.status)
    )
      return (
        <p className="p-1 text-xs text-muted-foreground">
          探索を表示する権限がありません
        </p>
      );
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => void lookup.refetch()}
      >
        探索の取得に失敗しました。再試行
      </Button>
    );
  }
  return (
    <>
      {nodes.length > 0 ? (
        <DesignNodeList
          nodes={nodes}
          selected={selected}
          onSelect={onSelect}
          sort={query || sort === "group" ? "none" : sort}
          groups={groups}
          kind={kind}
        />
      ) : (
        <p className="p-1 text-xs text-muted-foreground">
          {lookup.hasNextPage
            ? "取得済みの範囲に一致する項目はありません"
            : "該当する設計はありません"}
        </p>
      )}
      {lookup.hasNextPage && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={lookup.isFetchingNextPage}
          onClick={() => void lookup.fetchNextPage()}
        >
          {lookup.isFetchingNextPage
            ? "取得中…"
            : lookup.isFetchNextPageError
              ? "続きを再取得"
              : "続きを表示"}
        </Button>
      )}
    </>
  );
}

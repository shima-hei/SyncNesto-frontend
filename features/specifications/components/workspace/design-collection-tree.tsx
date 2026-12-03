"use client";

import { useDeferredValue, useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ChevronRightIcon, EllipsisIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CollectionRead, DesignNode } from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";
import { useScreenViewPreference } from "../../lib/screen-view-preference";
import { designKey, readDesignDiagram } from "../../lib/workspace";
import { DesignNodeList } from "./design-node-list";

type Kind = "api" | "database";
type Classification = "path" | "tag" | "group";

type ExplorerProps = {
  projectId: number;
  kind: Kind;
  groups: CollectionRead[];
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

export function DesignCollectionTree(props: ExplorerProps) {
  const { projectId, kind, groups, scope, onScope, onEdit, sort, term } = props;
  const query = useDeferredValue(term.trim());
  const [stored, setStored] = useScreenViewPreference<string>(
    projectId,
    `design-tree-expanded:${kind}`,
    "",
  );
  const open = new Set(stored.split(",").filter(Boolean));
  const grouped = useMemo(
    () => Map.groupBy(groups, (group) => group.parent_id ?? ""),
    [groups],
  );

  if (query || sort !== "group")
    return <CollectionNodes {...props} query={query} group={scope} />;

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
            <CollectionNodes
              {...props}
              query=""
              group={id}
              filterUnclassified={id === noGroup}
            />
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
          sort={sort === "group" ? "none" : sort}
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

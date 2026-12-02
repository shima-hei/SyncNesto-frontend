"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ListIcon, NetworkIcon, PanelTopIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { specificationCode, specificationHref } from "../../lib/specification";
import { useScreenPaneWidth } from "../../lib/screen-view-preference";
import {
  designKey,
  readDesignCollections,
  readDesignDiagram,
} from "../../lib/workspace";

export function ScreenNavigation({
  projectId,
  activeId,
  onNavigate,
}: {
  projectId: number;
  activeId: number;
  onNavigate: (event: { preventDefault: () => void }) => void;
}) {
  const [query, setQuery] = useState("");
  const mobile = useIsMobile();
  const treeSize = useScreenPaneWidth(projectId, "screen-tree-width", 208);
  const term = useDeferredValue(query);
  const base = `${specificationHref(projectId)}?kind=screen`;
  const catalog = useQuery({
    queryKey: [...designKey(projectId), "screen-tree", term],
    queryFn: () =>
      readDesignDiagram(projectId, { kind: "screen", q: term, page_size: 100 }),
  });
  const collections = useQuery({
    queryKey: [...designKey(projectId), "collections"],
    queryFn: () => readDesignCollections(projectId),
  });
  const groups =
    collections.data?.filter((item) => item.kind === "group") ?? [];
  const screens = catalog.data?.nodes ?? [];
  const items = (group?: string) =>
    screens
      .filter((node) =>
        group ? node.group_ids?.includes(group) : !node.group_ids?.length,
      )
      .map((node) => (
        <li key={node.id}>
          <Link
            href={specificationHref(projectId, node.id)}
            onNavigate={onNavigate}
            prefetch={false}
            aria-current={node.id === activeId ? "page" : undefined}
            className={cn(
              "block rounded-sm px-2 py-1.5 text-xs hover:bg-accent",
              node.id === activeId && "bg-accent font-semibold",
            )}
          >
            <span className="mr-1 font-mono text-[10px] text-muted-foreground">
              {specificationCode(node)}
            </span>
            {node.title}
          </Link>
        </li>
      ));
  const hasActive = (group: string) =>
    screens.some(
      (screen) => screen.id === activeId && screen.group_ids?.includes(group),
    );
  function branches(parent: string | null = null): React.ReactNode {
    return groups
      .filter((group) => (group.parent_id ?? null) === parent)
      .map((group) => (
        <details
          key={group.id}
          open={Boolean(term) || hasActive(group.id) || undefined}
          className="mt-1"
        >
          <summary className="cursor-pointer rounded-sm px-2 py-1.5 text-xs font-medium hover:bg-accent">
            {group.name}
          </summary>
          <div className="ml-2 border-l pl-1">
            <Link
              onNavigate={onNavigate}
              className="block px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
              href={`${base}&group=${group.id}`}
            >
              機能別の遷移図
            </Link>
            <ul>{items(group.id)}</ul>
            {branches(group.id)}
          </div>
        </details>
      ));
  }
  return (
    <aside
      aria-label="画面構成"
      style={!mobile ? { width: treeSize.width } : undefined}
      onPointerUp={treeSize.saveResize}
      className="max-h-[42dvh] min-w-0 space-y-2 overflow-auto rounded-md border bg-muted/20 p-2 md:max-h-[72dvh] md:min-h-80 md:max-w-[45vw] md:min-w-40 md:shrink-0 md:resize-x"
    >
      <h2 className="px-2 text-sm font-semibold">画面構成</h2>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        maxLength={200}
        aria-label="画面構成を検索"
        placeholder="画面を検索"
      />
      <nav className="space-y-1 border-b pb-2">
        {[
          ["", "全体構成", NetworkIcon],
          ["&view=list", "画面一覧", ListIcon],
          ["&view=layouts", "共通レイアウト", PanelTopIcon],
        ].map(([suffix, label, Icon]) => {
          const Glyph = Icon as typeof NetworkIcon;
          return (
            <Link
              key={String(suffix)}
              href={`${base}${suffix}`}
              onNavigate={onNavigate}
              className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-xs hover:bg-accent"
            >
              <Glyph className="size-4" />
              {String(label)}
            </Link>
          );
        })}
      </nav>
      {branches()}
      <details
        open={
          Boolean(term) ||
          screens.some(
            (row) => row.id === activeId && !row.group_ids?.length,
          ) ||
          undefined
        }
      >
        <summary className="cursor-pointer px-2 py-1.5 text-xs font-medium">
          未分類
        </summary>
        <ul className="ml-2 border-l pl-1">{items()}</ul>
      </details>
      {catalog.isError && (
        <p role="alert" className="text-xs text-destructive">
          画面構成を読み込めません。
        </p>
      )}
      {(catalog.data?.total ?? 0) > 100 && (
        <p className="text-xs text-muted-foreground">
          検索して対象の画面を絞り込めます。
        </p>
      )}
    </aside>
  );
}

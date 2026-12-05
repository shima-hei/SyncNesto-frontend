"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api/error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { readSpecification } from "../../lib/api";
import {
  kindLabels,
  specificationCode,
  specificationHref,
  specificationKeys,
  type Kind,
} from "../../lib/specification";
import { designKey, readDesignDiagram } from "../../lib/workspace";

export function DesignReferenceField({
  projectId,
  id,
  kind: initialKind = "api",
  onSelect,
  beforeNavigate,
  fixedKind = false,
  collectionId,
}: {
  projectId: number;
  id?: number | null;
  kind?: Kind;
  fixedKind?: boolean;
  collectionId?: string | null;
  onSelect?: (id: number | null) => void;
  beforeNavigate?: () => boolean;
}) {
  const current = useQuery({
    queryKey: specificationKeys.detail(projectId, id ?? 0),
    queryFn: () => readSpecification(projectId, id!),
    enabled: Boolean(id),
    retry: false,
  });
  const [kind, setKind] = useState(initialKind);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const q = useDeferredValue(search.trim());
  const result = useQuery({
    queryKey: [
      ...designKey(projectId),
      "reference-picker",
      kind,
      collectionId,
      q,
      page,
    ],
    queryFn: ({ signal }) =>
      readDesignDiagram(
        projectId,
        {
          kind,
          q,
          page,
          page_size: 12,
          include_references: false,
          collection_id: collectionId || undefined,
        },
        { signal },
      ),
    enabled: open,
    retry: false,
  });
  const choices =
    result.data?.nodes.filter(
      (item) =>
        collectionId === undefined ||
        (item.collection_id ?? null) === collectionId,
    ) ?? [];
  const row = current.data;
  const content = row?.content;
  const identifier =
    content?.type === "api"
      ? [content.method, content.path].filter(Boolean).join(" ")
      : content?.type === "database"
        ? [content.namespace, content.physical_name].filter(Boolean).join(".")
        : content?.type === "screen"
          ? content.route
          : undefined;
  const currentStatus = !id
    ? "参照先なし"
    : current.isPending
      ? "参照先を読み込み中…"
      : current.error instanceof ApiError && current.error.status === 403
        ? "閲覧権限がありません"
        : current.error instanceof ApiError && current.error.status === 404
          ? "参照先を確認できません"
          : "参照先の取得に失敗しました";
  return (
    <div className="space-y-1 text-sm">
      <p className="text-xs font-medium">参照先</p>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {row ? (
          <Link
            className="min-w-0 wrap-anywhere text-primary underline-offset-4 hover:underline"
            href={specificationHref(projectId, row.id)}
            onNavigate={(event) => {
              if (beforeNavigate?.() === false) event.preventDefault();
            }}
          >
            {specificationCode(row)} {row.title}
            {identifier && (
              <span className="ml-2 font-mono text-xs">{identifier}</span>
            )}
          </Link>
        ) : (
          <span role="status" className="text-xs text-muted-foreground">
            {currentStatus}
          </span>
        )}
        {onSelect && (
          <Popover
            open={open}
            onOpenChange={(value) => {
              if (value) setKind(row?.kind ?? initialKind);
              setOpen(value);
            }}
          >
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm">
                {id ? "参照先を変更" : "参照先を検索"}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-[min(28rem,90vw)]"
              aria-label="参照する設計を選択"
            >
              {!fixedKind && (
                <label className="grid gap-1 text-xs">
                  種別
                  <select
                    className="h-8 rounded-md border bg-background px-2"
                    value={kind}
                    onChange={(event) => {
                      setKind(event.target.value as Kind);
                      setPage(1);
                    }}
                  >
                    {Object.entries(kindLabels).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Input
                aria-label="参照先を検索"
                placeholder="コード・設計名・識別子"
                maxLength={200}
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
              {result.isPending ? (
                <p role="status">検索中…</p>
              ) : result.isError ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void result.refetch()}
                >
                  検索に失敗しました · 再試行
                </Button>
              ) : !choices.length ? (
                <p role="status">一致する設計がありません。</p>
              ) : (
                <div className="grid max-h-60 gap-1 overflow-auto">
                  {choices.map((candidate) => (
                    <Button
                      key={candidate.id}
                      variant="ghost"
                      className="h-auto min-h-8 justify-start text-left whitespace-normal"
                      onClick={() => {
                        onSelect(candidate.id);
                        setOpen(false);
                      }}
                    >
                      <span className="min-w-0 wrap-anywhere">
                        {specificationCode(candidate)} {candidate.title}
                        <span className="block font-mono text-xs text-muted-foreground">
                          {candidate.kind === "database"
                            ? [candidate.subtype, candidate.identifier]
                                .filter(Boolean)
                                .join(".")
                            : [candidate.subtype, candidate.identifier]
                                .filter(Boolean)
                                .join(" ")}
                        </span>
                      </span>
                    </Button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                >
                  前へ
                </Button>
                <span className="text-xs">
                  {page}ページ · {result.data?.total ?? "–"}件
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!result.data || page * 12 >= result.data.total}
                  onClick={() => setPage(page + 1)}
                >
                  次へ
                </Button>
              </div>
              {id && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    onSelect(null);
                    setOpen(false);
                  }}
                >
                  参照を解除
                </Button>
              )}
            </PopoverContent>
          </Popover>
        )}
      </div>
    </div>
  );
}

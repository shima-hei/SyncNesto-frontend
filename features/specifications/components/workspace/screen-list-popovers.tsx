"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { CopyIcon, XIcon } from "lucide-react";
import { AssigneeChoices } from "@/components/shared/forms/assignee-choices";
import { Popover as RadixPopover } from "radix-ui";
import { ApiError } from "@/lib/api/error";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type {
  CollectionRead,
  ScreenListMember,
  ScreenListReference,
} from "@/lib/api/generated/model";

import { readSpecification } from "../../lib/api";
import { specificationKeys } from "../../lib/specification";
import { ScreenApiSection } from "./screen-api-section";

function RelatedApiUses({
  projectId,
  screenId,
  apiId,
}: {
  projectId: number;
  screenId: number;
  apiId: number;
}) {
  const query = useQuery({
    queryKey: specificationKeys.detail(projectId, screenId),
    queryFn: () => readSpecification(projectId, screenId),
    retry: false,
  });
  if (query.isPending) return <p role="status">利用箇所を読み込み中…</p>;
  if (query.error instanceof ApiError && query.error.status === 403)
    return <p role="status">利用箇所の閲覧権限がありません。</p>;
  if (query.isError || query.data.content.type !== "screen")
    return (
      <DataLoadError
        error={query.error}
        isRetrying={query.isFetching}
        resourceName="利用箇所"
        onRetry={() => void query.refetch()}
      />
    );
  return (
    <ScreenApiSection
      projectId={projectId}
      content={query.data.content}
      apiId={apiId}
    />
  );
}

export function ScreenOwnerOptions({
  options,
  selected,
  status,
  onSelect,
  identifySameNames,
}: {
  options: ScreenListMember[];
  selected?: number | null;
  status?: string;
  identifySameNames?: boolean;
  onSelect: (id: number | null) => void;
}) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLocaleLowerCase();
  return (
    <AssigneeChoices
      users={options.filter(
        (member) =>
          !term ||
          member.name.toLocaleLowerCase().includes(term) ||
          (identifySameNames &&
            String(member.id).includes(term.replace(/^#/, ""))),
      )}
      identifySameNames={
        identifySameNames
          ? new Set(
              options
                .filter((item) =>
                  options.some(
                    (other) => other.id !== item.id && other.name === item.name,
                  ),
                )
                .map((item) => item.id),
            )
          : undefined
      }
      value={selected}
      clear
      search={search}
      onSearch={setSearch}
      status={status}
      onSelect={onSelect}
    />
  );
}

export function ScreenGroupOptions({
  groups,
  initial,
  onSave,
  saveLabel = "所属を保存",
}: {
  saveLabel?: string;
  groups: CollectionRead[];
  initial: string[];
  onSave: (ids: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(initial);
  const filtered = groups.filter((group) =>
    group.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <div className="space-y-2 p-2">
      <Input
        aria-label="機能グループを検索"
        placeholder="機能グループを検索"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <fieldset className="max-h-56 space-y-1 overflow-auto">
        <legend className="sr-only">所属する機能グループ</legend>
        {filtered.map((group) => (
          <label
            key={group.id}
            className="flex items-start gap-2 rounded px-1 py-1 text-sm hover:bg-muted"
          >
            <input
              type="checkbox"
              className="mt-1"
              checked={selected.includes(group.id)}
              disabled={selected.length >= 40 && !selected.includes(group.id)}
              onChange={(event) =>
                setSelected(
                  event.target.checked
                    ? [...selected, group.id]
                    : selected.filter((id) => id !== group.id),
                )
              }
            />
            <span className="min-w-0 wrap-anywhere">{group.name}</span>
          </label>
        ))}
        {!filtered.length && (
          <p className="p-1 text-xs text-muted-foreground">
            一致するグループはありません。
          </p>
        )}
      </fieldset>
      <Button size="sm" className="w-full" onClick={() => onSave(selected)}>
        {saveLabel}
      </Button>
    </div>
  );
}

export function ScreenReferencePopover({
  label,
  triggerId,
  items,
  href,
  guard,
  screen,
}: {
  label: string;
  triggerId?: string;
  screen?: { projectId: number; screenId: number };
  items: ScreenListReference[];
  href: (item: ScreenListReference) => string;
  guard: (event: { preventDefault: () => void }) => void;
}) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(20);
  const [apiId, setApiId] = useState<number>();
  if (!items.length) return <span aria-label={`${label} 0件`}>—</span>;
  const term = query.trim().toLocaleLowerCase();
  const visible = items.filter((item) =>
    [item.title, item.code, item.method, item.path].some((value) =>
      value?.toLocaleLowerCase().includes(term),
    ),
  );
  return (
    <Popover
      onOpenChange={(open) => {
        if (!open) {
          setQuery("");
          setLimit(20);
          setApiId(undefined);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 px-1 text-(--status-info-fg) hover:underline"
          id={triggerId}
          aria-label={`${label} ${items.length}件`}
        >
          {items.length}件
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={4}
        className="max-h-[var(--radix-popover-content-available-height)] w-[min(22rem,85vw)] gap-2 overflow-auto p-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">
            {label}{" "}
            <span className="font-normal text-muted-foreground">
              {items.length}件
            </span>
          </h3>
          <RadixPopover.Close asChild>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`${label}を閉じる`}
            >
              <XIcon />
            </Button>
          </RadixPopover.Close>
        </div>
        <Input
          aria-label={`${label}を検索`}
          placeholder="名前・IDで検索"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setLimit(20);
          }}
        />
        <ul
          className="max-h-[min(16rem,35dvh)] divide-y overflow-auto"
          aria-label={label}
        >
          {visible.slice(0, limit).map((item) => (
            <li key={item.id} className="space-y-1 py-2 text-xs">
              <Link
                className="block wrap-anywhere text-primary hover:underline"
                href={href(item)}
                prefetch={false}
                onNavigate={guard}
              >
                <span className="mr-1 font-mono">{item.code}</span>
                {item.title}
              </Link>
              {item.provisional != null && (
                <span className="text-muted-foreground">
                  {item.provisional
                    ? "仮API"
                    : item.method || item.path
                      ? "契約定義あり"
                      : "契約未定義"}
                </span>
              )}
              {(item.method || item.path) && (
                <p className="font-mono wrap-anywhere text-muted-foreground">
                  {item.method} {item.path}
                </p>
              )}
              {screen && (
                <div className="space-y-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1 text-xs"
                    aria-expanded={apiId === item.id}
                    onClick={() =>
                      setApiId(apiId === item.id ? undefined : item.id)
                    }
                  >
                    呼び出し・利用要求
                  </Button>
                  {apiId === item.id && (
                    <RelatedApiUses {...screen} apiId={item.id} />
                  )}
                </div>
              )}
            </li>
          ))}
          {visible.length > limit && (
            <li className="pt-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setLimit((count) => count + 20)}
              >
                さらに表示
              </Button>
            </li>
          )}
          {!visible.length && (
            <li className="py-2 text-xs text-muted-foreground">
              一致する項目はありません。
            </li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

export function ScreenCellText({
  value,
  children,
  onCopy,
}: {
  value: string;
  children: ReactNode;
  onCopy: (value: string) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(22rem,85vw)] space-y-2 p-3"
      >
        <p className="max-h-48 overflow-auto text-sm whitespace-pre-wrap wrap-anywhere">
          {value}
        </p>
        <Button size="sm" variant="ghost" onClick={() => onCopy(value)}>
          <CopyIcon /> コピー
        </Button>
      </PopoverContent>
    </Popover>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRightIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ApiError } from "@/lib/api/error";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import type {
  ScreenListRow,
  ScreenSpecification,
} from "@/lib/api/generated/model";
import { Popover as RadixPopover } from "radix-ui";
import { readSpecification } from "../../lib/api";
import { specificationKeys } from "../../lib/specification";

type PendingItem = { path: string; name: string; kind: string };

function listPending(content: ScreenSpecification) {
  // 一覧の既存集計と同じ4種類。遷移のイベント未割当は一覧集計に含まれない。
  const items: PendingItem[] = [];
  for (const event of content.actions ?? []) {
    const eventPath = `content/actions/${event.id}`;
    const eventName = event.name || "名称未定のイベント";
    if (!event.steps?.length)
      items.push({
        path: `${eventPath}/name`,
        name: eventName,
        kind: "処理未定義",
      });
    for (const step of event.steps ?? []) {
      const stepPath = `${eventPath}/steps/${step.id}`;
      const stepName = step.name || eventName;
      if (step.kind === "api" && !step.specification_id)
        items.push({ path: stepPath, name: stepName, kind: "利用API未設定" });
      for (const item of step.api_use?.items ?? []) {
        if (!item.contract_path)
          items.push({
            path: `${stepPath}/api_use/items/${item.id}`,
            name: item.name || stepName,
            kind: "利用要求の契約対応未確定",
          });
      }
    }
  }
  for (const board of content.artboards ?? []) {
    for (const component of board.components ?? []) {
      if (component.kind === "button" && component.event_id == null)
        items.push({
          path: `content/artboards/${board.id}/components/${component.id}/name`,
          name: component.name || "名称未定のボタン",
          kind: "関連イベント未設定",
        });
    }
  }
  return items;
}

type Props = {
  projectId: number;
  row: ScreenListRow;
  href: string;
  navigate: (event: { preventDefault: () => void }) => void;
};

function PendingDetails({ projectId, row, href, navigate }: Props) {
  const [search, setSearch] = useState("");
  const detail = useQuery({
    queryKey: specificationKeys.detail(projectId, row.id),
    queryFn: ({ signal }) => readSpecification(projectId, row.id, { signal }),
    retry: false,
  });
  if (detail.isPending) return <p role="status">未確定事項を読み込み中…</p>;
  if (detail.error instanceof ApiError && detail.error.status === 403)
    return <p role="status">未確定事項の閲覧権限がありません。</p>;
  if (detail.isError || detail.data.content.type !== "screen")
    return (
      <DataLoadError
        error={detail.error}
        isRetrying={detail.isFetching}
        resourceName="未確定事項"
        onRetry={() => void detail.refetch()}
      />
    );
  const items = listPending(detail.data.content);
  const term = search.trim().toLocaleLowerCase();
  const matches = items.filter((item) =>
    `${item.name} ${item.kind}`.toLocaleLowerCase().includes(term),
  );
  return (
    <>
      {items.length !== row.pending_count && (
        <p className="text-xs text-muted-foreground" role="status">
          現在の未確定事項は{items.length}件です。
        </p>
      )}
      <Input
        aria-label="未確定事項を検索"
        placeholder="項目・イベントを検索"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <ul
        className="min-h-0 flex-1 divide-y overflow-auto"
        aria-label="未確定事項の内訳"
      >
        {matches.map((item) => (
          <li key={item.path}>
            <Link
              href={`${href}&focus=${encodeURIComponent(item.path)}`}
              prefetch={false}
              onNavigate={navigate}
              className="flex min-w-0 items-center justify-between gap-2 px-1 py-2 hover:bg-accent"
            >
              <span className="min-w-0">
                <span className="block wrap-anywhere">{item.name}</span>
                <span className="text-xs text-muted-foreground">
                  {item.kind}
                </span>
              </span>
              <ArrowUpRightIcon
                className="size-3.5 shrink-0 text-(--status-info-fg)"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
        {!matches.length && (
          <li className="py-2 text-xs text-muted-foreground">
            {items.length
              ? "一致する項目はありません。"
              : "未確定事項はありません。"}
          </li>
        )}
      </ul>
    </>
  );
}

export function ScreenListPending(props: Props) {
  const [open, setOpen] = useState(false);
  const count = props.row.pending_count;
  if (count == null)
    return <span aria-label="未確定事項を取得していません">未取得</span>;
  if (!count) return <span aria-label="未確定事項 0件">—</span>;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          className="h-8 px-1 text-(--status-warning-fg)"
          aria-label={`未確定事項 ${count}件`}
        >
          {count}件
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        collisionPadding={8}
        aria-label="未確定事項"
        className="max-h-[min(23rem,var(--radix-popover-content-available-height))] w-[min(22rem,85vw)] gap-2 overflow-y-auto p-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">
            未確定事項{" "}
            <span className="text-(--status-warning-fg)">{count}件</span>
          </h3>
          <RadixPopover.Close asChild>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="未確定事項を閉じる"
            >
              <XIcon />
            </Button>
          </RadixPopover.Close>
        </div>
        {open && <PendingDetails {...props} />}
      </PopoverContent>
    </Popover>
  );
}

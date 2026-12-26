"use client";

import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { EmptyState } from "@/components/shared/feedback/empty-state";
import { Button } from "@/components/ui/button";
import type { OverviewAttentionGroup } from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";

import { attentionKinds, itemDue } from "../../lib/project-attention";
import { attentionHref } from "../../lib/project-overview-links";
import { DueBadge, kindLabel } from "./project-attention-section";

export type AttentionTarget = { kind: string };

export function ProjectAttentionDetails({
  projectId,
  groups,
  today,
  target,
}: {
  projectId: number;
  groups: OverviewAttentionGroup[];
  today: string;
  // 上の枠で押された種類。押すたびに新しい値を渡し、同じ種類でも移動し直す。
  target: AttentionTarget | null;
}) {
  if (groups.length === 0)
    return (
      <EmptyState message="閲覧できる範囲に、期限超過・ブロック・未解決の項目はありません。" />
    );
  return (
    <ul className="-my-1 divide-y">
      {groups.map((group, index) => (
        <AttentionGroup
          key={group.kind}
          projectId={projectId}
          group={group}
          today={today}
          initiallyOpen={index === 0}
          target={target?.kind === group.kind ? target : null}
        />
      ))}
    </ul>
  );
}

function AttentionGroup({
  projectId,
  group,
  today,
  initiallyOpen,
  target,
}: {
  projectId: number;
  group: OverviewAttentionGroup;
  today: string;
  initiallyOpen: boolean;
  target: AttentionTarget | null;
}) {
  const [open, setOpen] = useState(initiallyOpen || target !== null);
  const [handled, setHandled] = useState(target);
  const toggle = useRef<HTMLButtonElement>(null);
  if (target !== handled) {
    setHandled(target);
    if (target) setOpen(true);
  }
  useEffect(() => {
    if (!target) return;
    toggle.current?.scrollIntoView({ block: "center" });
    toggle.current?.focus({ preventScroll: true });
  }, [target]);

  const kind = attentionKinds[group.kind];
  const rowsId = `attention-${group.kind}`;
  return (
    <li className="py-1">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h3 className="min-w-0">
          <button
            ref={toggle}
            type="button"
            aria-expanded={open}
            aria-controls={rowsId}
            onClick={() => setOpen((value) => !value)}
            className="flex min-h-9 cursor-pointer items-center gap-2 rounded-sm text-left font-semibold focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronRightIcon
              aria-hidden
              className={cn("size-4 shrink-0", open && "rotate-90")}
            />
            {kindLabel(group.kind)}
            <span className="font-normal text-muted-foreground tabular-nums">
              {group.total}件
            </span>
          </button>
        </h3>
        {kind ? (
          <Button asChild variant="ghost" size="sm">
            <Link href={`/projects/joined/${projectId}${kind.path}`}>
              <span className="sr-only">{kind.label}：</span>
              {kind.filtered ? "一覧で見る" : "一覧を開く"}
            </Link>
          </Button>
        ) : null}
      </div>
      <div id={rowsId} hidden={!open} className="pb-2 pl-6">
        {group.items.length === 0 ? (
          <p className="py-1.5 text-muted-foreground">
            上の種類に表示しています
          </p>
        ) : (
          <ul>
            {group.items.map((item) => {
              const due = itemDue(item, today);
              return (
                <li key={item.target_id}>
                  <Link
                    href={attentionHref(projectId, item)}
                    className="-mx-2 grid gap-x-4 gap-y-0.5 rounded-sm px-2 py-2 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring @min-[40rem]/overview:grid-cols-[7rem_minmax(0,1fr)_9rem_7rem] @min-[40rem]/overview:items-center"
                  >
                    <span className="text-muted-foreground wrap-anywhere">
                      {item.code}
                    </span>
                    <span className="min-w-0 wrap-anywhere">{item.title}</span>
                    <span className="truncate text-muted-foreground">
                      {kind?.owned ? (
                        <>
                          <span className="sr-only">担当 </span>
                          {item.owner_name ?? "未割り当て"}
                        </>
                      ) : null}
                    </span>
                    <span className="text-muted-foreground">
                      {due ? (
                        <DueBadge due={due} />
                      ) : kind?.owned ? (
                        "期限なし"
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {group.total > group.items.length && group.items.length > 0 ? (
          <p className="pt-1 text-xs text-muted-foreground">
            {group.total}件中{group.items.length}件を表示しています。
            {kind?.note}
          </p>
        ) : kind?.note ? (
          <p className="pt-1 text-xs text-muted-foreground">{kind.note}</p>
        ) : null}
      </div>
    </li>
  );
}

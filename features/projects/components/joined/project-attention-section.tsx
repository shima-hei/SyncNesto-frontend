import {
  StatusBadge,
  StatusIndicator,
} from "@/components/shared/display/status-badge";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { OverviewAttentionGroup } from "@/lib/api/generated/model";

import {
  attentionKinds,
  groupDue,
  type DueLabel,
} from "../../lib/project-attention";

const CARD_LIMIT = 3;

export function DueBadge({ due }: { due: DueLabel }) {
  return due.overdue ? (
    <StatusIndicator tone="warning">{due.text}</StatusIndicator>
  ) : (
    <StatusBadge tone="neutral">{due.text}</StatusBadge>
  );
}

export function ProjectAttentionSection({
  groups,
  today,
  onOpen,
}: {
  groups: OverviewAttentionGroup[];
  today: string;
  // 種類を渡すとその明細を、渡さなければ明細のタブだけを開く。
  onOpen: (kind?: string) => void;
}) {
  const rest = groups.slice(CARD_LIMIT);
  return (
    <Card>
      <CardContent>
        <section aria-labelledby="project-attention-title">
          <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
            <h2
              id="project-attention-title"
              className="text-base font-semibold"
            >
              止まっていること
            </h2>
            {groups.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-auto min-h-7 max-w-full shrink -mr-2.5 whitespace-normal"
                onClick={() => onOpen()}
              >
                種類別にすべて見る
              </Button>
            ) : null}
          </div>
          {groups.length === 0 ? (
            <EmptyState
              className="pt-2"
              message="閲覧できる範囲に、期限超過・ブロック・未解決の項目はありません。"
            />
          ) : (
            <ul className="mt-3 grid gap-3 @min-[40rem]/overview:grid-cols-3">
              {groups.slice(0, CARD_LIMIT).map((group) => (
                <AttentionCard
                  key={group.kind}
                  group={group}
                  today={today}
                  onOpen={onOpen}
                />
              ))}
            </ul>
          )}
          {rest.length > 0 ? (
            <p className="mt-3 text-muted-foreground tabular-nums">
              ほかに{rest.length}種類：
              {rest
                .map(({ kind, total }) => `${kindLabel(kind)} ${total}`)
                .join("・")}
            </p>
          ) : null}
        </section>
      </CardContent>
    </Card>
  );
}

export const kindLabel = (kind: string) =>
  attentionKinds[kind]?.label ?? "確認が必要な項目";

function AttentionCard({
  group,
  today,
  onOpen,
}: {
  group: OverviewAttentionGroup;
  today: string;
  onOpen: (kind: string) => void;
}) {
  const due = groupDue(group, today);
  const first = group.items[0];
  return (
    <li className="relative flex min-w-0 flex-col gap-1 rounded-lg border p-3 hover:bg-muted/50 @max-[16rem]/overview:rounded-none @max-[16rem]/overview:border-x-0 @max-[16rem]/overview:px-0">
      <h3 className="font-semibold">
        <button
          type="button"
          onClick={() => onOpen(group.kind)}
          className="cursor-pointer rounded-sm text-left outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
        >
          {kindLabel(group.kind)}
          <span className="sr-only">の明細を開く</span>
        </button>
      </h3>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-2xl font-semibold tabular-nums">
          {group.total}
          <span className="ml-1 text-sm font-normal text-muted-foreground">
            件
          </span>
        </p>
        {due ? <DueBadge due={due} /> : null}
      </div>
      {first ? (
        <p className="flex gap-x-2 text-muted-foreground @max-[16rem]/overview:flex-wrap">
          <span
            className="truncate wrap-anywhere @max-[16rem]/overview:whitespace-normal"
            title={first.title}
          >
            {first.title}
          </span>
          {group.total > 1 ? (
            <span className="shrink-0">ほか{group.total - 1}件</span>
          ) : null}
        </p>
      ) : (
        <p className="text-muted-foreground">上の種類に表示しています</p>
      )}
    </li>
  );
}

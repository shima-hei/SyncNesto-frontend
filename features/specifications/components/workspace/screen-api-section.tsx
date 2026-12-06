"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { Button } from "@/components/ui/button";
import type {
  ProcessingStep,
  ScreenSpecification,
} from "@/lib/api/generated/model";
import { specificationCode, specificationHref } from "../../lib/specification";
import { designKey, searchDesignApis } from "../../lib/workspace";

const stages = {
  provisional: "仮登録",
  requested: "要求あり",
  contract: "契約定義済み",
  detailed: "詳細確認済み",
};

export function ScreenApiSection({
  projectId,
  content,
  onEvent,
  apiId,
}: {
  projectId: number;
  content: ScreenSpecification;
  onEvent?: (eventId: string) => void;
  apiId?: number;
}) {
  const usage = new Map<
    number,
    { key: string; name: string; event_id?: string; step?: ProcessingStep }[]
  >();
  for (const event of content.actions ?? [])
    for (const step of event.steps ?? []) {
      if (
        step.kind !== "api" ||
        !step.specification_id ||
        (apiId !== undefined && step.specification_id !== apiId)
      )
        continue;
      const id = step.specification_id;
      usage.set(id, [
        ...(usage.get(id) ?? []),
        {
          key: `${event.id}:${step.id}`,
          name: event.name || "名称未定のイベント",
          event_id: event.id,
          step,
        },
      ]);
    }
  for (const field of content.fields ?? []) {
    const id = field.options_api_id;
    if (id && (apiId === undefined || apiId === id))
      usage.set(id, [
        ...(usage.get(id) ?? []),
        { key: `field:${field.id}`, name: `${field.name}の選択肢` },
      ]);
  }
  const ids = [...usage.keys()].sort((a, b) => a - b);
  const candidates = useQuery({
    queryKey: [...designKey(projectId), "screen-api-summary", ids],
    enabled: ids.length > 0,
    queryFn: async ({ signal }) => {
      const chunks = Array.from(
        { length: Math.ceil(ids.length / 100) },
        (_, index) => ids.slice(index * 100, (index + 1) * 100),
      );
      const results = await Promise.all(
        chunks.map((api_ids) =>
          searchDesignApis(projectId, { api_ids, page_size: 100 }, { signal }),
        ),
      );
      return results.flatMap(({ items }) => items);
    },
  });
  if (!ids.length)
    return (
      <p className="text-sm text-muted-foreground">利用APIはありません。</p>
    );
  if (candidates.isPending)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        利用APIを読み込み中…
      </p>
    );
  return (
    <div className="space-y-2 text-sm" aria-label="利用API">
      <FormApiError error={candidates.error} />
      {candidates.data?.map((api) => {
        const entries = usage.get(api.id) ?? [];
        return (
          <details key={api.id} className="rounded-md border px-3 py-2">
            <summary className="cursor-pointer break-words">
              <span className="font-mono text-xs text-muted-foreground">
                {specificationCode({ id: api.id, kind: "api" })}
              </span>{" "}
              <span className="font-medium">{api.title}</span>{" "}
              <span className="font-mono text-xs text-muted-foreground">
                {api.method && api.path
                  ? `${api.method} ${api.path}`
                  : stages[api.maturity]}
              </span>{" "}
              <span className="text-xs text-muted-foreground">
                {entries.length}箇所
              </span>
            </summary>
            <ul className="mt-2 divide-y">
              {entries.map((entry) => (
                <li key={entry.key} className="space-y-1 py-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="break-words font-medium">
                      {entry.name}
                    </span>
                    {entry.step?.name &&
                      entry.step.name !== api.title &&
                      entry.step.name !== entry.name && (
                        <span>{entry.step.name}</span>
                      )}
                    {onEvent && entry.event_id && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onEvent(entry.event_id!)}
                      >
                        イベントを開く
                      </Button>
                    )}
                  </div>
                  {entry.step &&
                    (entry.step.api_use?.items?.length ? (
                      <ul className="space-y-1 text-xs">
                        {entry.step.api_use.items.map((item) => (
                          <li key={item.id} className="break-words">
                            {item.direction === "input" ? "入力" : "出力"}　
                            {item.name || "名称未定"}
                            {item.contract_path
                              ? ` → ${item.contract_path}`
                              : " · 契約との対応未確定"}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        呼び出しに固有の利用要求は未登録
                      </p>
                    ))}
                </li>
              ))}
            </ul>
            <Link
              className="text-xs text-primary underline"
              href={`${specificationHref(projectId, api.id)}?tab=usage`}
            >
              API契約と利用要求を開く
            </Link>
          </details>
        );
      })}
      {candidates.data && candidates.data.length < ids.length && (
        <p className="text-xs text-muted-foreground">
          APIとして表示できない参照が{ids.length - candidates.data.length}
          件あります。元のイベントまたは項目で参照先を確認できます。
        </p>
      )}
    </div>
  );
}

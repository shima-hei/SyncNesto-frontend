"use client";

import Link from "next/link";
import { useDeferredValue, useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ApiMergeApply } from "@/lib/api/generated/model";
import {
  specificationCode,
  specificationHref,
  specificationKeys,
  statusLabels,
} from "../../lib/specification";
import {
  applyDesignApiMerge,
  designKey,
  previewDesignApiMerge,
  searchDesignApis,
} from "../../lib/workspace";

export function ApiMergePanel({
  projectId,
  sourceId,
}: {
  projectId: number;
  sourceId: number;
}) {
  const cache = useQueryClient();
  const searchId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<{
    id: number;
    requestId: string;
  }>();
  const search = useDeferredValue(query.trim());
  const candidates = useQuery({
    queryKey: [...designKey(projectId), "api-merge-candidates", search],
    queryFn: ({ signal }) =>
      searchDesignApis(projectId, { q: search, page_size: 12 }, { signal }),
    enabled: open && !selection,
  });
  const preview = useQuery({
    queryKey: [
      ...designKey(projectId),
      "api-merge-preview",
      sourceId,
      selection?.id,
    ],
    queryFn: ({ signal }) =>
      previewDesignApiMerge(
        projectId,
        { source_id: sourceId, target_id: selection!.id },
        { signal },
      ),
    enabled: open && Boolean(selection),
    retry: false,
  });
  const merge = useMutation({
    mutationFn: (command: ApiMergeApply) =>
      applyDesignApiMerge(projectId, command),
    onSuccess: async () => {
      toast.success("仮APIの利用元を統合しました");
      await Promise.all([
        cache.invalidateQueries({ queryKey: specificationKeys.all(projectId) }),
        cache.invalidateQueries({ queryKey: designKey(projectId) }),
      ]);
    },
  });
  const plan = preview.data;
  const results = candidates.data?.items.filter((item) => item.id !== sourceId);
  return (
    <details
      className="rounded-md border px-3 py-2 text-sm"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-medium">
        仮APIを既存APIに統合
      </summary>
      {open && (
        <>
          {!selection ? (
            <search className="flex flex-col gap-2 pt-2">
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor={searchId}>統合先のAPIを検索</FieldLabel>
                  <Input
                    id={searchId}
                    type="search"
                    name="api-query"
                    placeholder="名前・ID・パス"
                    value={query}
                    maxLength={200}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </Field>
              </FieldGroup>
              {candidates.isPending && <p role="status">候補を読み込み中…</p>}
              <FormApiError error={candidates.error} />
              {results?.length === 0 && <p>統合先の候補はありません。</p>}
              {!!results?.length && (
                <ul className="max-h-64 divide-y overflow-auto">
                  {results.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-1"
                    >
                      <div className="min-w-0">
                        <p className="break-words">{item.title}</p>
                        <p className="text-xs text-muted-foreground">
                          API-{item.id} · {item.path || "パス未定"}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`${item.title}への統合の影響を確認`}
                        onClick={() =>
                          setSelection({
                            id: item.id,
                            requestId: crypto.randomUUID(),
                          })
                        }
                      >
                        影響を確認
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {(candidates.data?.total ?? 0) > 12 && (
                <p className="text-xs text-muted-foreground">
                  先頭12件を表示しています。APIの名前やIDで絞り込めます。
                </p>
              )}
            </search>
          ) : (
            <section className="flex flex-col gap-2 pt-2">
              {preview.isPending && <p role="status">影響を確認中…</p>}
              <FormApiError error={preview.error || merge.error} />
              {plan && (
                <>
                  <h3 className="font-medium">
                    {plan.source.title} → {plan.target.title}
                  </h3>
                  <p>
                    {plan.screens.length}画面・利用要求
                    {plan.screens.reduce(
                      (total, screen) => total + screen.requirements,
                      0,
                    )}
                    件を付け替えます。利用要求のIDと過去の固定版は維持されます。
                  </p>
                  <ul className="max-h-56 divide-y overflow-auto border-y">
                    {plan.screens.map((screen) => (
                      <li key={screen.id} className="py-1.5">
                        <p>{screen.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {statusLabels[
                            screen.status as keyof typeof statusLabels
                          ] ?? screen.status}
                          {" · "}版{screen.version} · 呼び出し {screen.calls}件
                          · 選択肢取得元 {screen.option_sources}件 · 利用要求{" "}
                          {screen.requirements}件
                        </p>
                      </li>
                    ))}
                  </ul>
                  {plan.screens.some((screen) =>
                    ["in_review", "approved"].includes(screen.status),
                  ) && (
                    <p>
                      レビュー中・承認済み画面には再レビュー用の下書き版を作成します。
                    </p>
                  )}
                  {!!plan.manual_references.length && (
                    <div>
                      <p>これらの設計からの参照を付け替えると統合できます。</p>
                      <ul className="flex flex-col gap-1">
                        {plan.manual_references.map((row) => (
                          <li key={row.id}>
                            <Link
                              className="text-primary underline"
                              href={specificationHref(projectId, row.id)}
                            >
                              {specificationCode(row)} {row.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={merge.isPending}
                  onClick={() => {
                    merge.reset();
                    setSelection(undefined);
                  }}
                >
                  統合先を選び直す
                </Button>
                {merge.isError && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      merge.reset();
                      void preview.refetch();
                    }}
                  >
                    影響を再確認
                  </Button>
                )}
                {plan && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      merge.isPending ||
                      merge.isSuccess ||
                      preview.isFetching ||
                      preview.isError ||
                      !!plan.manual_references.length
                    }
                    onClick={() =>
                      merge.mutate({
                        source_id: sourceId,
                        target_id: selection.id,
                        request_id: selection.requestId,
                        fingerprint: plan.fingerprint,
                      })
                    }
                  >
                    利用元を統合
                  </Button>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </details>
  );
}

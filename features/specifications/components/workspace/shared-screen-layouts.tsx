"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type {
  ScreenSpecification,
  SharedLayoutAssignment,
} from "@/lib/api/generated/model";
import { specificationHref } from "../../lib/specification";
import { usePinnedScreenLayouts } from "../../lib/shared-screen-layouts";
import { designKey, readDesignDiagram } from "../../lib/workspace";

export function SharedScreenLayouts({
  projectId,
  content,
  readOnly,
  onChange,
}: {
  projectId: number;
  content: ScreenSpecification;
  readOnly: boolean;
  onChange: (layouts: SharedLayoutAssignment[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const layouts = content.shared_layouts ?? [];
  const pinned = usePinnedScreenLayouts(projectId, open ? layouts : []);
  const candidates = useQuery({
    queryKey: [...designKey(projectId), "layout-candidates"],
    queryFn: () =>
      readDesignDiagram(projectId, {
        kind: "screen",
        screen_kind: "layout",
        page_size: 100,
      }),
    enabled: open,
  });
  const candidate = candidates.data?.nodes.find(
    (node) => node.id === Number(selected),
  );
  return (
    <details
      className="space-y-2 rounded border p-2 text-sm"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-medium">
        共通レイアウト{layouts.length > 0 && `　${layouts.length}件`}
      </summary>
      {layouts.length > 0 && (
        <ul className="space-y-2">
          {layouts.map((layout, index) => (
            <li key={layout.id} className="space-y-2 rounded border p-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link
                  className="text-primary underline"
                  href={`${specificationHref(projectId, layout.target_id)}?tab=history&version=${layout.version}`}
                >
                  {layout.name || `SCR-${layout.target_id}`}　版{" "}
                  {layout.version}
                </Link>
                {!readOnly && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (window.confirm("この画面への適用を解除しますか？"))
                        onChange(
                          layouts.filter((item) => item.id !== layout.id),
                        );
                    }}
                  >
                    適用を解除
                  </Button>
                )}
              </div>
              <label className="grid gap-1 text-xs">
                この画面での例外
                <Textarea
                  value={layout.description ?? ""}
                  readOnly={readOnly}
                  maxLength={5000}
                  onChange={(event) =>
                    onChange(
                      layouts.map((item) =>
                        item.id === layout.id
                          ? { ...item, description: event.target.value }
                          : item,
                      ),
                    )
                  }
                />
              </label>
              {pinned[index]?.isError && (
                <p role="alert" className="text-xs text-destructive">
                  適用した版の部品を読み込めません。
                </p>
              )}
              <details className="rounded border px-2 py-1">
                <summary className="cursor-pointer text-xs font-medium">
                  この画面で非表示にする部品
                  {!!layout.hidden_component_ids?.length &&
                    ` · ${layout.hidden_component_ids.length}件`}
                </summary>
                <div className="max-h-56 overflow-auto">
                  {pinned[index]?.data?.map((board) => (
                    <fieldset key={board.id} className="mt-2 border-t pt-1">
                      <legend className="pr-2 text-xs text-muted-foreground">
                        {board.name}
                      </legend>
                      {board.components
                        ?.filter((layer) => !layer.hidden)
                        .map((layer) => {
                          if (!layer.id) return null;
                          const hidden = layout.hidden_component_ids ?? [];
                          const checked = hidden.includes(layer.id);
                          return (
                            <label
                              key={layer.id}
                              className="flex min-h-11 items-center gap-2 text-xs"
                            >
                              <input
                                type="checkbox"
                                className="size-4 accent-primary"
                                checked={checked}
                                disabled={
                                  readOnly || (!checked && hidden.length >= 200)
                                }
                                onChange={(event) => {
                                  const id = layer.id!;
                                  const hidden_component_ids = event.target
                                    .checked
                                    ? [...hidden, id]
                                    : hidden.filter((item) => item !== id);
                                  onChange(
                                    layouts.map((item) =>
                                      item.id === layout.id
                                        ? { ...item, hidden_component_ids }
                                        : item,
                                    ),
                                  );
                                }}
                              />
                              {layer.name || layer.kind}
                            </label>
                          );
                        })}
                    </fieldset>
                  ))}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-xs">
            適用するレイアウト
            <select
              className="h-8 max-w-full rounded border bg-background"
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
            >
              <option value="">選択してください</option>
              {candidates.data?.nodes
                .filter((node) =>
                  layouts.every((item) => item.target_id !== node.id),
                )
                .map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.title}（版 {node.version}）
                  </option>
                ))}
            </select>
          </label>
          <Button
            variant="outline"
            size="sm"
            disabled={!candidate || layouts.length >= 15}
            onClick={() => {
              if (!candidate) return;
              onChange([
                ...layouts,
                {
                  id: crypto.randomUUID(),
                  target_id: candidate.id,
                  version: candidate.version,
                  name: candidate.title,
                },
              ]);
              setSelected("");
            }}
          >
            この版を適用
          </Button>
        </div>
      )}
      {candidates.isError && (
        <p role="alert" className="text-xs text-destructive">
          共通レイアウトを読み込めません。
        </p>
      )}
    </details>
  );
}

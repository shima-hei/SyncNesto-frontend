"use client";

import { useState } from "react";
import { StatusBadge } from "@/components/shared/display/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function DesignDetailOutline({
  kind,
  sections,
  active,
  changed,
  onSelect,
}: {
  kind: "API" | "DB";
  sections: readonly (readonly [string, string])[];
  active: string;
  /** 編集中に内容を変えた区分。 */
  changed?: ReadonlySet<string>;
  onSelect: (section: string) => void;
}) {
  const [search, setSearch] = useState("");
  const matching = sections.filter(([, label]) =>
    label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );
  return (
    <nav
      aria-label={`${kind}設計アウトライン`}
      className="min-w-0 space-y-2 rounded-md border bg-muted/20 p-2 text-xs"
    >
      <h2 className="px-1 font-semibold">設計アウトライン</h2>
      <Input
        aria-label={`${kind}の設計項目を検索`}
        placeholder="項目を探す"
        value={search}
        className="h-7 text-xs"
        onChange={(event) => setSearch(event.target.value)}
      />
      <ul className="flex min-w-0 flex-wrap gap-0.5 @3xl:flex-col">
        {matching.map(([key, label]) => (
          <li key={key}>
            <Button
              size="sm"
              variant={active === key ? "secondary" : "ghost"}
              className="h-7 w-full justify-start px-2 text-xs"
              aria-current={active === key ? "location" : undefined}
              onClick={() => onSelect(key)}
            >
              {label}
              {changed?.has(key) && (
                <StatusBadge tone="changed" className="ml-auto">
                  変更
                </StatusBadge>
              )}
            </Button>
          </li>
        ))}
      </ul>
      {!matching.length && (
        <p className="px-1 text-muted-foreground">該当する項目はありません</p>
      )}
    </nav>
  );
}

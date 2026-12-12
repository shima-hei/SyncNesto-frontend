"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Values } from "../../lib/specification";

const FixedDetails = dynamic(() =>
  import("./design-details").then((module) => module.DesignDetails),
);

const detailTabs = {
  api: [
    ["request", "リクエスト"],
    ["responses", "レスポンス"],
    ["processing", "処理仕様"],
    ["security", "認証・認可"],
  ],
  database: [
    ["columns", "カラム"],
    ["constraints", "制約"],
    ["indexes", "インデックス"],
    ["relationships", "リレーション"],
  ],
} as const;

// Read only the saved node. A live project or document ID must not reach the detail queries.
export function FixedDesignDetails({
  values,
  version,
}: {
  values: Values;
  version: number;
}) {
  const [open, setOpen] = useState(false);
  const { content } = values;
  if (content.type === "screen" || !(version > 0)) return null;
  const tabs = detailTabs[content.type];
  return (
    <details
      className="min-w-0 rounded-md border p-3"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer text-sm font-medium">
        {content.type === "api" ? "固定版のAPI定義" : "固定版のテーブル定義"}
      </summary>
      {open && (
        <Tabs defaultValue={tabs[0][0]} className="mt-3 min-w-0">
          <TabsList className="h-auto w-fit max-w-full flex-wrap justify-start">
            {tabs.map(([value, label]) => (
              <TabsTrigger key={value} value={value}>
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.map(([value]) => (
            <TabsContent key={value} className="min-w-0" value={value}>
              <FixedDetails
                values={values}
                revision={version}
                tab={value}
                readOnly
                onChange={() => undefined}
              />
            </TabsContent>
          ))}
        </Tabs>
      )}
    </details>
  );
}

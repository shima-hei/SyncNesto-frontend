import type { ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function ActivityPanel({
  value,
  onValueChange,
  comments,
  history,
  combined,
  historyLabel = "変更履歴",
  activationMode = "automatic",
  supportsCombined = false,
  id,
}: {
  value: string;
  onValueChange: (value: string) => void;
  comments: ReactNode;
  history: ReactNode;
  combined?: ReactNode;
  historyLabel?: string;
  activationMode?: "automatic" | "manual";
  supportsCombined?: boolean;
  id?: string;
}) {
  const hasCombined = supportsCombined || combined !== undefined;
  const reuseComments = supportsCombined && combined === undefined;
  return (
    <section
      id={id}
      tabIndex={id ? -1 : undefined}
      aria-label="アクティビティ"
      className="min-w-0 scroll-mt-4 space-y-2 border-t pt-4"
    >
      <h2 className="text-sm font-semibold">アクティビティ</h2>
      <Tabs
        value={value}
        onValueChange={onValueChange}
        activationMode={activationMode}
      >
        <TabsList
          aria-label="アクティビティの種類"
          variant="line"
          wrap
          className="justify-start border-b [&>[role=tab]]:flex-auto"
        >
          {hasCombined && <TabsTrigger value="all">すべて</TabsTrigger>}
          <TabsTrigger value="comments">コメント</TabsTrigger>
          <TabsTrigger value="history">{historyLabel}</TabsTrigger>
        </TabsList>
        <TabsContent
          value={reuseComments && value === "all" ? "all" : "comments"}
          forceMount
          hidden={value !== "comments" && !(reuseComments && value === "all")}
          className="pt-2"
        >
          {comments}
        </TabsContent>
        {combined !== undefined && (
          <TabsContent value="all" className="pt-2">
            {combined}
          </TabsContent>
        )}
        <TabsContent value="history" className="pt-2">
          {history}
        </TabsContent>
      </Tabs>
    </section>
  );
}

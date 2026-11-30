"use client";

import { useState, type ReactNode } from "react";
import { ListTreeIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type {
  RepresentativePreview,
  ScreenSpecification,
} from "@/lib/api/generated/model";
import { ScreenRepresentativePreview } from "./screen-representative-preview";

export type ScreenSelection =
  | { type: "basic" | "layout" | "states" }
  | { type: "field" | "event"; id: string };
export type LayoutKind = "wireframe" | "html" | "image";

export function ScreenDesignWorkspace({
  projectId,
  content,
  readOnly,
  onChange,
  onEditLayout,
  onOpenSpec,
  renderInspector,
  switchScreen,
}: {
  projectId: number;
  content: ScreenSpecification;
  readOnly: boolean;
  onChange: (next: ScreenSpecification) => void;
  onEditLayout: (kind: LayoutKind, targetId?: string) => void;
  onOpenSpec: () => void;
  renderInspector: (selection: ScreenSelection) => ReactNode;
  switchScreen: ReactNode;
}) {
  const fields = content.fields ?? [];
  const events = content.actions ?? [];
  const [selection, setSelection] = useState<ScreenSelection>({
    type: "basic",
  });
  const [search, setSearch] = useState("");
  const [screenTree, setScreenTree] = useState(false);
  const [outline, setOutline] = useState(false);
  const [numbers, setNumbers] = useState(true);
  const [fitRequest, setFitRequest] = useState(0);
  const [chosenLayout, setChosenLayout] = useState<RepresentativePreview>();
  const layouts: { preview: RepresentativePreview; name: string }[] = [
    ...(content.artboards ?? []).flatMap((item) =>
      item.id
        ? [
            {
              preview: { kind: "wireframe" as const, target_id: item.id },
              name: item.name || "ワイヤーフレーム",
            },
          ]
        : [],
    ),
    ...(content.mockups ?? []).flatMap((item) =>
      item.id
        ? [
            {
              preview: { kind: "html" as const, target_id: item.id },
              name: item.name || "HTML",
            },
          ]
        : [],
    ),
    ...(content.layout_images ?? []).map((item) => ({
      preview: { kind: "image" as const, target_id: item.image_id },
      name: item.name || "画像",
    })),
  ];
  if (
    content.representative_preview &&
    !layouts.some(
      ({ preview }) =>
        preview.target_id === content.representative_preview?.target_id,
    )
  ) {
    layouts.unshift({
      preview: content.representative_preview,
      name: "代表レイアウト",
    });
  }
  const selected =
    layouts.find(
      ({ preview }) => preview.target_id === chosenLayout?.target_id,
    ) ??
    layouts.find(
      ({ preview }) =>
        preview.target_id === content.representative_preview?.target_id,
    ) ??
    layouts[0];
  const visible = (label: string) =>
    label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  function choose(next: ScreenSelection) {
    setSelection(next);
    setOutline(false);
  }
  const pick = (type: "field" | "event", id: string) => choose({ type, id });
  const row = (name: string, next: ScreenSelection, depth = 0) => (
    <button
      type="button"
      aria-pressed={
        selection.type === next.type &&
        (!("id" in next) || ("id" in selection && selection.id === next.id))
      }
      onClick={() => choose(next)}
      style={{ paddingInlineStart: 8 + depth * 10 }}
      className="block w-full rounded px-2 py-1.5 text-left text-xs break-words hover:bg-accent focus-visible:outline-ring aria-pressed:bg-accent aria-pressed:font-semibold"
    >
      {name}
    </button>
  );
  const fieldRows = (parent: string | null, ancestry: Set<string>): ReactNode =>
    fields.map((field, index) => {
      if (
        !field.id ||
        (field.parent_id ?? null) !== parent ||
        ancestry.has(field.id)
      )
        return null;
      const label = `${String(index + 1).padStart(2, "0")} ${field.name}`;
      return (
        <li key={field.id}>
          {visible(label) &&
            row(
              label,
              { type: "field", id: field.id },
              Math.min(ancestry.size, 4),
            )}
          <ul>{fieldRows(field.id, new Set([...ancestry, field.id]))}</ul>
        </li>
      );
    });
  const currentField = selection.type === "field" ? selection.id : undefined;
  const eventId = selection.type === "event" ? selection.id : undefined;

  return (
    <div className="@container min-w-0">
      <div className="mb-2 flex items-center gap-2 @4xl:hidden">
        <Button
          variant="outline"
          size="sm"
          aria-expanded={outline}
          onClick={() => setOutline(!outline)}
        >
          <ListTreeIcon /> 設計アウトライン
        </Button>
      </div>
      <div className="grid min-w-0 items-start gap-3 @4xl:grid-cols-[minmax(9rem,0.7fr)_minmax(0,2.35fr)_minmax(14rem,1fr)]">
        <aside
          className={cn(
            "min-w-0 space-y-2 rounded-md border p-2 @4xl:block",
            !outline && "hidden",
          )}
          aria-label="画面設計アウトライン"
        >
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h2 className="text-sm font-semibold">設計アウトライン</h2>
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={screenTree}
              onClick={() => setScreenTree(!screenTree)}
            >
              {screenTree ? "仕様に戻る" : "画面切替"}
            </Button>
          </div>
          {screenTree ? (
            switchScreen
          ) : (
            <div className="max-h-[64dvh] space-y-2 overflow-auto">
              <Input
                value={search}
                aria-label="項目・イベントを検索"
                placeholder="項目・イベントを検索"
                onChange={(event) => setSearch(event.target.value)}
              />
              {row("基本情報", { type: "basic" })}
              {row("レイアウト", { type: "layout" })}
              <details open>
                <summary className="cursor-pointer px-2 py-1 text-xs font-medium">
                  項目 {fields.length}件
                </summary>
                <ul>{fieldRows(null, new Set())}</ul>
                {!readOnly && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const id = crypto.randomUUID();
                      onChange({
                        ...content,
                        fields: [...fields, { id, name: "新しい項目" }],
                      });
                      pick("field", id);
                    }}
                  >
                    <PlusIcon /> 項目を追加
                  </Button>
                )}
              </details>
              <details open>
                <summary className="cursor-pointer px-2 py-1 text-xs font-medium">
                  操作・イベント {events.length}件
                </summary>
                <ul>
                  {events.map((event) =>
                    event.id && visible(event.name ?? "名称未定のイベント") ? (
                      <li key={event.id}>
                        {row(
                          `${event.name || "名称未定のイベント"}${event.steps?.length ? "" : " · 処理未定義"}`,
                          { type: "event", id: event.id },
                        )}
                      </li>
                    ) : null,
                  )}
                </ul>
                {!readOnly && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const id = crypto.randomUUID();
                      onChange({
                        ...content,
                        actions: [...events, { id, name: "新しいイベント" }],
                      });
                      pick("event", id);
                    }}
                  >
                    <PlusIcon /> イベントを追加
                  </Button>
                )}
              </details>
              {row("状態・権限", { type: "states" })}
            </div>
          )}
        </aside>
        <div className="min-w-0 space-y-3" aria-label="代表レイアウト">
          <header className="flex flex-wrap items-center gap-2 border-b pb-2">
            <h2 className="mr-auto text-sm font-semibold">代表レイアウト</h2>
            {selected && (
              <>
                <select
                  className="h-8 min-w-0 max-w-44 rounded border bg-background px-2 text-xs"
                  aria-label="表示するレイアウト"
                  value={selected.preview.target_id}
                  onChange={(event) =>
                    setChosenLayout(
                      layouts.find(
                        ({ preview }) =>
                          preview.target_id === event.target.value,
                      )?.preview,
                    )
                  }
                >
                  {layouts.map(({ preview, name }) => (
                    <option key={preview.target_id} value={preview.target_id}>
                      {name}
                    </option>
                  ))}
                </select>
                {selected.preview.kind === "wireframe" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setFitRequest((value) => value + 1)}
                  >
                    フィット
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  aria-pressed={numbers}
                  onClick={() => setNumbers(!numbers)}
                >
                  項目番号
                </Button>
                {!readOnly && (
                  <Button
                    size="sm"
                    onClick={() =>
                      onEditLayout(
                        selected.preview.kind,
                        selected.preview.target_id,
                      )
                    }
                  >
                    レイアウトを編集
                  </Button>
                )}
              </>
            )}
          </header>
          {selected ? (
            <ScreenRepresentativePreview
              projectId={projectId}
              content={content}
              readOnly
              initialOpen
              embedded
              shownLayout={selected.preview}
              showNumbers={numbers}
              fitRequest={fitRequest}
              selectedField={currentField}
              selectedEvent={eventId}
              onChange={() => undefined}
              onField={(id) => pick("field", id)}
              onEvent={(id) => pick("event", id)}
            />
          ) : (
            <div className="grid min-h-56 place-content-center gap-3 rounded-md border bg-muted/25 p-4 text-center">
              <h3 className="font-medium">画面レイアウトを作成</h3>
              <p className="text-sm text-muted-foreground">
                {fields.length
                  ? "既存の項目を選んで設計を続けたり、作図して配置したりできます。"
                  : "レイアウトは後から追加できます。"}
              </p>
              {!readOnly && (
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onEditLayout("wireframe")}
                  >
                    白紙・テンプレート
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onEditLayout("image")}
                  >
                    画像を使用
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onEditLayout("html")}
                  >
                    HTML・CSSを使用
                  </Button>
                </div>
              )}
              <Button variant="ghost" size="sm" onClick={onOpenSpec}>
                画面仕様書を開く
              </Button>
            </div>
          )}
        </div>
        <aside
          className="min-w-0 space-y-2 rounded-md border p-3 [overflow-wrap:anywhere] @4xl:max-h-[69dvh] @4xl:overflow-auto"
          aria-label="選択した画面仕様"
        >
          {renderInspector(selection)}
        </aside>
      </div>
    </div>
  );
}

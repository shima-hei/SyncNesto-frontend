"use client";

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ListTreeIcon, PlusIcon } from "lucide-react";
import { StatusBadge } from "@/components/shared/display/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type {
  RepresentativePreview,
  ScreenSpecification,
} from "@/lib/api/generated/model";
import {
  layoutKindLabels,
  ScreenRepresentativePreview,
} from "./screen-representative-preview";

export type ScreenSelection =
  | { type: "basic" | "layout" | "states" }
  | { type: "field" | "event"; id: string };
export type LayoutKind = "wireframe" | "html" | "image";

export function ScreenDesignWorkspace({
  projectId,
  content,
  marks,
  readOnly,
  onChange,
  onEditLayout,
  onOpenSpec,
  renderEditor,
  switchScreen,
}: {
  projectId: number;
  content: ScreenSpecification;
  /** 編集中に追加・変更した項目のIDと、基本情報などの区分。 */
  marks?: ReadonlyMap<string, "added" | "changed">;
  readOnly: boolean;
  onChange: (next: ScreenSpecification) => void;
  onEditLayout: (kind: LayoutKind, targetId?: string) => void;
  onOpenSpec: () => void;
  renderEditor: (selection: ScreenSelection) => ReactNode;
  switchScreen: ReactNode;
}) {
  const fields = content.fields ?? [];
  const events = content.actions ?? [];
  const [selection, setSelection] = useState<ScreenSelection>({
    type: "basic",
  });
  const [search, setSearch] = useState("");
  const [onlyUndefined, setOnlyUndefined] = useState(false);
  const [eventTarget, setEventTarget] = useState("");
  const [previewFirst, setPreviewFirst] = useState(false);

  const [screenTree, setScreenTree] = useState(false);
  const [outline, setOutline] = useState(false);
  const outlineId = useId();
  const outlineToggle = useRef<HTMLButtonElement>(null);
  const editorRegion = useRef<HTMLElement>(null);
  const focusEditor = useRef(false);
  useLayoutEffect(() => {
    if (!focusEditor.current) return;
    focusEditor.current = false;
    editorRegion.current?.focus();
  }, [outline]);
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
    focusEditor.current = Boolean(
      outline && outlineToggle.current?.getClientRects().length,
    );
    setSelection(next);
    if (next.type === "layout" && selected) setPreviewFirst(true);
    setOutline(false);
  }
  const pick = (type: "field" | "event", id: string) => choose({ type, id });
  const row = (
    name: string,
    next: ScreenSelection,
    depth = 0,
    incomplete = false,
    mark = marks?.get("id" in next ? next.id : next.type),
  ) => (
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
      {name} {incomplete && <Badge variant="outline">処理未定義</Badge>}
      {mark && (
        <StatusBadge tone="changed">
          {mark === "added" ? "追加" : "変更"}
        </StatusBadge>
      )}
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
  const eventGroups = Map.groupBy(
    events.filter(
      (event) =>
        event.id &&
        visible(event.name || "名称未定のイベント") &&
        (!onlyUndefined || !event.steps?.length) &&
        (!eventTarget || (event.field_id ?? "screen") === eventTarget),
    ),
    (event) => {
      const trigger = event.trigger?.trim().toLowerCase() ?? "";
      if (["load", "onload", "initial", "初期表示"].includes(trigger))
        return "初期表示";
      if (
        ["click", "submit", "change", "input", "ユーザー操作"].includes(trigger)
      )
        return "ユーザー操作";
      if (["internal", "timer", "内部処理"].includes(trigger))
        return "内部処理";
      return "未分類";
    },
  );
  const currentField = selection.type === "field" ? selection.id : undefined;
  const eventId = selection.type === "event" ? selection.id : undefined;

  return (
    <div className="@container min-w-0">
      <div className="mb-2 flex items-center gap-2 @2xl:hidden">
        <Button
          ref={outlineToggle}
          variant="outline"
          size="sm"
          aria-controls={outlineId}
          aria-expanded={outline}
          onClick={() => setOutline(!outline)}
        >
          <ListTreeIcon /> 設計アウトライン
        </Button>
      </div>
      <div className="grid min-w-0 items-start gap-3 @2xl:grid-cols-[13rem_minmax(0,1fr)]">
        <aside
          id={outlineId}
          className={cn(
            "min-w-0 space-y-2 rounded-md border p-2 @2xl:block",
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
                <label className="flex items-center gap-1 px-2 text-xs">
                  <input
                    type="checkbox"
                    checked={onlyUndefined}
                    onChange={(event) => setOnlyUndefined(event.target.checked)}
                  />
                  処理未定義のみ
                </label>
                <select
                  className="my-1 h-7 w-full rounded border bg-background text-xs"
                  aria-label="イベントの対象項目"
                  value={eventTarget}
                  onChange={(event) => setEventTarget(event.target.value)}
                >
                  <option value="">すべての対象</option>
                  <option value="screen">画面全体</option>
                  {fields.flatMap((field) =>
                    field.id
                      ? [
                          <option key={field.id} value={field.id}>
                            {field.name}
                          </option>,
                        ]
                      : [],
                  )}
                </select>
                {[...eventGroups].map(([name, items]) => (
                  <details key={name} open>
                    <summary className="cursor-pointer px-2 text-xs text-muted-foreground">
                      {name} {items.length}件
                    </summary>
                    <ul>
                      {items.map((event) => (
                        <li key={event.id}>
                          {row(
                            event.name || "名称未定のイベント",
                            { type: "event", id: event.id! },
                            1,
                            !event.steps?.length,
                          )}
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
                {!eventGroups.size && (
                  <p className="px-2 text-xs text-muted-foreground">
                    該当するイベントはありません。
                  </p>
                )}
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
        <div className="min-w-0 space-y-3" aria-label="中央の画面仕様">
          <header className="flex flex-wrap items-center gap-2 border-b pb-2">
            <h2 className="mr-auto text-sm font-semibold">
              {selected ? "代表レイアウト" : "レイアウト未登録"}
            </h2>
            {!selected && !readOnly && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onEditLayout("wireframe")}
                >
                  白紙・テンプレート
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onEditLayout("html")}
                >
                  HTML・CSSを使用
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onEditLayout("image")}
                >
                  画像を使用
                </Button>
              </>
            )}
            {!selected && (
              <Button size="sm" variant="ghost" onClick={onOpenSpec}>
                画面仕様書を開く
              </Button>
            )}
            {selected && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setPreviewFirst(!previewFirst)}
              >
                {previewFirst ? "仕様中心にする" : "プレビュー中心にする"}
              </Button>
            )}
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
                  {(["wireframe", "html", "image"] as const).map((kind) => {
                    const items = layouts.filter(
                      ({ preview }) => preview.kind === kind,
                    );
                    return (
                      items.length > 0 && (
                        <optgroup key={kind} label={layoutKindLabels[kind]}>
                          {items.map(({ preview, name }) => (
                            <option
                              key={preview.target_id}
                              value={preview.target_id}
                            >
                              {name}
                            </option>
                          ))}
                        </optgroup>
                      )
                    );
                  })}
                </select>
                {previewFirst && selected.preview.kind === "wireframe" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setFitRequest((value) => value + 1)}
                  >
                    フィット
                  </Button>
                )}
                {previewFirst && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-pressed={numbers}
                    onClick={() => setNumbers(!numbers)}
                  >
                    項目番号
                  </Button>
                )}
                {!readOnly && (
                  <Button
                    size="sm"
                    variant="outline"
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
          {selected && previewFirst && (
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
          )}
          <section
            ref={editorRegion}
            tabIndex={-1}
            className="min-w-0 space-y-2 rounded-md border p-3 wrap-anywhere focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="選択した画面仕様"
          >
            {renderEditor(selection)}
          </section>
        </div>
      </div>
    </div>
  );
}

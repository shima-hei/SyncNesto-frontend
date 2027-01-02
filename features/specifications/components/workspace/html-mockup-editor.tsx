"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { discardBodyImage, uploadBodyImage } from "@/lib/api/body-image-upload";
import { bodyImageId, bodyImagePrefix } from "@/lib/markdown-body-images";
import type { HtmlMockup } from "@/lib/api/generated/model";
import { downloadDesign, previewMockup } from "../../lib/workspace";
import {
  reviewElementId,
  type DesignReviewQuote,
} from "../../lib/specification";
import { MockupPreviewFrame } from "./mockup-preview-frame";
import { LayoutAnnotations, type AnnotationChange } from "./layout-annotations";
import type {
  LayoutAnnotation,
  ScreenEvent,
  ScreenState,
  SpecificationField,
} from "@/lib/api/generated/model";

const maxImageBytes = 65_000;

// Textarea exposes LF line endings. Keep offsets in the saved, unnormalized source.
function sourceIndex(source: string, editorIndex: number) {
  let index = 0;
  for (
    let offset = 0;
    offset < editorIndex && index < source.length;
    offset++
  ) {
    index += source[index] === "\r" && source[index + 1] === "\n" ? 2 : 1;
  }
  return index;
}

const editorLength = (source: string) => source.replace(/\r\n?/g, "\n").length;

export function HtmlMockupEditor({
  projectId,
  items,
  onChange,
  readOnly,
  onReview,
  focusPath,
  focusQuote,
  annotations = [],
  fields = [],
  states = [],
  onAnnotations,
  onField,
  focusAnnotation,
  actions = [],
}: {
  projectId: number;
  items: HtmlMockup[];
  onChange: (items: HtmlMockup[]) => void;
  readOnly: boolean;
  onReview?: (path: string, quote?: DesignReviewQuote) => void;
  focusPath?: string | null;
  focusQuote?: DesignReviewQuote;
  annotations?: LayoutAnnotation[];
  fields?: SpecificationField[];
  states?: ScreenState[];
  onAnnotations?: AnnotationChange;
  onField?: (id: string) => void;
  focusAnnotation?: string;
  /** 見本の番号を、画面設計の表示と同じ操作の番号にそろえるために使う。 */
  actions?: ScreenEvent[];
}) {
  const focused = focusPath?.match(/^content\/mockups\/([^/]+)\/(html|css)$/);
  const annotationTarget = annotations.find(
    (item) => item.id === focusAnnotation,
  )?.target_id;
  const [selected, setSelected] = useState(
    focused?.[1] ?? annotationTarget ?? items[0]?.id,
  );
  const [mode, setMode] = useState<"split" | "code" | "preview">("split");
  const [notice, setNotice] = useState("");
  const [uploading, setUploading] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const uploadActive = useRef(false);
  const current = useRef({ items, onChange, projectId });
  const mounted = useRef(false);
  const htmlCode = useRef<HTMLTextAreaElement>(null);
  const cssCode = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    current.current = { items, onChange, projectId };
  }, [items, onChange, projectId]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const focusedId = focused?.[1];
  const focusedProperty = focused?.[2] as "html" | "css" | undefined;
  useEffect(() => {
    if (!focusedProperty || focusedId !== selected) return;
    const editor = (focusedProperty === "html" ? htmlCode : cssCode).current;
    if (!editor) return;
    editor.scrollIntoView({ block: "center" });
    editor.focus({ preventScroll: true });
    if (focusQuote) {
      const source =
        current.current.items.find((item) => item.id === focusedId)?.[
          focusedProperty
        ] ?? "";
      const characters = Array.from(source);
      const start = characters.slice(0, focusQuote.quote_start).join("").length;
      if (
        source.slice(start, start + focusQuote.quote.length) ===
        focusQuote.quote
      ) {
        const offset = editorLength(source.slice(0, start));
        editor.setSelectionRange(
          offset,
          offset + editorLength(focusQuote.quote),
        );
      }
    }
  }, [focusQuote, focusedId, focusedProperty, selected]);
  const item = items.find((value) => value.id === selected) ?? items[0];
  const preview = useMutation({
    mutationFn: (data: HtmlMockup) => previewMockup(projectId, data),
  });
  const previewedAnnotation = useRef<string | undefined>(undefined);
  const requestPreview = preview.mutate;
  const matchesFocus = items.find((mockup) => mockup.id === annotationTarget);
  useEffect(() => {
    if (
      !focusAnnotation ||
      !matchesFocus ||
      previewedAnnotation.current === focusAnnotation
    )
      return;
    previewedAnnotation.current = focusAnnotation;
    setSelected(matchesFocus.id);
    requestPreview(matchesFocus);
  }, [focusAnnotation, matchesFocus, requestPreview]);
  const activePreview =
    preview.variables?.id === item?.id ? preview.data : undefined;
  const update = (next: HtmlMockup) =>
    onChange(items.map((value) => (value.id === next.id ? next : value)));
  const add = (source?: HtmlMockup) => {
    const next = {
      ...source,
      id: crypto.randomUUID(),
      name: source ? `${source.name}（複製）` : "モックアップ",
      width: source?.width ?? 1024,
      height: source?.height ?? 650,
    };
    onChange([...items, next]);
    setSelected(next.id);
  };
  const fileText = async (file: File, property: "html" | "css") => {
    if (!item) return;
    const max = property === "html" ? 100_000 : 50_000;
    if (file.size > max) {
      setNotice("ファイルサイズが上限を超えています。");
      return;
    }
    try {
      update({ ...item, [property]: await file.text() });
      setNotice("");
    } catch {
      setNotice("ファイルを読み込めませんでした。");
    }
  };
  const imageFile = async (file: File) => {
    const id = item?.id;
    if (!id || uploadActive.current) return;
    if (images.size >= 8) {
      setNotice("モックアップに配置できる画像は8枚までです。");
      return;
    }
    if (
      file.size > maxImageBytes ||
      !["image/png", "image/jpeg", "image/webp"].includes(file.type)
    ) {
      setNotice("65KB以内のPNG・JPEG・WebP画像を選択してください。");
      return;
    }
    const path = `/projects/${projectId}/body-images/specification`;
    uploadActive.current = true;
    setUploading(true);
    setNotice("");
    try {
      const image = await uploadBodyImage(file, path);
      const values = current.current;
      const target = values.items.find((mockup) => mockup.id === id);
      if (!mounted.current || values.projectId !== projectId || !target) {
        discardBodyImage(path, image.id);
        return;
      }
      const html = `${target.html ?? ""}\n<img src="${bodyImagePrefix}${image.id}" alt="">`;
      if (html.length > 100_000) {
        discardBodyImage(path, image.id);
        setNotice("HTMLの上限を超えるため追加できません。");
        return;
      }
      values.onChange(
        values.items.map((mockup) =>
          mockup.id === id ? { ...mockup, html } : mockup,
        ),
      );
      setNotice("");
    } catch {
      if (mounted.current) setNotice("画像をアップロードできませんでした。");
    } finally {
      uploadActive.current = false;
      if (mounted.current) setUploading(false);
    }
  };
  const images = new Set(
    [...(item?.html ?? "").matchAll(/<img\b[^>]*?\ssrc=["']([^"']+)["']/gi)]
      .map((entry) => bodyImageId(entry[1]))
      .filter((id): id is string => Boolean(id)),
  );
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="HTMLモックアップ"
          className="h-8 max-w-56 rounded-md border bg-background px-2 text-sm"
          value={item?.id ?? ""}
          onChange={(event) => setSelected(event.target.value)}
        >
          {!items.length && <option value="">モックアップなし</option>}
          {items.map((value) => (
            <option value={value.id} key={value.id}>
              {value.name}
              {value.state_id
                ? ` · ${states.find((state) => state.id === value.state_id)?.name ?? "状態"}`
                : ""}
            </option>
          ))}
        </select>
        {!readOnly && (
          <Button variant="outline" size="sm" onClick={() => add()}>
            モックアップを追加
          </Button>
        )}
        {!readOnly && item && (
          <Button variant="ghost" size="sm" onClick={() => add(item)}>
            複製
          </Button>
        )}
        {!readOnly && item && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              onChange(items.filter((value) => value.id !== item.id))
            }
          >
            削除
          </Button>
        )}
        {item && onReview && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onReview(`content/mockups/${item.id}/html`)}
          >
            指摘
          </Button>
        )}
      </div>
      {item && (
        <>
          {!readOnly && (
            <div className="flex flex-wrap gap-2">
              <Input
                className="max-w-56"
                aria-label="モックアップ名"
                value={item.name ?? ""}
                onChange={(event) =>
                  update({ ...item, name: event.target.value })
                }
              />
              <select
                className="h-8 max-w-48 rounded-md border bg-background px-2 text-sm"
                aria-label="HTMLを表示する状態"
                value={item.state_id ?? ""}
                onChange={(event) =>
                  update({ ...item, state_id: event.target.value || null })
                }
              >
                <option value="">全状態</option>
                {states
                  .filter(
                    (state) => state.name && !state.field_id && !state.audience,
                  )
                  .map((state) => (
                    <option key={state.id} value={state.id}>
                      {state.name}
                    </option>
                  ))}
              </select>
              <Input
                className="w-24"
                aria-label="プレビューの幅"
                type="number"
                min={240}
                max={3840}
                value={item.width ?? 1024}
                onChange={(event) =>
                  update({ ...item, width: Number(event.target.value) })
                }
              />
              <Input
                className="w-24"
                aria-label="プレビューの高さ"
                type="number"
                min={240}
                max={3840}
                value={item.height ?? 650}
                onChange={(event) =>
                  update({ ...item, height: Number(event.target.value) })
                }
              />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["split", "分割"],
                ["code", "コード"],
                ["preview", "プレビュー"],
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value}
                variant={mode === value ? "secondary" : "ghost"}
                size="sm"
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
              >
                {label}
              </Button>
            ))}
            <Button
              variant="outline"
              size="sm"
              disabled={preview.isPending || uploading}
              onClick={() => preview.mutate(item)}
            >
              プレビューを更新
            </Button>
            <Dialog open={fullscreen} onOpenChange={setFullscreen}>
              <DialogTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={preview.isPending || uploading}
                  onClick={() => preview.mutate(item)}
                >
                  全画面プレビュー
                </Button>
              </DialogTrigger>
              {fullscreen && (
                <DialogContent
                  className="grid h-dvh max-h-none max-w-none grid-rows-[auto_minmax(0,1fr)] rounded-none sm:max-w-none"
                  aria-describedby={undefined}
                >
                  <DialogTitle className="pr-8">
                    {item.name || "HTMLモックアップ"}のプレビュー
                  </DialogTitle>
                  <div className="min-h-0 overflow-auto bg-muted/30 p-3">
                    {preview.isPending ? (
                      <p role="status">プレビューを更新中…</p>
                    ) : activePreview ? (
                      <MockupPreviewFrame
                        document={activePreview.document}
                        width={item.width}
                        height={item.height}
                      />
                    ) : (
                      <FormApiError error={preview.error} />
                    )}
                  </div>
                </DialogContent>
              )}
            </Dialog>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => downloadDesign("mockup.html.txt", item.html ?? "")}
            >
              HTML原本
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => downloadDesign("mockup.css.txt", item.css ?? "")}
            >
              CSS原本
            </Button>
            {Array.from(images, (id, index) => (
              <Button key={id} asChild variant="ghost" size="sm">
                <a href={`${bodyImagePrefix}${id}`} download>
                  画像 {index + 1}
                </a>
              </Button>
            ))}
          </div>
          {(uploading || notice || activePreview?.css_blocked) && (
            <p role="status" className="text-sm text-muted-foreground">
              {uploading
                ? "画像をアップロード中…"
                : notice || "外部参照を含むCSSをプレビューから除外しました。"}
            </p>
          )}
          <FormApiError error={preview.error} />
          <div
            className={
              mode === "split" ? "grid min-w-0 gap-3 xl:grid-cols-2" : "min-w-0"
            }
          >
            {mode !== "preview" && (
              <div className="min-w-0 space-y-2">
                {(["html", "css"] as const).map((property) => {
                  const editor = property === "html" ? htmlCode : cssCode;
                  const path = `content/mockups/${item.id}/${property}`;
                  return (
                    <div className="space-y-1" key={property}>
                      <label
                        htmlFor={reviewElementId(path)}
                        className="text-sm font-medium"
                      >
                        {property.toUpperCase()}
                      </label>
                      <Textarea
                        ref={editor}
                        id={reviewElementId(path)}
                        aria-label={property.toUpperCase()}
                        rows={9}
                        readOnly={readOnly}
                        className="font-mono text-xs"
                        maxLength={property === "html" ? 100_000 : 50_000}
                        value={item[property] ?? ""}
                        onChange={(event) =>
                          update({ ...item, [property]: event.target.value })
                        }
                        onPaste={(event) => {
                          const file = event.clipboardData.files[0];
                          if (!readOnly && property === "html" && file) {
                            event.preventDefault();
                            void imageFile(file);
                          }
                        }}
                      />
                      {onReview && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            const textarea = editor.current;
                            if (!textarea) return;
                            const source = item[property] ?? "";
                            const start = sourceIndex(
                              source,
                              textarea.selectionStart,
                            );
                            const quote = source.slice(
                              start,
                              sourceIndex(source, textarea.selectionEnd),
                            );
                            if (
                              !quote.trim() ||
                              Array.from(quote).length > 800
                            ) {
                              setNotice(
                                "指摘するコードを800文字以内で選択してください。",
                              );
                              textarea.focus();
                              return;
                            }
                            onReview(path, {
                              quote,
                              quote_start: Array.from(source.slice(0, start))
                                .length,
                            });
                          }}
                        >
                          {property.toUpperCase()}の選択範囲を指摘
                        </Button>
                      )}
                      {!readOnly && (
                        <input
                          aria-label={`${property.toUpperCase()}ファイル`}
                          type="file"
                          className="max-w-full text-xs"
                          accept={`.${property}`}
                          onChange={(event) => {
                            const file = event.currentTarget.files?.[0];
                            if (file) void fileText(file, property);
                          }}
                        />
                      )}
                    </div>
                  );
                })}
                {!readOnly && (
                  <input
                    type="file"
                    aria-label="モックアップ画像"
                    accept="image/png,image/jpeg,image/webp"
                    className="max-w-full text-xs"
                    disabled={uploading}
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (file) void imageFile(file);
                    }}
                  />
                )}
              </div>
            )}
            {mode !== "code" && (
              <div className="min-w-0 overflow-auto rounded-md border bg-muted/30 p-2">
                {activePreview && item.id ? (
                  <LayoutAnnotations
                    key={item.id}
                    targetId={item.id}
                    targetKind="html"
                    width={preview.variables?.width ?? 1024}
                    height={preview.variables?.height ?? 650}
                    source={`${preview.variables?.html ?? ""}\u0000${preview.variables?.css ?? ""}`}
                    values={annotations}
                    fields={fields}
                    onField={onField}
                    focusId={focusAnnotation}
                    numberOf={(fieldId) =>
                      actions
                        .flatMap(({ field_id }, index) =>
                          field_id === fieldId ? [index + 1] : [],
                        )
                        .join("・")
                    }
                    onReview={onReview}
                    onChange={
                      !readOnly &&
                      preview.variables?.html === item.html &&
                      preview.variables?.css === item.css &&
                      preview.variables?.width === item.width &&
                      preview.variables?.height === item.height
                        ? onAnnotations
                        : undefined
                    }
                    renderHtml={(annotationOffset) => (
                      <MockupPreviewFrame
                        document={activePreview.document}
                        width={preview.variables?.width}
                        height={preview.variables?.height}
                        annotationOffset={annotationOffset}
                      />
                    )}
                  />
                ) : (
                  <p className="p-4 text-sm text-muted-foreground">
                    「プレビューを更新」で表示
                  </p>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

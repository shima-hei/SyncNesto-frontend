"use client";

import dynamic from "next/dynamic";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { layoutsForState } from "@/features/specifications/lib/screen-layouts";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { MarkdownImage } from "@/components/shared/forms/markdown-image";
import { discardBodyImage, uploadBodyImage } from "@/lib/api/body-image-upload";
import type {
  RepresentativePreview,
  ScreenLayoutImage,
  ScreenSpecification,
} from "@/lib/api/generated/model";
import { bodyImagePrefix } from "@/lib/markdown-body-images";
import { previewMockup } from "../../lib/workspace";
import { MockupPreviewFrame } from "./mockup-preview-frame";
import { LayoutAnnotations, type AnnotationChange } from "./layout-annotations";

export const layoutKindLabels = {
  html: "HTML",
  wireframe: "ワイヤーフレーム",
  image: "画像",
} satisfies Record<RepresentativePreview["kind"], string>;

const WireframePreview = dynamic(() =>
  import("./wireframe-editor").then((module) => module.WireframeEditor),
);

export function ScreenRepresentativePreview({
  projectId,
  content,
  readOnly,
  onChange,
  onAnnotations,
  onField,
  focusAnnotation,
  onReview,
  initialOpen = false,
  embedded = false,
  shownLayout,
  showNumbers = true,
  selectedField,
  selectedEvent,
  onEvent,
  fitRequest,
}: {
  projectId: number;
  content: ScreenSpecification;
  readOnly: boolean;
  onChange: (
    value: RepresentativePreview | null,
    images?: ScreenLayoutImage[],
  ) => void;
  onAnnotations?: AnnotationChange;
  onField?: (id: string) => void;
  focusAnnotation?: string;
  onReview?: (path: string) => void;
  initialOpen?: boolean;
  embedded?: boolean;
  shownLayout?: RepresentativePreview;
  showNumbers?: boolean;
  selectedField?: string;
  selectedEvent?: string;
  onEvent?: (id: string) => void;
  fitRequest?: number;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [stateId, setStateId] = useState("");
  const [layoutKind, setLayoutKind] = useState<RepresentativePreview["kind"]>();
  const id = useId();
  const latest = useRef({ onChange, projectId, content });
  const mounted = useRef(false);
  useLayoutEffect(() => {
    latest.current = { onChange, projectId, content };
  }, [onChange, projectId, content]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const endpoint = `/projects/${projectId}/body-images/specification`;
      const image = await uploadBodyImage(file, endpoint);
      if (!mounted.current || latest.current.projectId !== projectId) {
        discardBodyImage(endpoint, image.id);
        return;
      }
      const layouts = latest.current.content.layout_images ?? [];
      if (layouts.length >= 15) {
        discardBodyImage(endpoint, image.id);
        throw new Error("参考画像は15枚まで登録できます。");
      }
      setStateId("");
      setLayoutKind(undefined);
      latest.current.onChange({ kind: "image", target_id: image.id }, [
        ...layouts,
        {
          id: crypto.randomUUID(),
          image_id: image.id,
          name: file.name.slice(0, 200),
        },
      ]);
    },
  });
  const preview = useMutation({
    mutationFn: (id: string) => {
      const mockup = (content.mockups ?? []).find((item) => item.id === id);
      if (!mockup) throw new Error("モックアップが見つかりません。");
      return previewMockup(projectId, mockup);
    },
  });
  const images = content.layout_images ?? [];
  const representative = content.representative_preview;
  const states = (content.states ?? []).filter(
    (state) =>
      state.id &&
      state.name &&
      !state.field_id &&
      !state.event_id &&
      !state.audience,
  );
  // 画面設計タブでは、状態を選ぶまで上部の選択欄が種類を決める。
  const layouts = embedded && !stateId ? [] : layoutsForState(content, stateId);
  const stateLayouts = stateId ? layouts : [];
  const focusImage = content.annotations?.find(
    (item) => item.id === focusAnnotation && item.target_kind === "image",
  );
  const choice =
    layouts.find((layout) => layout.kind === layoutKind) ??
    stateLayouts.find(
      (layout) => layout.kind === (shownLayout ?? representative)?.kind,
    ) ??
    stateLayouts[0] ??
    (focusImage &&
      ({ kind: "image", target_id: focusImage.target_id } as const)) ??
    shownLayout ??
    representative;
  const activeImage =
    choice?.kind === "image"
      ? images.find((image) => image.image_id === choice.target_id)
      : undefined;
  const board =
    choice?.kind === "wireframe"
      ? content.artboards?.find((item) => item.id === choice.target_id)
      : undefined;
  const mockup =
    choice?.kind === "html"
      ? content.mockups?.find((item) => item.id === choice.target_id)
      : undefined;
  const mockupId = mockup?.id;
  const requestPreview = preview.mutate;
  useEffect(() => {
    if (embedded && mockupId) requestPreview(mockupId);
  }, [embedded, mockupId, requestPreview]);
  const activeAnnotation =
    focusAnnotation ??
    (selectedField
      ? content.annotations?.find(
          (item) =>
            item.field_id === selectedField &&
            item.target_id === choice?.target_id,
        )?.id
      : undefined);
  if (readOnly && !choice) return null;
  return (
    <details
      className={embedded ? "min-w-0" : "min-w-0 rounded-md border px-3 py-2"}
      open={embedded || open}
      onToggle={(event) => {
        if (!embedded) setOpen(event.currentTarget.open);
      }}
    >
      <summary hidden={embedded} className="cursor-pointer text-sm font-medium">
        {stateId ? "状態別のプレビュー" : "代表プレビュー"}
        {choice
          ? ` · ${board?.name ?? mockup?.name ?? (activeImage?.name || "参考画像")}`
          : ""}
      </summary>
      {(embedded || open) && (
        <div
          className={embedded ? "min-w-0 space-y-2" : "mt-3 min-w-0 space-y-3"}
        >
          {!readOnly && (
            <div className="flex flex-wrap items-end gap-3">
              <label htmlFor={id} className="grid gap-1 text-xs">
                代表にするレイアウト
                <select
                  id={id}
                  value={
                    representative
                      ? `${representative.kind}:${representative.target_id}`
                      : ""
                  }
                  disabled={upload.isPending}
                  className="h-8 max-w-full rounded-md border bg-background px-2 text-sm"
                  onChange={(event) => {
                    const value = event.target.value;
                    const board = content.artboards?.find(
                      (item) => `wireframe:${item.id}` === value,
                    );
                    const html = content.mockups?.find(
                      (item) => `html:${item.id}` === value,
                    );
                    const image = images.find(
                      (item) => `image:${item.image_id}` === value,
                    );
                    setStateId("");
                    setLayoutKind(undefined);
                    preview.reset();
                    if (board?.id)
                      onChange({ kind: "wireframe", target_id: board.id });
                    else if (html?.id)
                      onChange({ kind: "html", target_id: html.id });
                    else if (image)
                      onChange({ kind: "image", target_id: image.image_id });
                    else if (!value) onChange(null);
                  }}
                >
                  <option value="">設定なし</option>
                  <optgroup label="ワイヤーフレーム">
                    {content.artboards?.map(
                      (item) =>
                        item.id && (
                          <option value={`wireframe:${item.id}`} key={item.id}>
                            {item.name}
                          </option>
                        ),
                    )}
                  </optgroup>
                  <optgroup label="HTMLモックアップ">
                    {content.mockups?.map(
                      (item) =>
                        item.id && (
                          <option value={`html:${item.id}`} key={item.id}>
                            {item.name}
                          </option>
                        ),
                    )}
                  </optgroup>
                  {representative?.kind === "image" &&
                    !images.some(
                      (image) => image.image_id === representative.target_id,
                    ) && (
                      <option value={`image:${representative.target_id}`}>
                        参考画像
                      </option>
                    )}
                  {images.map((image) => (
                    <option key={image.id} value={`image:${image.image_id}`}>
                      {image.name || "参考画像"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid min-w-0 gap-1 text-xs">
                参考画像をアップロード
                <Input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="h-8 max-w-64"
                  disabled={upload.isPending || images.length >= 15}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) upload.mutate(file);
                    event.target.value = "";
                  }}
                />
              </label>
              <div className="grid gap-1 text-xs">
                <label htmlFor={`${id}-paste`}>
                  クリップボードから画像を追加
                </label>
                <Input
                  id={`${id}-paste`}
                  aria-label="参考画像を貼り付け"
                  placeholder="この欄で貼り付け"
                  className="h-8 max-w-48"
                  disabled={upload.isPending || images.length >= 15}
                  value=""
                  onChange={() => {}}
                  onPaste={(event) => {
                    event.preventDefault();
                    const image = Array.from(event.clipboardData.files).find(
                      (file) =>
                        ["image/png", "image/jpeg", "image/webp"].includes(
                          file.type,
                        ),
                    );
                    if (image) upload.mutate(image);
                  }}
                />
              </div>
              {upload.isPending && (
                <p role="status" className="text-sm">
                  画像をアップロード中…
                </p>
              )}
            </div>
          )}
          {(!!states.length || layouts.length > 1) && (
            <div className="flex flex-wrap items-end gap-3 text-xs">
              {!!states.length && (
                <label className="grid gap-1">
                  プレビューする状態
                  <select
                    className="h-8 rounded border bg-background px-2"
                    value={stateId}
                    onChange={(event) => setStateId(event.target.value)}
                  >
                    <option value="">代表プレビュー</option>
                    {states.map((state) => (
                      <option key={state.id} value={state.id}>
                        {state.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {layouts.length > 1 && (
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  value={choice?.kind}
                  aria-label="表示するレイアウトの種類"
                  onValueChange={(value) => {
                    if (value)
                      setLayoutKind(value as RepresentativePreview["kind"]);
                  }}
                >
                  {layouts.map(({ kind }) => (
                    <ToggleGroupItem key={kind} value={kind}>
                      {layoutKindLabels[kind]}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              )}
              {!readOnly && activeImage && (
                <label className="grid gap-1">
                  画像を表示する状態
                  <select
                    className="h-8 rounded border bg-background px-2"
                    value={activeImage.state_id ?? ""}
                    onChange={(event) => {
                      const state = event.target.value || null;
                      onChange(
                        representative ?? null,
                        images.map((image) =>
                          image.id === activeImage.id
                            ? { ...image, state_id: state }
                            : image,
                        ),
                      );
                    }}
                  >
                    <option value="">全状態</option>
                    {states.map((state) => (
                      <option key={state.id} value={state.id}>
                        {state.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}
          <FormApiError error={upload.error ?? preview.error} />
          {choice?.kind === "image" && (
            <LayoutAnnotations
              key={choice.target_id}
              targetId={choice.target_id}
              targetKind="image"
              values={showNumbers ? (content.annotations ?? []) : []}
              fields={content.fields ?? []}
              onChange={onAnnotations}
              onField={onField}
              focusId={activeAnnotation}
              onReview={onReview}
              knownImageIds={images.map((item) => item.image_id)}
            >
              <MarkdownImage
                src={`${bodyImagePrefix}${choice.target_id}`}
                alt="代表プレビューの参考画像"
                inert
              />
            </LayoutAnnotations>
          )}
          {board && (
            <WireframePreview
              key={board.id}
              projectId={projectId}
              items={[board]}
              sharedLayouts={content.shared_layouts}
              fields={content.fields ?? []}
              events={content.actions ?? []}
              states={content.states ?? []}
              canRegisterParts={false}
              onChange={() => undefined}
              onCreateReference={() => undefined}
              initialPreview
              designPreview={
                embedded || onField || onEvent
                  ? {
                      showNumbers,
                      selectedField,
                      selectedEvent,
                      onField,
                      onEvent,
                      fitRequest,
                    }
                  : undefined
              }
              readOnly
            />
          )}
          {mockup?.id && (
            <div className="min-w-0 space-y-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={preview.isPending}
                onClick={() => preview.mutate(mockup.id!)}
              >
                HTMLをプレビュー
              </Button>
              {preview.data && preview.variables === mockup.id && (
                <div className="min-w-0 overflow-auto rounded-md border bg-muted/30 p-2">
                  <LayoutAnnotations
                    key={mockup.id}
                    targetId={mockup.id}
                    targetKind="html"
                    width={mockup.width ?? 1024}
                    height={mockup.height ?? 650}
                    source={`${mockup.html ?? ""}\u0000${mockup.css ?? ""}`}
                    values={showNumbers ? (content.annotations ?? []) : []}
                    fields={content.fields ?? []}
                    onField={onField}
                    focusId={activeAnnotation}
                    renderHtml={(annotationOffset) => (
                      <MockupPreviewFrame
                        document={preview.data.document}
                        width={mockup.width}
                        height={mockup.height}
                        annotationOffset={annotationOffset}
                      />
                    )}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </details>
  );
}

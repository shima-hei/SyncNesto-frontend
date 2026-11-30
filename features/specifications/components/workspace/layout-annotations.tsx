"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MockupOffset } from "./mockup-preview-frame";
import { reviewElementId } from "../../lib/specification";
import type {
  LayoutAnnotation,
  SpecificationField,
} from "@/lib/api/generated/model";

type Point = { x: number; y: number };
type Rectangle = Point & { width: number; height: number };
const ignoreStaticFeatureChange = () => () => undefined;
const readScrollSupport = () =>
  CSS.supports("scroll-initial-target", "nearest");

export type AnnotationChange = (
  annotations: LayoutAnnotation[],
  field?: SpecificationField,
) => void;

export function LayoutAnnotations({
  targetId,
  targetKind,
  source,
  width,
  height,
  values,
  fields,
  onChange,
  onField,
  children,
  renderHtml,
  knownImageIds = [],
  focusId,
  onReview,
}: {
  targetId: string;
  targetKind: "html" | "image";
  source?: string;
  width?: number;
  height?: number;
  values: LayoutAnnotation[];
  fields: SpecificationField[];
  onChange?: AnnotationChange;
  onField?: (fieldId: string) => void;
  children?: ReactNode;
  renderHtml?: (offset?: MockupOffset) => ReactNode;
  knownImageIds?: string[];
  focusId?: string;
  onReview?: (path: string) => void;
}) {
  const [basis, setBasis] = useState<{ source: string; digest: string }>();
  useEffect(() => {
    if (source === undefined) return;
    let active = true;
    void crypto.subtle
      .digest("SHA-256", new TextEncoder().encode(source))
      .then((value) => {
        if (active)
          setBasis({
            source,
            digest: Array.from(new Uint8Array(value), (byte) =>
              byte.toString(16).padStart(2, "0"),
            ).join(""),
          });
      });
    return () => {
      active = false;
    };
  }, [source]);
  const digest = basis?.source === source ? basis?.digest : undefined;
  const [selecting, setSelecting] = useState(false);
  const [area, setArea] = useState<Rectangle>();
  const [fieldId, setFieldId] = useState("");
  const [name, setName] = useState("");
  const [view, setView] = useState<{
    anchorId?: string;
    offset: MockupOffset;
    freeScroll: boolean;
  }>();
  const supportsOffsets = useSyncExternalStore(
    ignoreStaticFeatureChange,
    readScrollSupport,
    () => false,
  );
  const start = useRef<Point>(null);
  const dimension = useRef<{ width: number; height: number }>(null);
  const matching = values.filter(
    (item) => item.target_kind === targetKind && item.target_id === targetId,
  );
  const focus = matching.find((item) => item.id === focusId);
  const focusX = focus?.scroll_x ?? 0;
  const focusY = focus?.scroll_y ?? 0;
  const anchorId = focus?.id;
  const chosenView = view?.anchorId === anchorId ? view : undefined;
  const offset =
    chosenView?.offset ??
    (supportsOffsets ? { x: focusX, y: focusY } : { x: 0, y: 0 });
  const freeScroll = chosenView?.freeScroll ?? false;
  const valid = (item: LayoutAnnotation) =>
    targetKind === "image" ||
    Boolean(
      digest &&
      item.source_fingerprint === digest &&
      item.viewport_width === width &&
      item.viewport_height === height,
    );
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.x) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.y) / rect.height)),
    };
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    const end = point(event);
    setArea({
      x: Math.min(start.current.x, end.x),
      y: Math.min(start.current.y, end.y),
      width: Math.abs(start.current.x - end.x),
      height: Math.abs(start.current.y - end.y),
    });
  };
  const ready = Boolean(
    onChange &&
    !freeScroll &&
    (targetKind === "image" || digest) &&
    values.length < 150,
  );
  const currentBasis = matching.filter(valid);
  const visible = freeScroll
    ? []
    : currentBasis.filter(
        (item) =>
          (item.scroll_x ?? 0) === offset.x &&
          (item.scroll_y ?? 0) === offset.y,
      );
  const focusVisible = anchorId && visible.some((item) => item.id === anchorId);
  useEffect(() => {
    if (!focusVisible || !anchorId) return;
    const anchor = document.getElementById(
      reviewElementId(reviewPath(anchorId)),
    );
    anchor?.scrollIntoView({ block: "nearest", inline: "nearest" });
    anchor?.focus({ preventScroll: true });
  }, [anchorId, focusVisible]);
  const changeOffset = (next: MockupOffset) => {
    setView({ anchorId, offset: next, freeScroll: false });
    setSelecting(false);
    setArea(undefined);
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {ready && (
          <Button
            size="sm"
            variant={selecting ? "secondary" : "outline"}
            aria-pressed={selecting}
            onClick={() => {
              setSelecting(!selecting);
              setArea(undefined);
              setFieldId("");
              setName("");
            }}
          >
            {selecting ? "範囲指定を取り消す" : "項目の領域を指定"}
          </Button>
        )}
        {matching.length !== currentBasis.length && (
          <span className="text-xs text-muted-foreground" role="status">
            原本または表示サイズが変わった領域{" "}
            {matching.length - currentBasis.length}件を再確認してください。
          </span>
        )}
        {targetKind === "image" &&
          values.some(
            (item) =>
              item.target_kind === "image" &&
              item.target_id !== targetId &&
              !knownImageIds.includes(item.target_id),
          ) && (
            <span className="text-xs text-muted-foreground">
              前の画像の注釈があります。差し替え後の領域を確認してください。
            </span>
          )}
      </div>
      {renderHtml && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={freeScroll}
            onClick={() => {
              setView({ anchorId, offset, freeScroll: !freeScroll });
              setSelecting(false);
              setArea(undefined);
            }}
          >
            {freeScroll ? "注釈を表示" : "自由にスクロール"}
          </Button>
          {!freeScroll && supportsOffsets && (
            <form
              key={`${offset.x}:${offset.y}`}
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const fields = new FormData(event.currentTarget);
                changeOffset({
                  x: Number(fields.get("x")),
                  y: Number(fields.get("y")),
                });
              }}
            >
              <label className="grid gap-1">
                左からのスクロール位置（px）
                <Input
                  type="number"
                  name="x"
                  min={0}
                  max={20000}
                  step={1}
                  defaultValue={offset.x}
                  className="h-7 w-28"
                  required
                />
              </label>
              <label className="grid gap-1">
                上からのスクロール位置（px）
                <Input
                  type="number"
                  name="y"
                  min={0}
                  max={20000}
                  step={1}
                  defaultValue={offset.y}
                  className="h-7 w-28"
                  required
                />
              </label>
              <Button size="sm" variant="outline">
                表示位置を適用
              </Button>
            </form>
          )}
          {!freeScroll &&
            !supportsOffsets &&
            currentBasis.some((item) => item.scroll_x || item.scroll_y) && (
              <span className="text-muted-foreground" role="status">
                このブラウザでは先頭位置の領域を表示します。
              </span>
            )}
        </div>
      )}
      <div className="max-w-full overflow-auto">
        <div className="relative w-fit max-w-none">
          {renderHtml ? renderHtml(freeScroll ? undefined : offset) : children}
          <div
            className="pointer-events-none absolute inset-0"
            aria-label="項目の注釈"
          >
            {visible.map((item) => {
              const index = fields.findIndex(
                (field) => field.id === item.field_id,
              );
              return (
                <div
                  className="absolute border-2 border-blue-600/70"
                  key={item.id}
                  style={areaStyle(item)}
                >
                  <button
                    type="button"
                    id={
                      item.id ? reviewElementId(reviewPath(item.id)) : undefined
                    }
                    className="pointer-events-auto absolute -top-2 -left-2 rounded-full bg-blue-700 px-1.5 py-0.5 text-[10px] text-white focus-visible:ring-2 focus-visible:ring-blue-600"
                    aria-label={`項目 ${index + 1} ${fields[index]?.name ?? ""}`}
                    onClick={() => onField?.(item.field_id)}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </button>
                </div>
              );
            })}
            {area && (
              <div
                className="absolute border-2 border-blue-500 bg-blue-500/15"
                style={areaStyle(area)}
              />
            )}
          </div>
          {selecting && (
            <div
              aria-hidden="true"
              className="absolute inset-0 z-10 touch-none cursor-crosshair"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                const rect = e.currentTarget.getBoundingClientRect();
                dimension.current = {
                  width: Math.round(rect.width),
                  height: Math.round(rect.height),
                };
                start.current = point(e);
                setArea(undefined);
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={move}
              onPointerUp={(e) => {
                move(e);
                start.current = null;
              }}
              onLostPointerCapture={() => {
                start.current = null;
              }}
            />
          )}
        </div>
      </div>
      {selecting && (
        <div className="flex flex-wrap items-end gap-2 rounded-md border p-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              setArea({ x: 0.1, y: 0.1, width: 0.3, height: 0.12 })
            }
          >
            座標で範囲を指定
          </Button>
          {area && (
            <>
              {(
                [
                  ["x", "X"],
                  ["y", "Y"],
                  ["width", "幅"],
                  ["height", "高さ"],
                ] as const
              ).map(([key, label]) => (
                <label className="grid gap-1 text-xs" key={key}>
                  {label} %
                  <Input
                    className="w-19"
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={Number((area[key] * 100).toFixed(2))}
                    onChange={(event) =>
                      setArea({
                        ...area,
                        [key]: Number(event.target.value) / 100,
                      })
                    }
                  />
                </label>
              ))}
              <label className="grid gap-1 text-xs">
                関連項目
                <select
                  className="h-8 rounded border bg-background px-2"
                  value={fieldId}
                  onChange={(e) => setFieldId(e.target.value)}
                >
                  <option value="">新しい項目</option>
                  {fields.map((field) => (
                    <option key={field.id} value={field.id}>
                      {field.name}
                    </option>
                  ))}
                </select>
              </label>
              {!fieldId && (
                <label className="grid gap-1 text-xs">
                  項目名
                  <Input
                    maxLength={200}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
              )}
              <Button
                size="sm"
                disabled={
                  (!fieldId && !name.trim()) ||
                  area.x < 0 ||
                  area.y < 0 ||
                  area.width <= 0 ||
                  area.height <= 0 ||
                  area.x + area.width > 1.00000001 ||
                  area.y + area.height > 1.00000001
                }
                onClick={() => {
                  const field: SpecificationField | undefined = !fieldId
                    ? {
                        id: crypto.randomUUID(),
                        name: name.trim(),
                        location: "display",
                      }
                    : undefined;
                  onChange?.(
                    [
                      ...values,
                      {
                        ...area,
                        id: crypto.randomUUID(),
                        field_id: field?.id ?? fieldId,
                        target_id: targetId,
                        target_kind: targetKind,
                        viewport_width: width ?? dimension.current?.width,
                        viewport_height: height ?? dimension.current?.height,
                        source_fingerprint: digest,
                        scroll_x: targetKind === "html" ? offset.x : undefined,
                        scroll_y: targetKind === "html" ? offset.y : undefined,
                      },
                    ],
                    field,
                  );
                  setSelecting(false);
                  setArea(undefined);
                }}
              >
                項目に関連付け
              </Button>
            </>
          )}
        </div>
      )}
      {(onChange || renderHtml || onReview) && !!matching.length && (
        <details className="text-xs">
          <summary className="cursor-pointer">
            登録済みの領域 {matching.length}件
          </summary>
          <ul className="space-y-1 pt-1">
            {matching.map((item) => (
              <li key={item.id} className="flex items-center gap-2">
                {fields.find((field) => field.id === item.field_id)?.name}
                {!valid(item) && "（要再確認）"}
                {renderHtml &&
                  valid(item) &&
                  (supportsOffsets || !(item.scroll_x || item.scroll_y)) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        changeOffset({
                          x: item.scroll_x ?? 0,
                          y: item.scroll_y ?? 0,
                        })
                      }
                    >
                      領域の表示位置を開く
                    </Button>
                  )}
                {onChange && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      onChange(values.filter((row) => row.id !== item.id))
                    }
                  >
                    領域を削除
                  </Button>
                )}
                {onReview && item.id && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onReview(reviewPath(item.id!))}
                  >
                    領域に指摘を追加
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

const reviewPath = (id: string) => `content/annotations/${id}`;

function areaStyle(area: Rectangle) {
  return {
    left: `${area.x * 100}%`,
    top: `${area.y * 100}%`,
    width: `${area.width * 100}%`,
    height: `${area.height * 100}%`,
  };
}

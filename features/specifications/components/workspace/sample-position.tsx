"use client";

import { useState } from "react";
import { CrosshairIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  HtmlMockup,
  LayoutAnnotation,
  ScreenSpecification,
} from "@/lib/api/generated/model";

import {
  samplePosition,
  type SamplePosition,
  type SampleRectangle,
  sampleRectangle,
} from "../../lib/screen-operations";

/** 1つの画面に登録できる位置の数。APIの上限に合わせる。 */
const maxAreas = 150;

/** 見本のどこかを、ドラッグか数値で決めている途中の状態。 */
export type SampleDraw = {
  fieldId: string;
  mockupId: string;
  /** 決め直す位置。新しく足すときは空。 */
  areaId?: string;
};

/** 見本に枠が出ないとき、選んだものの場所が分からない理由を示す。 */
export function SamplePositionNote({
  position,
  whole,
  onShow,
}: {
  position?: SamplePosition;
  /** 対象の項目がない、画面全体の操作。 */
  whole?: boolean;
  onShow?: (mockup: HtmlMockup) => void;
}) {
  if (whole)
    return (
      <p className="text-xs text-muted-foreground">
        画面全体の操作です。見本の中に決まった場所はありません。
      </p>
    );
  if (!position || position.shown.length) return null;
  const { elsewhere, outdated } = position;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <p>
        {outdated.length
          ? "登録した後に見本が変わったため、位置を表示できません。"
          : elsewhere
            ? `位置は別の見本「${elsewhere.name || "名称未設定"}」に登録されています。`
            : "見本に位置が登録されていません。"}
      </p>
      {elsewhere && onShow ? (
        <Button
          type="button"
          size="sm"
          variant="link"
          className="h-auto p-0 text-xs"
          onClick={() => onShow(elsewhere)}
        >
          その見本を表示
        </Button>
      ) : null}
    </div>
  );
}

/** 編集中に、選んだ項目の位置をその場で登録・やり直し・削除する。 */
export function SamplePositionEditor({
  content,
  mockup,
  digest,
  fieldId,
  drawing,
  onDraw,
  onArea,
  onChange,
  onShow,
}: {
  content: ScreenSpecification;
  mockup: HtmlMockup;
  digest?: string;
  fieldId: string;
  drawing?: SampleDraw;
  onDraw: (drawing: SampleDraw) => void;
  onArea: (area: SampleRectangle) => void;
  onChange: (annotations: LayoutAnnotation[]) => void;
  onShow: (mockup: HtmlMockup) => void;
}) {
  const annotations = content.annotations ?? [];
  if (!digest || !mockup.id) return null;
  const mockupId = mockup.id;
  const position = samplePosition(
    fieldId,
    mockup,
    digest,
    annotations,
    content.mockups ?? [],
  );
  const areas = [...position.shown, ...position.outdated];
  const full = annotations.length >= maxAreas;
  if (drawing)
    return (
      <SampleAreaNumbers
        key={drawing.areaId ?? "new"}
        initial={areas.find(({ id }) => id === drawing.areaId)}
        onArea={onArea}
      />
    );
  return (
    <div className="space-y-1.5">
      <SamplePositionNote position={position} onShow={onShow} />
      {areas.length ? (
        <ul className="space-y-1">
          {areas.map((area, index) => {
            const name = areas.length > 1 ? `位置 ${index + 1}` : "位置";
            return (
              <li key={area.id ?? index} className="flex items-center gap-1">
                <span className="mr-auto text-xs">
                  {name}
                  {position.outdated.includes(area) ? "（要再指定）" : ""}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`${name}を指定し直す`}
                  onClick={() => onDraw({ fieldId, mockupId, areaId: area.id })}
                >
                  指定し直す
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`${name}を削除`}
                  onClick={() =>
                    onChange(annotations.filter((item) => item !== area))
                  }
                >
                  削除
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <Button
        type="button"
        size="sm"
        variant={areas.length ? "ghost" : "outline"}
        disabled={full}
        onClick={() => onDraw({ fieldId, mockupId })}
      >
        <CrosshairIcon data-icon="inline-start" />
        {areas.length ? "位置を追加" : "見本で位置を指定"}
      </Button>
      {full ? (
        <p className="text-xs text-muted-foreground">
          位置は1画面に{maxAreas}か所まで登録できます。
        </p>
      ) : null}
    </div>
  );
}

const numberFields = [
  ["x", "左"],
  ["y", "上"],
  ["width", "幅"],
  ["height", "高さ"],
] as const;

/** ドラッグできない場合の代わり。見本全体に対する割合で範囲を決める。 */
function SampleAreaNumbers({
  initial,
  onArea,
}: {
  initial?: LayoutAnnotation;
  onArea: (area: SampleRectangle) => void;
}) {
  const [values, setValues] = useState(() => {
    const percent = (value: number) => String(Math.round(value * 1000) / 10);
    return {
      x: percent(initial?.x ?? 0.1),
      y: percent(initial?.y ?? 0.1),
      width: percent(initial?.width ?? 0.2),
      height: percent(initial?.height ?? 0.1),
    };
  });
  const [x, y, width, height] = numberFields.map(([key]) =>
    values[key].trim() ? Number(values[key]) / 100 : NaN,
  );
  const valid =
    x >= 0 &&
    y >= 0 &&
    width > 0 &&
    height > 0 &&
    x + width <= 1.00000001 &&
    y + height <= 1.00000001;
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        見本の上をドラッグして囲むと、位置が決まります。
      </p>
      <details className="text-xs">
        <summary className="cursor-pointer">数値で指定する</summary>
        <div className="flex flex-wrap items-end gap-2 pt-2">
          {numberFields.map(([key, label]) => (
            <label key={key} className="grid gap-1">
              {label}（%）
              <Input
                type="number"
                min={0}
                max={100}
                step={0.1}
                className="h-8 w-20"
                value={values[key]}
                onChange={(event) =>
                  setValues({ ...values, [key]: event.target.value })
                }
              />
            </label>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!valid}
            onClick={() =>
              onArea(sampleRectangle({ x, y }, { x: x + width, y: y + height }))
            }
          >
            この範囲にする
          </Button>
        </div>
        {valid ? null : (
          <p role="status" className="pt-1 text-muted-foreground">
            見本の内側に収まる範囲を入力してください。
          </p>
        )}
      </details>
    </div>
  );
}

/** 決めた範囲を、今の見本に結び付けた位置として一覧へ反映する。 */
export function withSampleArea(
  annotations: LayoutAnnotation[],
  drawing: SampleDraw,
  mockup: HtmlMockup,
  digest: string,
  area: SampleRectangle,
): LayoutAnnotation[] {
  const next: LayoutAnnotation = {
    ...area,
    id: drawing.areaId ?? crypto.randomUUID(),
    field_id: drawing.fieldId,
    target_id: drawing.mockupId,
    target_kind: "html",
    viewport_width: mockup.width ?? 1024,
    viewport_height: mockup.height ?? 650,
    source_fingerprint: digest,
  };
  return drawing.areaId
    ? annotations.map((item) => (item.id === drawing.areaId ? next : item))
    : [...annotations, next];
}

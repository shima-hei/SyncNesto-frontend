"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { MarkdownImage } from "@/components/shared/forms/markdown-image";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useGridViewportWidth } from "@/hooks/use-grid-viewport-width";
import { cn } from "@/lib/utils";
import type {
  HtmlMockup,
  ScreenLayoutImage,
  ScreenSpecification,
  WireframeArtboard,
} from "@/lib/api/generated/model";
import { bodyImagePrefix } from "@/lib/markdown-body-images";
import {
  layoutSections,
  sameSample,
  sampleGroups,
  type SamplePair,
} from "../../lib/design-revision";
import {
  markHtmlDocuments,
  markLabels,
  markOutlines,
  type LayoutMark,
} from "../../lib/html-diff";
import type { Values } from "../../lib/specification";
import { diffWireframes, type WireframeMarks } from "../../lib/wireframe-diff";
import { designKey, previewMockup } from "../../lib/workspace";
import { cssBlockedReason, MockupPreviewFrame } from "./mockup-preview-frame";

const WireframePreview = dynamic(() =>
  import("./wireframe-editor").then((module) => module.WireframeEditor),
);

const sampleLabels: Record<string, string> = {
  mockups: "HTML",
  artboards: "ワイヤーフレーム",
  layout_images: "画像",
};

type Side<T> = { version: number; values: Values; item?: T };
type Sides<T> = { before: Side<T>; after: Side<T> };
type Arrangement = "row" | "column";

/** 今の実装と改修後の見本を並べ、違う部分に枠を付ける。 */
export function DesignSampleCompare({
  projectId,
  before,
  after,
  beforeVersion,
  afterVersion,
}: {
  projectId: number;
  before: Values;
  after: Values;
  beforeVersion: number;
  afterVersion: number;
}) {
  const id = useId();
  const groups = useMemo(() => sampleGroups(before, after), [before, after]);
  const [groupKey, setGroupKey] = useState("");
  const [kind, setKind] = useState("");
  const [arrangement, setArrangement] = useState<Arrangement>("row");
  const changed = groups.filter((group) => group.changed);
  const group =
    groups.find((item) => item.key === groupKey) ?? changed[0] ?? groups[0];
  if (!group)
    return <p className="text-sm text-muted-foreground">見本は未登録です。</p>;
  const kinds = layoutSections.filter((section) => group.pairs[section]);
  const changedKinds = kinds.filter(
    (section) => !sameSample(group.pairs[section]!),
  );
  const shown = kinds.includes(kind) ? kind : (changedKinds[0] ?? kinds[0]);
  const pair = group.pairs[shown]!;
  const same = sameSample(pair);
  const sides = <T,>() => {
    const typed = pair as SamplePair<T>;
    return {
      before: { version: beforeVersion, values: before, item: typed.before },
      after: { version: afterVersion, values: after, item: typed.after },
    } satisfies Sides<T>;
  };
  const key = `${group.key}:${shown}`;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 text-xs">
        {groups.length > 1 && (
          <label htmlFor={id} className="grid min-w-0 gap-1">
            比べる見本
            <select
              id={id}
              className="h-8 max-w-64 rounded border bg-background px-2"
              value={group.key}
              onChange={(event) => setGroupKey(event.target.value)}
            >
              {[...changed, ...groups.filter((item) => !item.changed)].map(
                (item) => (
                  <option key={item.key} value={item.key}>
                    {item.name}
                    {item.changed ? "" : "（変更なし）"}
                  </option>
                ),
              )}
            </select>
          </label>
        )}
        {kinds.length > 1 && (
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={shown}
            aria-label="見本の種類"
            onValueChange={(value) => {
              if (value) setKind(value);
            }}
          >
            {kinds.map((section) => (
              <ToggleGroupItem key={section} value={section}>
                {sampleLabels[section]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        {!same && pair.before && pair.after && (
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={arrangement}
            aria-label="並べ方"
            className="hidden md:flex"
            onValueChange={(value) => {
              if (value) setArrangement(value as Arrangement);
            }}
          >
            <ToggleGroupItem value="row">左右</ToggleGroupItem>
            <ToggleGroupItem value="column">上下</ToggleGroupItem>
          </ToggleGroup>
        )}
      </div>
      {!changed.length && (
        <p className="text-sm">
          見本は変わっていません。項目や操作だけを変えたときは、見本も直すと違いが伝わりやすくなります。
        </p>
      )}
      {changedKinds.length > 0 && changedKinds.length < kinds.length && (
        <p className="text-sm">
          {changedKinds.map((section) => sampleLabels[section]).join("・")}
          だけが変わっています。
          {kinds
            .filter((section) => !changedKinds.includes(section))
            .map((section) => sampleLabels[section])
            .join("・")}
          は今の実装のままです。
        </p>
      )}
      {changed.length > 0 && same ? (
        <p className="text-sm text-muted-foreground">
          この見本は変わっていません。
        </p>
      ) : !changed.length ? null : shown === "mockups" ? (
        <HtmlCompare
          key={key}
          projectId={projectId}
          arrangement={arrangement}
          {...sides<HtmlMockup>()}
        />
      ) : shown === "artboards" ? (
        <WireframeCompare
          key={key}
          projectId={projectId}
          arrangement={arrangement}
          {...sides<WireframeArtboard>()}
        />
      ) : (
        <ImageCompare
          key={key}
          arrangement={arrangement}
          {...sides<ScreenLayoutImage>()}
        />
      )}
    </div>
  );
}

function MarkLegend({
  marks,
  crowded = false,
  children,
}: {
  marks: ReadonlySet<LayoutMark>;
  /** 変更が多く、枠を付けていない。 */
  crowded?: boolean;
  children?: ReactNode;
}) {
  const shown = (["added", "changed", "removed", "moved"] as const).filter(
    (mark) => !crowded && marks.has(mark),
  );
  return (
    <div className="space-y-1 text-xs" role="status">
      {shown.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-muted-foreground">枠の意味</span>
          {shown.map((mark) => (
            <span key={mark} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="h-3.5 w-5 rounded-xs bg-white"
                style={{ border: `2px ${markOutlines[mark]}` }}
              />
              {markLabels[mark]}
            </span>
          ))}
        </p>
      )}
      {children}
    </div>
  );
}

function CompareSides<T>({
  before,
  after,
  arrangement,
  children,
}: Sides<T> & {
  arrangement: Arrangement;
  children: (side: "before" | "after", item: T) => ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid min-w-0 gap-4",
        arrangement === "row" && "@3xl:grid-cols-2",
      )}
    >
      {(
        [
          ["before", "今の実装", before],
          ["after", "改修後", after],
        ] as const
      ).map(([side, label, { version, item }]) => (
        <figure key={side} className="min-w-0 space-y-1.5">
          <figcaption className="text-xs font-semibold">
            {label}（版{version}）
          </figcaption>
          {item ? (
            children(side, item)
          ) : (
            <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
              {side === "before"
                ? "今の実装に、この見本はありません。"
                : "この見本は削除します。"}
            </p>
          )}
        </figure>
      ))}
    </div>
  );
}

function HtmlCompare({
  projectId,
  before,
  after,
  arrangement,
}: Sides<HtmlMockup> & { projectId: number; arrangement: Arrangement }) {
  const previews = useQuery({
    queryKey: [
      ...designKey(projectId),
      "mockup-compare",
      before.version,
      after.version,
      before.item,
      after.item,
    ],
    queryFn: async () => {
      const [left, right] = await Promise.all(
        [before.item, after.item].map((item) =>
          item ? previewMockup(projectId, item) : undefined,
        ),
      );
      return {
        ...(left && right
          ? markHtmlDocuments(left.document, right.document)
          : {
              before: left?.document ?? "",
              after: right?.document ?? "",
              marks: new Set<LayoutMark>(),
              crowded: false,
              styleOnly: false,
            }),
        blocked: [
          ...(left?.css_blocked ? ["今の実装"] : []),
          ...(right?.css_blocked ? ["改修後"] : []),
        ],
      };
    },
    staleTime: Infinity,
    gcTime: 60_000,
    retry: false,
  });
  if (previews.isPending)
    return (
      <p role="status" className="text-sm">
        見本を比べています…
      </p>
    );
  if (previews.error)
    return (
      <DataLoadError
        error={previews.error}
        resourceName="見本"
        isRetrying={previews.isFetching}
        onRetry={() => void previews.refetch()}
      />
    );
  const { marks, crowded, styleOnly, blocked } = previews.data;
  return (
    <div className="space-y-3">
      <MarkLegend marks={marks} crowded={crowded}>
        {blocked.length > 0 && (
          <p className="text-sm">
            {blocked.join("と")}の見本は、{cssBlockedReason}
          </p>
        )}
        {styleOnly && !blocked.length && (
          <p>
            見た目（色・余白・配置など）の変更があります。場所を絞れないため、枠は付けていません。
          </p>
        )}
        {crowded && !blocked.length && <CrowdedNote />}
      </MarkLegend>
      <CompareSides before={before} after={after} arrangement={arrangement}>
        {(side, item) => (
          <ScaledMockup
            document={previews.data[side]}
            width={item.width ?? 1024}
            height={item.height ?? 650}
          />
        )}
      </CompareSides>
    </div>
  );
}

const CrowdedNote = () => (
  <p>
    全体が変わっているため、枠は付けていません。今の実装と改修後を見比べてください。
  </p>
);

/** 幅1000pxを超える見本も、欄の幅に縮めて全体を見せる。 */
function ScaledMockup({
  document,
  width,
  height,
}: {
  document: string;
  width: number;
  height: number;
}) {
  const { width: available, measureRef } = useGridViewportWidth();
  const scale = available ? Math.min(1, available / width) : 0;
  return (
    <div ref={measureRef} className="min-w-0">
      <div
        className="overflow-hidden rounded-md border bg-white"
        style={{
          width: scale ? width * scale : undefined,
          height: height * (scale || 0.5),
        }}
      >
        {scale > 0 && (
          <div
            className="origin-top-left"
            style={{ width, height, transform: `scale(${scale})` }}
          >
            <MockupPreviewFrame
              document={document}
              width={width}
              height={height}
            />
          </div>
        )}
      </div>
    </div>
  );
}

const fieldNames = (content: ScreenSpecification) =>
  new Map(
    (content.fields ?? []).flatMap((field) =>
      field.id ? [[field.id, field.name ?? ""] as const] : [],
    ),
  );
const screenContent = (values: Values): ScreenSpecification =>
  values.content.type === "screen" ? values.content : {};

function WireframeCompare({
  projectId,
  before,
  after,
  arrangement,
}: Sides<WireframeArtboard> & {
  projectId: number;
  arrangement: Arrangement;
}) {
  const contents = {
    before: screenContent(before.values),
    after: screenContent(after.values),
  };
  const [result, setResult] = useState<ReturnType<typeof diffWireframes>>();
  useEffect(() => {
    // 部品が多い見本でも切り替えを先に描画し、比較はその後に行う。
    const frame = requestAnimationFrame(() => {
      if (before.item && after.item)
        setResult(
          diffWireframes(
            before.item,
            after.item,
            fieldNames(screenContent(before.values)),
            fieldNames(screenContent(after.values)),
          ),
        );
    });
    return () => cancelAnimationFrame(frame);
  }, [before.item, before.values, after.item, after.values]);
  return (
    <div className="space-y-3">
      <MarkLegend marks={result?.marks ?? new Set()} crowded={result?.crowded}>
        {result?.crowded && <CrowdedNote />}
        {result && !result.crowded && result.shifted > 0 && (
          <p>
            {result.count
              ? `ほかに位置や大きさだけの変更が${result.shifted}件あります。`
              : `位置や大きさだけの変更が${result.shifted}件あります。`}
          </p>
        )}
        {result && !result.count && !result.shifted && (
          <p>画面に出る部品と文言は変わっていません。</p>
        )}
      </MarkLegend>
      <CompareSides before={before} after={after} arrangement={arrangement}>
        {(side, board) => (
          <WireframeSide
            projectId={projectId}
            board={board}
            content={contents[side]}
            marks={result?.[side]}
          />
        )}
      </CompareSides>
    </div>
  );
}

function WireframeSide({
  projectId,
  board,
  content,
  marks,
}: {
  projectId: number;
  board: WireframeArtboard;
  content: ScreenSpecification;
  marks?: WireframeMarks;
}) {
  return (
    <WireframePreview
      projectId={projectId}
      items={[board]}
      sharedLayouts={content.shared_layouts}
      fields={content.fields ?? []}
      events={content.actions ?? []}
      states={[]}
      canRegisterParts={false}
      onChange={() => undefined}
      onCreateReference={() => undefined}
      initialPreview
      designPreview={{ showNumbers: false, fitRequest: 0, marks }}
      readOnly
    />
  );
}

function ImageCompare({
  before,
  after,
  arrangement,
}: Sides<ScreenLayoutImage> & { arrangement: Arrangement }) {
  return (
    <CompareSides before={before} after={after} arrangement={arrangement}>
      {(side, item) => (
        <div className="overflow-hidden rounded-md border">
          <MarkdownImage
            src={`${bodyImagePrefix}${item.image_id}`}
            alt={`${side === "before" ? "今の実装" : "改修後"}の参考画像`}
            inert
          />
        </div>
      )}
    </CompareSides>
  );
}

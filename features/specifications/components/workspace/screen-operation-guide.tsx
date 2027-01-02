"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDownIcon, MaximizeIcon, MinimizeIcon } from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";

import { StatusIndicator } from "@/components/shared/display/status-badge";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  HtmlMockup,
  ScreenSpecification,
} from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";

import {
  mockupSource,
  type SampleFrame,
  sampleFrames,
  samplePosition,
  type SampleRectangle,
  sampleRectangle,
  type ScreenOperation,
  screenOperations,
} from "../../lib/screen-operations";
import { specificationHref } from "../../lib/specification";
import { designKey, previewMockup } from "../../lib/workspace";
import { cssBlockedReason, MockupPreviewFrame } from "./mockup-preview-frame";
import { SamplePositionNote } from "./sample-position";
import { useSourceDigest } from "./use-source-digest";

/**
 * 画面の見本に操作の番号を重ね、番号ごとに「押すと何が起きるか」を説明する。
 * 処理手順やAPIの定義は開発者向けの欄に残し、ここでは読むための文章だけを示す。
 */
export function ScreenOperationGuide({
  projectId,
  content,
}: {
  projectId: number;
  content: ScreenSpecification;
}) {
  const operations = useMemo(() => screenOperations(content), [content]);
  const mockups = (content.mockups ?? []).filter(({ id }) => id);
  const [mockupId, setMockupId] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const mockup = mockups.find(({ id }) => id === mockupId) ?? mockups[0];
  const digest = useSourceDigest(mockup ? mockupSource(mockup) : undefined);
  const annotations = content.annotations ?? [];
  const frames = mockup
    ? sampleFrames(mockup, digest, annotations, operations).filter(
        (frame) => frame.operations.length,
      )
    : [];
  const toggle = (id: string) =>
    setSelected((current) => (current === id ? undefined : id));

  return (
    <section className="@container min-w-0 space-y-3" aria-label="操作の説明">
      <p className="text-sm text-muted-foreground">
        番号か操作の名前を選ぶと、何が起きるかを確認できます。
      </p>
      <IncompleteOperations operations={operations} />
      {mockups.length > 1 ? (
        <Tabs
          value={mockup?.id ?? ""}
          onValueChange={(value) => {
            setMockupId(value);
            setSelected(undefined);
          }}
        >
          <TabsList
            aria-label="画面の状態"
            variant="line"
            wrap
            className="justify-start border-b [&>[role=tab]]:flex-none"
          >
            {mockups.map(({ id, name }) => (
              <TabsTrigger key={id} value={id!}>
                {name || "名称未設定"}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      ) : null}
      <div
        className={cn(
          "grid min-w-0 grid-cols-1 gap-4",
          mockup && "@4xl:grid-cols-[minmax(0,3fr)_minmax(18rem,2fr)]",
        )}
      >
        {mockup ? (
          <SampleScreen
            key={mockup.id}
            projectId={projectId}
            mockup={mockup}
            frames={frames}
            activeField={
              operations.find(({ id }) => id === selected)?.event.field_id ??
              undefined
            }
            activeOperation={selected}
            onOperation={toggle}
          />
        ) : null}
        <OperationList
          projectId={projectId}
          operations={operations}
          pinned={frames.flatMap((frame) =>
            frame.operations.map(({ id }) => id),
          )}
          selected={selected}
          onSelect={toggle}
          note={({ event }) =>
            mockup && digest ? (
              <SamplePositionNote
                whole={!event.field_id}
                position={
                  event.field_id
                    ? samplePosition(
                        event.field_id,
                        mockup,
                        digest,
                        annotations,
                        mockups,
                      )
                    : undefined
                }
                onShow={({ id }) => setMockupId(id)}
              />
            ) : null
          }
        />
      </div>
    </section>
  );
}

export function IncompleteOperations({
  operations,
}: {
  operations: ScreenOperation[];
}) {
  const incomplete = operations.filter((item) => item.incomplete).length;
  if (!incomplete) return null;
  return (
    <p className="text-sm">
      <StatusIndicator tone="warning">未完成</StatusIndicator>
      <span className="ms-2">
        {operations.length}件中{incomplete}
        件は、何をしたときの動きかが書かれていません。
      </span>
    </p>
  );
}

/** 操作の説明。見本に番号がある操作を先に並べる。 */
export function OperationList({
  projectId,
  operations,
  pinned,
  selected,
  onSelect,
  onDefinition,
  note,
}: {
  projectId: number;
  operations: ScreenOperation[];
  /** 表示中の見本に番号がある操作のID。 */
  pinned: string[];
  selected?: string;
  onSelect: (id: string) => void;
  /** 処理手順の定義を開く。 */
  onDefinition?: (id: string) => void;
  /** 見本で場所を示せない理由。開いた操作だけに出す。 */
  note?: (item: ScreenOperation) => ReactNode;
}) {
  const ids = new Set(pinned);
  const shown = operations.filter(({ id }) => ids.has(id));
  const others = operations.filter(({ id }) => !ids.has(id));
  const list = (items: ScreenOperation[]) => (
    <ol className="divide-y rounded-md border">
      {items.map((item) => (
        <OperationItem
          key={item.id}
          projectId={projectId}
          item={item}
          open={selected === item.id}
          onToggle={() => onSelect(item.id)}
          onDefinition={onDefinition}
          note={selected === item.id ? note?.(item) : undefined}
        />
      ))}
    </ol>
  );
  return (
    <div className="min-w-0 space-y-4">
      {shown.length ? list(shown) : null}
      {others.length ? (
        <div className="space-y-2">
          {shown.length ? (
            <h3 className="text-sm font-semibold">この見本に番号がない操作</h3>
          ) : null}
          {list(others)}
        </div>
      ) : null}
    </div>
  );
}

function OperationNumber({
  value,
  active,
}: {
  value: number;
  active?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border px-1.5 text-xs font-semibold tabular-nums",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "bg-background text-foreground",
      )}
    >
      {value}
    </span>
  );
}

// 見本は画面の配色と関係なく白地が多い。明暗のどちらでも埋もれないよう、色を固定する。
const frameTone = {
  // 中の文字を隠さないよう、枠は外側に描く。
  active: "z-10 shadow-[0_0_0_3px_var(--color-blue-700),0_0_0_5px_white]",
  idle: "border border-blue-700/50 hover:bg-blue-700/10",
};
const numberTone = {
  active: "h-6 min-w-6 bg-blue-700 text-xs text-white ring-2 ring-white",
  idle: "h-5 min-w-5 bg-white text-[11px] text-blue-800 ring-1 ring-blue-700",
};
/** これより小さいドラッグは、押し間違いとして位置にしない（px）。 */
const smallestDrag = 6;

/**
 * 画面の見本。幅に合わせて縮小し、番号だけは読める大きさで重ねる。
 * 選んだ場所は枠を太くし、そのほかを暗くして示す。
 */
export function SampleScreen({
  projectId,
  mockup,
  frames,
  activeField,
  activeOperation,
  onOperation,
  onField,
  fieldName,
  drawing,
}: {
  projectId: number;
  mockup: HtmlMockup;
  frames: SampleFrame[];
  /** 場所を強調する項目。操作を選んだときは、その対象の項目。 */
  activeField?: string;
  activeOperation?: string;
  onOperation: (id: string) => void;
  /** 操作のない項目の枠を押したとき。 */
  onField?: (id: string) => void;
  fieldName?: (id: string) => string;
  /** 位置を決めている間だけ渡す。見本の上のドラッグを範囲として受け取る。 */
  drawing?: {
    label: string;
    onArea: (area: SampleRectangle) => void;
    onCancel: () => void;
  };
}) {
  const width = mockup.width ?? 1024;
  const height = mockup.height ?? 650;
  const frame = useRef<HTMLDivElement>(null);
  const maskId = useId();
  const [available, setAvailable] = useState(0);
  const [actualSize, setActualSize] = useState(false);
  const preview = useQuery({
    queryKey: [...designKey(projectId), "operation-preview", mockup],
    queryFn: () => previewMockup(projectId, mockup),
    staleTime: Infinity,
  });
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setAvailable(entry.contentRect.width),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const active = drawing
    ? []
    : frames.filter(({ area }) => area.field_id === activeField);
  // 一覧で選んだ操作の番号が見本の外にあれば、見本の中だけを動かして見せる。
  const area = active[0]?.area;
  const pinTop = area ? area.y * height : undefined;
  const pinLeft = area ? area.x * width : undefined;
  const scale = actualSize ? 1 : available ? Math.min(1, available / width) : 0;
  useEffect(() => {
    const element = frame.current;
    if (!element || !scale || pinTop === undefined || pinLeft === undefined)
      return;
    const top = pinTop * scale;
    const left = pinLeft * scale;
    const visible =
      top >= element.scrollTop &&
      top <= element.scrollTop + element.clientHeight - 48 &&
      left >= element.scrollLeft &&
      left <= element.scrollLeft + element.clientWidth - 48;
    if (!visible)
      element.scrollTo({
        top: top - element.clientHeight / 3,
        left: left - element.clientWidth / 3,
      });
  }, [pinLeft, pinTop, scale]);

  return (
    // 説明を読む間も見本が見えるよう、ページの題名とタブ（md以上で固定）の下に留める。
    <div className="sticky top-0 z-10 min-w-0 space-y-2 self-start bg-background pb-2 md:top-22">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {drawing ? (
          <div
            role="status"
            className="mr-auto min-w-0 text-sm font-medium [overflow-wrap:anywhere]"
          >
            「{drawing.label}」の場所をドラッグで囲んでください
          </div>
        ) : null}
        {drawing ? (
          <Button
            autoFocus
            type="button"
            variant="outline"
            size="sm"
            onClick={drawing.onCancel}
          >
            指定をやめる
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-pressed={actualSize}
          onClick={() => setActualSize(!actualSize)}
        >
          {actualSize ? (
            <MinimizeIcon data-icon="inline-start" />
          ) : (
            <MaximizeIcon data-icon="inline-start" />
          )}
          {actualSize ? "幅に合わせる" : "実際の大きさで見る"}
        </Button>
      </div>
      {preview.data?.css_blocked && (
        <p role="status" className="text-sm">
          {cssBlockedReason}
        </p>
      )}
      {/* 枠線の分だけ内側の幅を測る。 */}
      <div className="rounded-md border bg-muted/30">
        <div
          ref={frame}
          className="max-h-[40vh] overflow-auto @4xl:max-h-[65vh]"
        >
          {preview.error ? (
            <div className="p-3">
              <DataLoadError
                error={preview.error}
                resourceName="画面の見本"
                isRetrying={preview.isFetching}
                onRetry={() => void preview.refetch()}
              />
            </div>
          ) : !preview.data || !scale ? (
            <Skeleton className="h-64 w-full" />
          ) : (
            <div
              className="relative overflow-hidden"
              style={{ width: width * scale, height: height * scale }}
            >
              <div
                aria-hidden
                className="origin-top-left"
                style={{ width, height, transform: `scale(${scale})` }}
              >
                <MockupPreviewFrame
                  document={preview.data.document}
                  width={width}
                  height={height}
                  annotationOffset={{ x: 0, y: 0 }}
                />
              </div>
              {active.length ? (
                <svg
                  aria-hidden
                  className="pointer-events-none absolute inset-0 size-full"
                  viewBox="0 0 1 1"
                  preserveAspectRatio="none"
                >
                  <mask id={maskId}>
                    <rect width="1" height="1" fill="white" />
                    {active.map(({ id, area }) => (
                      <rect
                        key={id}
                        x={area.x}
                        y={area.y}
                        width={area.width}
                        height={area.height}
                        fill="black"
                      />
                    ))}
                  </mask>
                  <rect
                    width="1"
                    height="1"
                    fill="black"
                    fillOpacity="0.25"
                    mask={`url(#${maskId})`}
                  />
                </svg>
              ) : null}
              {frames.map((item) => (
                <SampleFrameMark
                  key={item.id}
                  item={item}
                  active={active.includes(item)}
                  activeOperation={activeOperation}
                  name={fieldName?.(item.area.field_id)}
                  // 番号が見本の左端・上端で切れないよう、はみ出す量を抑える。
                  room={{
                    x: item.area.x * width * scale,
                    y: item.area.y * height * scale,
                  }}
                  onOperation={onOperation}
                  onField={onField}
                />
              ))}
              {drawing ? (
                <SampleDrawing
                  onArea={drawing.onArea}
                  onCancel={drawing.onCancel}
                />
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SampleFrameMark({
  item: { area, operations },
  active,
  activeOperation,
  name,
  room,
  onOperation,
  onField,
}: {
  item: SampleFrame;
  active: boolean;
  activeOperation?: string;
  name?: string;
  /** 見本の左端と上端までの余白（px）。 */
  room: { x: number; y: number };
  onOperation: (id: string) => void;
  onField?: (id: string) => void;
}) {
  const first = operations[0];
  const overhang = active ? 20 : 14;
  return (
    <div
      className={cn("absolute", active && "z-10")}
      style={{
        left: `${area.x * 100}%`,
        top: `${area.y * 100}%`,
        width: `${area.width * 100}%`,
        height: `${area.height * 100}%`,
      }}
    >
      {/* 番号があるときは番号のボタンで同じ操作ができるため、枠は読み上げない。 */}
      <button
        type="button"
        aria-hidden={first ? true : undefined}
        tabIndex={first ? -1 : undefined}
        aria-pressed={first ? undefined : active}
        aria-label={first ? undefined : `${name || "項目"}（操作なし）`}
        title={first?.event.name ?? name}
        onClick={() =>
          first ? onOperation(first.id) : onField?.(area.field_id)
        }
        className={cn(
          "absolute inset-0 rounded-sm outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-700",
          frameTone[active ? "active" : "idle"],
        )}
      />
      {first ? (
        <span
          className="absolute top-0 left-0 z-10 flex gap-0.5"
          style={{
            marginLeft: -Math.min(overhang, room.x),
            marginTop: -Math.min(overhang, room.y),
          }}
        >
          {operations.map(({ id, number, event }) => {
            // 項目を選んだときは、その項目の番号をすべて強調する。
            const current =
              active && (!activeOperation || activeOperation === id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={current}
                aria-label={`${number} ${event.name ?? ""}`}
                title={event.name}
                onClick={() => onOperation(id)}
                className={cn(
                  "flex items-center justify-center rounded-full px-1 font-semibold tabular-nums outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-700",
                  numberTone[current ? "active" : "idle"],
                )}
              >
                {number}
              </button>
            );
          })}
        </span>
      ) : null}
    </div>
  );
}

/** 見本の上のドラッグを範囲に変える。離した時点で決まる。 */
function SampleDrawing({
  onArea,
  onCancel,
}: {
  onArea: (area: SampleRectangle) => void;
  onCancel: () => void;
}) {
  const start = useRef<{ x: number; y: number }>(null);
  const [area, setArea] = useState<SampleRectangle>();
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onCancel();
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [onCancel]);
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - box.x) / box.width,
      y: (event.clientY - box.y) / box.height,
    };
  };
  return (
    <div
      className="absolute inset-0 z-20 cursor-crosshair touch-none"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        start.current = point(event);
        setArea(undefined);
        setSmall(false);
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (start.current)
          setArea(sampleRectangle(start.current, point(event)));
      }}
      onPointerUp={(event) => {
        if (!start.current) return;
        const next = sampleRectangle(start.current, point(event));
        start.current = null;
        const box = event.currentTarget.getBoundingClientRect();
        if (
          next.width * box.width >= smallestDrag &&
          next.height * box.height >= smallestDrag
        ) {
          onArea(next);
          return;
        }
        setArea(undefined);
        setSmall(true);
      }}
      onPointerCancel={() => {
        start.current = null;
        setArea(undefined);
      }}
    >
      {area ? (
        <div
          className="absolute border-2 border-blue-700 bg-blue-700/20 ring-2 ring-white"
          style={{
            left: `${area.x * 100}%`,
            top: `${area.y * 100}%`,
            width: `${area.width * 100}%`,
            height: `${area.height * 100}%`,
          }}
        />
      ) : null}
      {small ? (
        <p
          role="status"
          className="absolute top-2 left-2 rounded bg-blue-700 px-2 py-1 text-xs text-white"
        >
          範囲が小さすぎます。角から角までドラッグしてください。
        </p>
      ) : null}
    </div>
  );
}

function OperationItem({
  projectId,
  item,
  open,
  onToggle,
  onDefinition,
  note,
}: {
  projectId: number;
  item: ScreenOperation;
  open: boolean;
  onToggle: () => void;
  onDefinition?: (id: string) => void;
  note?: ReactNode;
}) {
  const id = useId();
  const row = useRef<HTMLLIElement>(null);
  const { event } = item;
  useLayoutEffect(() => {
    if (open) row.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  return (
    <li
      ref={row}
      className={cn(
        "scroll-mt-[calc(40vh+4rem)] scroll-mb-4 md:scroll-mt-[calc(40vh+9.5rem)] @4xl:scroll-mt-24",
        open && "bg-muted/40",
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="flex w-full min-w-0 items-start gap-2 px-3 py-2 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <OperationNumber value={item.number} active={open} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium [overflow-wrap:anywhere]">
            {event.name || "名称未設定"}
          </span>
          <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {item.incomplete ? "何をしたときの動きか未記入" : event.trigger}
          </span>
        </span>
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "mt-1 size-4 shrink-0 text-muted-foreground",
            open && "rotate-180",
          )}
        />
      </button>
      <div id={id} hidden={!open} className="space-y-3 px-3 pb-3 text-sm">
        {note}
        {event.description ? (
          <p className="[overflow-wrap:anywhere] whitespace-pre-wrap">
            {event.description}
          </p>
        ) : null}
        {item.steps.length ? (
          <Part title="起きること">
            <ol className="list-decimal space-y-1 ps-5">
              {item.steps.map((step, index) => (
                <li key={step.id ?? index}>
                  <WithCondition condition={step.condition}>
                    {step.name || step.description || "内容未記入"}
                  </WithCondition>
                </li>
              ))}
            </ol>
          </Part>
        ) : null}
        {item.transitions.length ? (
          <Part title="次に進む画面">
            <ul className="space-y-1">
              {item.transitions.map((edge) => (
                <li key={edge.id}>
                  <WithCondition condition={edge.condition}>
                    <Link
                      className="font-medium text-primary underline-offset-4 hover:underline"
                      href={specificationHref(projectId, edge.target_id)}
                    >
                      {edge.name || "移動先の画面"}
                    </Link>
                  </WithCondition>
                </li>
              ))}
            </ul>
          </Part>
        ) : null}
        {item.failures.length ? (
          <Part title="うまくいかないとき">
            <ul className="list-disc space-y-1 ps-5">
              {item.failures.map((step, index) => (
                <li key={step.id ?? index}>{step.name}</li>
              ))}
            </ul>
          </Part>
        ) : null}
        {item.apis.length ? (
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">
              開発者向け：使うAPI {item.apis.length}件
            </summary>
            <ul className="space-y-1 pt-1">
              {item.apis.map((step, index) => (
                <li
                  key={step.id ?? index}
                  className="font-mono [overflow-wrap:anywhere]"
                >
                  {step.specification_id ? (
                    <Link
                      className="underline-offset-4 hover:underline"
                      href={specificationHref(projectId, step.specification_id)}
                    >
                      {step.description || step.name}
                    </Link>
                  ) : (
                    `${step.description || step.name}（API設計は未登録）`
                  )}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        {onDefinition ? (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0 text-xs"
            onClick={() => onDefinition(item.id)}
          >
            処理手順の定義とコメントを開く
          </Button>
        ) : null}
      </div>
    </li>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <h4 className="text-xs font-semibold text-muted-foreground">{title}</h4>
      {children}
    </div>
  );
}

function WithCondition({
  condition,
  children,
}: {
  condition?: string;
  children: ReactNode;
}) {
  return (
    <span className="[overflow-wrap:anywhere]">
      {condition ? (
        <span className="me-1 text-muted-foreground">【{condition}】</span>
      ) : null}
      {children}
    </span>
  );
}

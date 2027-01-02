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
  type ReactNode,
} from "react";

import { StatusIndicator } from "@/components/shared/display/status-badge";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  HtmlMockup,
  LayoutAnnotation,
  ScreenSpecification,
} from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";

import {
  mockupSource,
  operationPins,
  type OperationPin,
  type ScreenOperation,
  screenOperations,
} from "../../lib/screen-operations";
import { specificationHref } from "../../lib/specification";
import { designKey, previewMockup } from "../../lib/workspace";
import { MockupPreviewFrame } from "./mockup-preview-frame";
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
  const pins = mockup
    ? operationPins(mockup, digest, content.annotations ?? [], operations)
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
            pins={pins.map(operationSamplePin)}
            selected={selected}
            onSelect={toggle}
          />
        ) : null}
        <OperationList
          projectId={projectId}
          operations={operations}
          pinned={pins.map(({ operation }) => operation.id)}
          selected={selected}
          onSelect={toggle}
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
}: {
  projectId: number;
  operations: ScreenOperation[];
  /** 表示中の見本に番号がある操作のID。 */
  pinned: string[];
  selected?: string;
  onSelect: (id: string) => void;
  /** 処理手順の定義を開く。 */
  onDefinition?: (id: string) => void;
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

/** 見本に重ねる番号。操作にも項目にも使う。 */
export type SamplePin = {
  id: string;
  /** 押したときに選ぶ操作または項目のID。 */
  target: string;
  number: number;
  label: string;
  area: LayoutAnnotation;
};

export const operationSamplePin = ({
  id,
  operation,
  area,
}: OperationPin): SamplePin => ({
  id,
  target: operation.id,
  number: operation.number,
  label: operation.event.name ?? "",
  area,
});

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

/** 画面の見本。幅に合わせて縮小し、番号だけは読める大きさで重ねる。 */
export function SampleScreen({
  projectId,
  mockup,
  pins,
  selected,
  onSelect,
}: {
  projectId: number;
  mockup: HtmlMockup;
  pins: SamplePin[];
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const width = mockup.width ?? 1024;
  const height = mockup.height ?? 650;
  const frame = useRef<HTMLDivElement>(null);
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
  // 一覧で選んだ操作の番号が見本の外にあれば、見本の中だけを動かして見せる。
  const area = pins.find(({ target }) => target === selected)?.area;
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
      <div className="flex justify-end">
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
              {pins.map(({ id, target, number, label, area }) => {
                const active = selected === target;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    aria-label={`${number} ${label}`}
                    title={label}
                    onClick={() => onSelect(target)}
                    className={cn(
                      "absolute rounded-sm outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
                      active
                        ? "z-10 bg-primary/15 ring-2 ring-primary"
                        : "ring-1 ring-primary/50 hover:bg-primary/10",
                    )}
                    style={{
                      left: `${area.x * 100}%`,
                      top: `${area.y * 100}%`,
                      width: `${area.width * 100}%`,
                      height: `${area.height * 100}%`,
                    }}
                  >
                    <span
                      aria-hidden
                      className="absolute top-0 left-0 flex h-5 min-w-5 -translate-x-2/3 -translate-y-2/3 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground tabular-nums ring-2 ring-background"
                    >
                      {number}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function OperationItem({
  projectId,
  item,
  open,
  onToggle,
  onDefinition,
}: {
  projectId: number;
  item: ScreenOperation;
  open: boolean;
  onToggle: () => void;
  onDefinition?: (id: string) => void;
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

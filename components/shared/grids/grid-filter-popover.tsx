"use client";

import { useId, useState, type ReactNode } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";

export type GridFilterCondition = {
  label: string;
  controls: (close: () => void) => ReactNode;
};

export function immediateGridFilter<Value>(
  label: string,
  value: Value,
  onChange: (value: Value) => void,
  render: (value: Value, onChange: (value: Value) => void) => ReactNode,
): GridFilterCondition {
  return {
    label,
    controls: (close) =>
      render(value, (next) => {
        onChange(next);
        close();
      }),
  };
}

export function stagedGridFilter<Value>(
  label: string,
  value: Value,
  onApply: (value: Value) => void,
  render: (value: Value, onChange: (value: Value) => void) => ReactNode,
): GridFilterCondition {
  return {
    label,
    controls: (close) => (
      <GridFilterDraft
        value={value}
        onApply={(next) => {
          onApply(next);
          close();
        }}
        onCancel={close}
        render={render}
      />
    ),
  };
}

function GridFilterDraft<Value>({
  value,
  onApply,
  onCancel,
  render,
}: {
  value: Value;
  onApply: (value: Value) => void;
  onCancel: () => void;
  render: (value: Value, onChange: (value: Value) => void) => ReactNode;
}) {
  const [draft, setDraft] = useState(value);
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onApply(draft);
      }}
    >
      {render(draft, setDraft)}
      <div className="flex justify-end gap-1">
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          取消
        </Button>
        <Button type="submit" size="sm">
          適用
        </Button>
      </div>
    </form>
  );
}

export function GridFilterPopover({
  count,
  conditions,
}: {
  count: number;
  conditions: GridFilterCondition[];
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string>();
  const titleId = useId();
  const mobile = useIsMobile();
  const current = conditions.find((condition) => condition.label === selected);
  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) setSelected(undefined);
  }
  const title = current?.label ?? "条件を追加";
  const button = (
    <Button type="button" variant="outline" size="sm">
      <SlidersHorizontalIcon data-icon="inline-start" />
      フィルタ{count ? ` ${count}` : ""}
    </Button>
  );
  const content = (
    <>
      {current ? (
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="justify-start"
            onClick={() => setSelected(undefined)}
          >
            <ChevronLeftIcon data-icon="inline-start" /> 条件一覧
          </Button>
          {current.controls(() => onOpenChange(false))}
        </>
      ) : (
        conditions.map((condition) => (
          <Button
            key={condition.label}
            type="button"
            variant="ghost"
            size="sm"
            className="justify-between"
            onClick={() => setSelected(condition.label)}
          >
            {condition.label}
            <ChevronRightIcon data-icon="inline-end" />
          </Button>
        ))
      )}
    </>
  );
  if (mobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger asChild>{button}</SheetTrigger>
        <SheetContent
          side="bottom"
          aria-describedby={undefined}
          className="max-h-[75dvh] overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <SheetTitle className="pr-10">{title}</SheetTitle>
          <div className="grid gap-2">{content}</div>
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      <PopoverContent
        align="start"
        aria-labelledby={titleId}
        className="grid max-h-[min(65dvh,30rem)] w-80 max-w-[calc(100vw-1.5rem)] gap-2 overflow-y-auto"
      >
        <PopoverTitle id={titleId}>{title}</PopoverTitle>
        {content}
      </PopoverContent>
    </Popover>
  );
}

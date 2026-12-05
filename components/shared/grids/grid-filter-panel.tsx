"use client";

import { useState, type ReactNode } from "react";
import { SlidersHorizontalIcon, XIcon } from "lucide-react";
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

export function GridFilterChip({
  label,
  clearLabel = `${label}を解除`,
  onClear,
}: {
  label: string;
  clearLabel?: string;
  onClear: () => void;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      className="h-6 max-w-48 px-1.5 text-xs"
      aria-label={clearLabel}
      title={label}
      onClick={onClear}
    >
      <span className="truncate">{label}</span>
      <XIcon data-icon="inline-end" />
    </Button>
  );
}

export function GridFilterPanel<Value>({
  value,
  initial,
  count,
  onApply,
  render,
}: {
  value: Value;
  initial: Value;
  count: number;
  onApply: (value: Value) => boolean | void;
  render: (value: Value, update: (value: Value) => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const mobile = useIsMobile();
  function changeOpen(next: boolean) {
    if (next) setDraft(value);
    setOpen(next);
  }
  const trigger = (
    <Button type="button" variant={count ? "secondary" : "outline"} size="sm">
      <SlidersHorizontalIcon data-icon="inline-start" /> フィルタ
      {count > 0 ? `（${count}）` : ""}
    </Button>
  );
  const form = (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (onApply(draft) !== false) setOpen(false);
      }}
    >
      {render(draft, setDraft)}
      <div className="flex justify-between border-t pt-2">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setDraft(initial)}
        >
          すべて解除
        </Button>
        <Button type="submit" size="sm">
          適用
        </Button>
      </div>
    </form>
  );
  return mobile ? (
    <Sheet open={open} onOpenChange={changeOpen}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        className="max-h-[75dvh] overflow-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <SheetTitle>フィルタ</SheetTitle>
        {form}
      </SheetContent>
    </Sheet>
  ) : (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="フィルタ"
        className="grid max-h-[min(65dvh,30rem)] w-80 max-w-[calc(100vw-1.5rem)] gap-2 overflow-auto p-3"
      >
        <PopoverTitle>フィルタ</PopoverTitle>
        {form}
      </PopoverContent>
    </Popover>
  );
}

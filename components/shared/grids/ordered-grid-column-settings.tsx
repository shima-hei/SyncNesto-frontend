"use client";

import { ArrowDownIcon, ArrowUpIcon, Columns3Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";

export interface OrderedGridColumnOption<Id extends string> {
  id: Id;
  label: string;
  width: number;
  visible: boolean;
  required?: boolean;
  fixed?: boolean;
  canFix?: boolean;
  canMove?: boolean;
}

export function OrderedGridColumnSettings<Id extends string>({
  columns,
  onVisibility,
  onWidth,
  onFixed,
  onMove,
  reset,
  widthLimited = false,
}: {
  columns: OrderedGridColumnOption<Id>[];
  onVisibility: (id: Id, visible: boolean) => void;
  onWidth: (id: Id, width: number) => void;
  onFixed: (id: Id, fixed: boolean) => void;
  onMove: (id: Id, direction: -1 | 1) => void;
  reset: () => void;
  widthLimited?: boolean;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <Columns3Icon /> 列設定
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-[min(30rem,75dvh)] w-[min(22rem,90vw)] overflow-auto p-3"
      >
        <PopoverTitle>列設定</PopoverTitle>
        {widthLimited && (
          <p className="py-1 text-xs text-muted-foreground">
            表示幅に合わせて固定を一時解除しています。
          </p>
        )}
        <div className="divide-y">
          {columns.map((column, index) => (
            <div
              key={column.id}
              className="flex items-center gap-1 py-1 text-xs"
            >
              <label
                className="flex min-w-0 flex-1 items-center gap-1"
                title={column.label}
              >
                <input
                  type="checkbox"
                  checked={column.visible}
                  disabled={column.required}
                  onChange={(event) =>
                    onVisibility(column.id, event.target.checked)
                  }
                />
                <span className="truncate">{column.label}</span>
              </label>
              {column.canFix && (
                <label className="flex shrink-0 items-center gap-0.5">
                  <input
                    type="checkbox"
                    checked={column.fixed}
                    aria-label={`${column.label}を固定`}
                    onChange={(event) =>
                      onFixed(column.id, event.target.checked)
                    }
                  />
                  固定
                </label>
              )}
              <Input
                type="number"
                min={72}
                max={640}
                step={8}
                key={column.width}
                defaultValue={column.width}
                aria-label={`${column.label}の幅`}
                className="h-7 w-[3.65rem] px-1 text-xs"
                onBlur={(event) => {
                  const width = event.target.valueAsNumber;
                  if (!Number.isFinite(width))
                    event.target.value = String(column.width);
                  else if (width !== column.width)
                    onWidth(column.id, clampGridColumnWidth(width));
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />
              {onMove && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-6"
                    aria-label={`${column.label}を前へ`}
                    disabled={
                      index === 0 ||
                      column.canMove === false ||
                      columns[index - 1]?.canMove === false
                    }
                    onClick={() => onMove(column.id, -1)}
                  >
                    <ArrowUpIcon />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-6"
                    aria-label={`${column.label}を後ろへ`}
                    disabled={
                      index === columns.length - 1 ||
                      column.canMove === false ||
                      columns[index + 1]?.canMove === false
                    }
                    onClick={() => onMove(column.id, 1)}
                  >
                    <ArrowDownIcon />
                  </Button>
                </>
              )}
            </div>
          ))}
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={reset}>
          初期設定に戻す
        </Button>
      </PopoverContent>
    </Popover>
  );
}

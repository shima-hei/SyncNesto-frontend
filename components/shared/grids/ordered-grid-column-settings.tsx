"use client";

import { useId, useState } from "react";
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
  const id = useId();
  const [open, setOpen] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const groups = [
    {
      label: "固定列",
      columns: columns.filter((column) => column.visible && column.fixed),
    },
    {
      label: "表示中",
      columns: columns.filter((column) => column.visible && !column.fixed),
    },
    { label: "非表示", columns: columns.filter((column) => !column.visible) },
  ].map((group) => ({
    ...group,
    firstMovable: group.columns.findIndex((column) => column.canMove !== false),
    lastMovable: group.columns.findLastIndex(
      (column) => column.canMove !== false,
    ),
  }));

  function restoreFocus(...ids: string[]) {
    requestAnimationFrame(() => {
      for (const targetId of ids) {
        const target = document.getElementById(targetId);
        if (target && !target.matches(":disabled")) {
          target.focus({ preventScroll: true });
          target.scrollIntoView({ block: "nearest", inline: "nearest" });
          return;
        }
      }
    });
  }

  return (
    <Popover
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setAdvanced(false);
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <Columns3Icon /> 列設定
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={8}
        aria-labelledby={`${id}-title`}
        className="max-h-[min(30rem,75dvh,var(--radix-popover-content-available-height))] w-[min(22rem,90vw)] overflow-auto p-3"
      >
        <PopoverTitle id={`${id}-title`}>列設定</PopoverTitle>
        {widthLimited && (
          <p className="py-1 text-xs text-muted-foreground">
            表示幅に合わせて固定を一時解除しています。
          </p>
        )}
        <Button
          id={`${id}-advanced`}
          type="button"
          size="sm"
          variant="outline"
          className="self-start"
          aria-expanded={advanced}
          onClick={() => setAdvanced(!advanced)}
        >
          幅・順序の詳細
        </Button>
        {open &&
          groups
            .filter((group) => group.columns.length > 0)
            .map(({ label, columns: group, firstMovable, lastMovable }) => (
              <fieldset key={label} className="min-w-0 divide-y border-t">
                <legend className="pe-2 text-xs font-medium text-muted-foreground">
                  {label}
                </legend>
                {group.map((column, index) => {
                  const fieldId = `${id}-${column.id}`;
                  return (
                    <div
                      key={column.id}
                      className="flex min-w-0 items-center gap-1 py-1 text-xs"
                    >
                      <label
                        className="flex min-w-0 flex-1 items-center gap-1"
                        title={column.label}
                      >
                        <input
                          id={`${fieldId}-visible`}
                          type="checkbox"
                          checked={column.visible}
                          disabled={column.required}
                          onChange={(event) => {
                            onVisibility(column.id, event.target.checked);
                            restoreFocus(`${fieldId}-visible`);
                          }}
                        />
                        <span className="truncate">{column.label}</span>
                      </label>
                      {column.canFix && (
                        <label className="flex shrink-0 items-center gap-0.5">
                          <input
                            id={`${fieldId}-fixed`}
                            type="checkbox"
                            checked={column.fixed}
                            aria-label={`${column.label}を固定`}
                            onChange={(event) => {
                              onFixed(column.id, event.target.checked);
                              restoreFocus(`${fieldId}-fixed`);
                            }}
                          />
                          固定
                        </label>
                      )}
                      {advanced && (
                        <>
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
                              if (event.key === "Enter")
                                event.currentTarget.blur();
                            }}
                          />
                          {([-1, 1] as const).map((direction) => {
                            const earlier = direction === -1;
                            const side = earlier ? "before" : "after";
                            return (
                              <Button
                                key={direction}
                                id={`${fieldId}-${side}`}
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                className="size-6"
                                aria-label={`${column.label}を${earlier ? "前" : "後ろ"}へ`}
                                disabled={
                                  column.canMove === false ||
                                  (earlier
                                    ? index <= firstMovable
                                    : index >= lastMovable)
                                }
                                onClick={() => {
                                  onMove(column.id, direction);
                                  restoreFocus(
                                    `${fieldId}-${side}`,
                                    `${fieldId}-${earlier ? "after" : "before"}`,
                                    `${fieldId}-visible`,
                                    `${fieldId}-fixed`,
                                    `${id}-advanced`,
                                  );
                                }}
                              >
                                {earlier ? <ArrowUpIcon /> : <ArrowDownIcon />}
                              </Button>
                            );
                          })}
                        </>
                      )}
                    </div>
                  );
                })}
              </fieldset>
            ))}
        <Button type="button" variant="ghost" size="sm" onClick={reset}>
          初期設定に戻す
        </Button>
      </PopoverContent>
    </Popover>
  );
}

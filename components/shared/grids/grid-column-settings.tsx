"use client";

import { Columns3Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";

export type GridColumnOption<Id extends string> = {
  id: Id;
  label: string;
  width: number;
  visible: boolean;
  required?: boolean;
};

export function GridColumnSettings<Id extends string>({
  columns,
  onVisibility,
  onWidth,
  reset,
}: {
  columns: GridColumnOption<Id>[];
  onVisibility: (id: Id, visible: boolean) => void;
  onWidth: (id: Id, width: number) => void;
  reset: () => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Columns3Icon data-icon="inline-start" /> 表示列
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="grid max-h-[60dvh] w-72 max-w-[calc(100vw-1.5rem)] gap-2 overflow-y-auto"
      >
        <PopoverTitle>表示列と幅</PopoverTitle>
        {columns.map((item) => (
          <div
            key={item.id}
            className="grid grid-cols-[1fr_5rem] items-center gap-2"
          >
            <label className="flex min-w-0 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={item.visible}
                disabled={item.required}
                onChange={(event) =>
                  onVisibility(item.id, event.target.checked)
                }
              />
              <span className="truncate" title={item.label}>
                {item.label}
              </span>
            </label>
            <Input
              type="number"
              step={1}
              min={72}
              max={640}
              className="h-7 text-xs"
              aria-label={`${item.label}の幅`}
              key={item.width}
              disabled={!item.visible}
              defaultValue={item.width}
              onBlur={(event) => {
                const next = event.currentTarget.valueAsNumber;
                if (!Number.isFinite(next))
                  event.currentTarget.value = String(item.width);
                else onWidth(item.id, clampGridColumnWidth(next));
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          </div>
        ))}
        <Button size="sm" variant="ghost" onClick={reset}>
          初期表示に戻す
        </Button>
      </PopoverContent>
    </Popover>
  );
}

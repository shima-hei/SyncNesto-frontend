"use client";

import { ArrowDownIcon, ArrowUpIcon, Columns3Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  defaultScreenColumns,
  screenColumns,
  screenColumnWidth,
  type ScreenColumn as Column,
} from "../../lib/screen-list-columns";

export function ScreenColumnSettings({
  settings,
  fixed,
  onChange,
  onChangeVisibility,
}: {
  settings: typeof defaultScreenColumns;
  fixed: Column[];
  onChange: (settings: typeof defaultScreenColumns) => void;
  onChangeVisibility: (settings: typeof defaultScreenColumns) => void;
}) {
  const moveColumn = (id: Column, step: number) => {
    const order = [...settings.order];
    const index = order.indexOf(id);
    const adjacent = index + step;
    if (adjacent < 0 || adjacent === order.length) return;
    [order[index], order[adjacent]] = [order[adjacent], order[index]];
    onChange({ ...settings, order });
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">
          <Columns3Icon /> 列設定
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-[min(30rem,75dvh)] w-[min(22rem,90vw)] overflow-auto p-3"
      >
        <h3 className="text-sm font-semibold">列設定</h3>
        <p className="py-1 text-xs text-muted-foreground">
          列の表示・順序・幅・固定を設定できます。
        </p>
        {settings.fixed.some((id) => !fixed.includes(id)) && (
          <p className="py-1 text-xs text-muted-foreground">
            表示幅に合わせて固定を一時解除しています。
          </p>
        )}
        <div className="divide-y">
          {settings.order.map((id, index) => {
            const label = screenColumns[id].label;
            const width = settings.widths[id] ?? screenColumns[id].width;
            const required = id === "id" || id === "title";
            return (
              <div key={id} className="flex items-center gap-1 py-1 text-xs">
                <label
                  className="flex min-w-0 flex-1 items-center gap-1"
                  title={label}
                >
                  <input
                    type="checkbox"
                    checked={!settings.hidden.includes(id)}
                    disabled={required}
                    onChange={(event) =>
                      onChangeVisibility({
                        ...settings,
                        hidden: event.target.checked
                          ? settings.hidden.filter((item) => item !== id)
                          : [...settings.hidden, id],
                      })
                    }
                  />
                  <span className="truncate">{label}</span>
                </label>
                {required && (
                  <label className="flex shrink-0 items-center gap-0.5">
                    <input
                      type="checkbox"
                      checked={settings.fixed.includes(id)}
                      aria-label={`${label}を固定`}
                      onChange={(event) =>
                        onChange({
                          ...settings,
                          fixed: event.target.checked
                            ? [...settings.fixed, id]
                            : settings.fixed.filter((item) => item !== id),
                        })
                      }
                    />
                    固定
                  </label>
                )}
                <Input
                  key={`${id}:${width}`}
                  type="number"
                  min={72}
                  max={640}
                  step={8}
                  defaultValue={width}
                  aria-label={`${label}の幅`}
                  className="h-7 w-[3.65rem] px-1 text-xs"
                  onBlur={(event) => {
                    const value = event.target.valueAsNumber;
                    if (!Number.isFinite(value))
                      event.target.value = String(width);
                    else if (value !== width)
                      onChange({
                        ...settings,
                        widths: {
                          ...settings.widths,
                          [id]: screenColumnWidth(value),
                        },
                      });
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                  }}
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="size-6"
                  aria-label={`${label}を前へ`}
                  disabled={index === 0}
                  onClick={() => moveColumn(id, -1)}
                >
                  <ArrowUpIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="size-6"
                  aria-label={`${label}を後ろへ`}
                  disabled={index === settings.order.length - 1}
                  onClick={() => moveColumn(id, 1)}
                >
                  <ArrowDownIcon />
                </Button>
              </div>
            );
          })}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onChangeVisibility(defaultScreenColumns)}
        >
          初期設定に戻す
        </Button>
      </PopoverContent>
    </Popover>
  );
}

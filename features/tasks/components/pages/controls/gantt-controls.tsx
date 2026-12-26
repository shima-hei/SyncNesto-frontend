"use client";

import type { ReactNode } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ListFilterIcon,
  SearchIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { GanttResponse, MilestoneRead } from "@/lib/api/generated/model";

import { GANTT_DISPLAY_OPTIONS } from "../../../constants/task-view-options";
import { exportGanttCsv, exportGanttPdf } from "../../../lib/gantt-export";
import {
  getCurrentGanttRange,
  getTodayGanttRange,
  moveGanttRange,
} from "../../../lib/gantt-range-controls";

export function GanttControls({
  canUpdate,
  startDate,
  endDate,
  customRange,
  displayUnit,
  search,
  gantt,
  milestones,
  filterFields,
  actions,
  onRangeChange,
  onDisplayUnitChange,
  onSearchChange,
  onOpenMilestoneList,
  onOpenMilestoneCreate,
  filterCount = 0,
}: {
  canUpdate: boolean;
  startDate: string;
  endDate: string;
  customRange: boolean;
  displayUnit: string;
  search: string;
  gantt: GanttResponse | null;
  milestones: MilestoneRead[];
  filterFields: ReactNode;
  actions: ReactNode;
  onRangeChange: (
    range: { startDate: string; endDate: string },
    customRange?: boolean,
  ) => void;
  onDisplayUnitChange: (value: string) => void;
  onSearchChange: (value: string) => void;
  onOpenMilestoneList: () => void;
  onOpenMilestoneCreate: () => void;
  filterCount?: number;
}) {
  const move = (direction: -1 | 1) => {
    const range = getCurrentGanttRange(startDate, endDate, displayUnit);
    onRangeChange(moveGanttRange(range, displayUnit, direction), customRange);
  };

  const periodNavigation = (
    <div
      className="flex shrink-0 items-center gap-0.5"
      role="group"
      aria-label="表示期間"
    >
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label="前の期間"
        onClick={() => move(-1)}
      >
        <ChevronLeftIcon />
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => onRangeChange(getTodayGanttRange(displayUnit))}
      >
        今日
      </Button>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label="次の期間"
        onClick={() => move(1)}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  );
  const zoom = (
    <select
      aria-label="表示単位"
      className="h-8 rounded-md border border-input bg-background px-2 text-sm"
      value={displayUnit}
      onChange={(event) => onDisplayUnitChange(event.target.value)}
    >
      {GANTT_DISPLAY_OPTIONS.map(({ value, label }) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  );

  return (
    <section
      aria-label="ガントの表示設定"
      className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 @max-[15rem]/main:basis-full"
    >
      <div className="hidden max-w-full shrink-0 flex-wrap items-center gap-1.5 sm:flex">
        {periodNavigation}
        {zoom}
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="shrink-0 sm:hidden"
        onClick={() => onRangeChange(getTodayGanttRange(displayUnit))}
      >
        今日
      </Button>
      <div className="relative min-w-16 flex-1 sm:@max-[15rem]/main:basis-full">
        <SearchIcon
          aria-hidden
          className="pointer-events-none absolute top-2 left-2 size-4 text-muted-foreground"
        />
        <Input
          type="search"
          aria-label="タスクを検索"
          placeholder="タスク名・ID・担当者"
          className="h-8 pl-8"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </div>
      {actions}
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={
              filterCount ? `フィルター ${filterCount}件が適用中` : "フィルター"
            }
          >
            <ListFilterIcon data-icon="inline-start" />
            <span className="hidden sm:@min-[38rem]/main:inline">
              フィルター
            </span>
            {filterCount ? (
              <span className="text-xs tabular-nums">{filterCount}</span>
            ) : null}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="max-h-[min(75dvh,36rem)] w-[min(34rem,calc(100vw-1.5rem))] space-y-3 overflow-y-auto"
          aria-label="ガントのフィルターと期間"
        >
          <div className="flex flex-wrap items-center gap-1.5 sm:hidden">
            {periodNavigation}
            {zoom}
          </div>
          {filterFields}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="gantt-start-date">表示開始日</Label>
              <Input
                id="gantt-start-date"
                type="date"
                value={startDate}
                onChange={(event) =>
                  onRangeChange(
                    { startDate: event.target.value, endDate },
                    true,
                  )
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="gantt-end-date">表示終了日</Label>
              <Input
                id="gantt-end-date"
                type="date"
                value={endDate}
                onChange={(event) =>
                  onRangeChange(
                    { startDate, endDate: event.target.value },
                    true,
                  )
                }
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2 [&>button]:h-auto [&>button]:min-h-7 [&>button]:max-w-full [&>button]:whitespace-normal">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onRangeChange({ startDate: "", endDate: "" })}
            >
              期間をクリア
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!milestones.length}
              onClick={onOpenMilestoneList}
            >
              マイルストーン一覧
            </Button>
            {canUpdate ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onOpenMilestoneCreate}
              >
                マイルストーン追加
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!gantt}
              onClick={() => gantt && exportGanttCsv(gantt)}
            >
              CSV出力
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!gantt}
              onClick={() => {
                if (gantt && !exportGanttPdf(gantt, displayUnit))
                  toast.error(
                    "印刷画面を開けませんでした。ポップアップの許可を確認してください。",
                  );
              }}
            >
              PDF出力
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </section>
  );
}

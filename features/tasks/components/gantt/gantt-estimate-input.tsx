"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import type { TaskRead } from "@/lib/api/generated/model";
import { useGetTaskEstimateTasksTaskIdEstimateGet } from "@/lib/api/generated/task-estimates/task-estimates";
import {
  sheetFields,
  sheetLabels,
  type SheetMethod,
  type SheetValues,
} from "../../lib/estimate-worksheet";
import { EstimateForm } from "../sections/task-estimate-panel";

export function GanttEstimateInput({
  task,
  method,
  values,
}: {
  task: TaskRead;
  method: SheetMethod;
  values?: SheetValues;
}) {
  const [open, setOpen] = useState(false);
  const formArea = useRef<HTMLDivElement>(null);
  const fields = sheetFields[method];
  const estimate = useGetTaskEstimateTasksTaskIdEstimateGet(
    task.id,
    { page: 1 },
    {
      query: { enabled: open, retry: false },
    },
  );
  const changeOpen = (next: boolean) => {
    if (
      !next &&
      formArea.current?.querySelector('[data-effort-pending="true"]')
    )
      return;
    if (
      !next &&
      formArea.current?.querySelector('[data-effort-dirty="true"]') &&
      !window.confirm("見積の未保存の入力を破棄しますか？")
    )
      return;
    setOpen(next);
  };
  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="grid h-7 w-full min-w-0 flex-1 border-0 items-center justify-stretch gap-1 rounded-sm px-0 text-left text-xs tabular-nums"
          style={{
            gridTemplateColumns: `repeat(${fields.length},minmax(0,1fr))`,
          }}
          aria-label={`${task.task_code}の見積入力を編集`}
        >
          {fields.map((field) => (
            <span
              key={field}
              title={`${sheetLabels[field]} ${values?.[field] ?? "未入力"}`}
              className="truncate border-r px-0.5"
            >
              {values?.[field] || "—"}
            </span>
          ))}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        ref={formArea}
        className="max-h-[65dvh] w-[min(26rem,calc(100vw-2rem))] space-y-2 overflow-auto"
      >
        <PopoverTitle>{task.task_code} の標準見積</PopoverTitle>
        {estimate.error && (
          <DataLoadError
            resourceName="見積入力"
            onRetry={() => void estimate.refetch()}
          />
        )}
        {estimate.isPending && (
          <span role="status" className="text-sm">
            見積を取得しています…
          </span>
        )}
        {estimate.data && (
          <EstimateForm
            projectId={task.project_id}
            taskId={task.id}
            detail={estimate.data}
            initialMethod={method}
            lockMethod
            refresh={async () => (await estimate.refetch()).data}
            onSaved={() => setOpen(false)}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

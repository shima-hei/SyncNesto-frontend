"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { TaskRead } from "@/lib/api/generated/model";
import { pasteGanttPlans } from "../../lib/gantt-paste";
import { TaskUserSelectField } from "../forms/task-user-select-field";

export function GanttBulkPlanning({
  projectId,
  tasks,
  disabled,
  onPreview,
}: {
  projectId: number;
  tasks: TaskRead[];
  disabled: boolean;
  onPreview: (preview: ReturnType<typeof pasteGanttPlans>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [field, setField] = useState<"start" | "end" | "assignee">("assignee");
  const [value, setValue] = useState("");
  const [clear, setClear] = useState(false);
  const [error, setError] = useState("");
  const titles = { assignee: "担当", start: "開始日", end: "終了予定日" };
  const preview = () => {
    try {
      const rowIds = tasks.map(({ id }) => id);
      const byId = new Map(tasks.map((task) => [task.id, task]));
      const result = pasteGanttPlans({
        text: clear ? '""' : value,
        rows: rowIds,
        columns: [field],
        origin: { id: rowIds[0], column: field },
        range: {
          anchor: { id: rowIds[0], column: field },
          end: { id: rowIds.at(-1)!, column: field },
        },
        getTask: (id) => byId.get(id),
        allowEstimate: () => false,
        assigneeId: (raw) => Number(raw) || undefined,
      });
      if (!result.rows.length) {
        setError("変更する値がありません。");
        return;
      }
      onPreview(result);
      setOpen(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "入力内容をご確認ください。",
      );
    }
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || !tasks.length || tasks.length > 100}
        >
          担当・予定を一括変更
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="space-y-3">
        <PopoverTitle>{tasks.length}行の計画を変更</PopoverTitle>
        <label className="grid gap-1 text-xs">
          変更する項目
          <select
            className="h-8 rounded-md border bg-background px-2"
            value={field}
            onChange={(event) => {
              setField(event.target.value as typeof field);
              setValue("");
              setClear(false);
            }}
          >
            {Object.entries(titles).map(([key, title]) => (
              <option key={key} value={key}>
                {title}
              </option>
            ))}
          </select>
        </label>
        {field === "assignee" ? (
          <TaskUserSelectField
            projectId={projectId}
            label="担当者"
            value={value}
            onChange={setValue}
            disabled={clear}
          />
        ) : (
          <Input
            aria-label={titles[field]}
            type="date"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            disabled={clear}
          />
        )}
        <label className="flex items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={clear}
            onChange={(event) => setClear(event.target.checked)}
          />{" "}
          値を解除
        </label>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <Button
          type="button"
          size="sm"
          disabled={!clear && !value}
          onClick={preview}
        >
          変更内容を確認
        </Button>
      </PopoverContent>
    </Popover>
  );
}

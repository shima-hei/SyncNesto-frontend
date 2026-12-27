"use client";

import { useId, useState, type ReactNode } from "react";
import { GridBulkBar } from "@/components/shared/grids/grid-bulk-bar";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { TASK_STATUS_OPTIONS } from "../../../constants/task-options";
import { NO_BULK_STATUS_CHANGE } from "../../../constants/task-view-options";
import type { TaskBulkUpdateValues } from "../../../hooks/use-bulk-update-tasks";
import { TaskUserSelectField } from "../../forms/task-user-select-field";

const actions = [
  { key: "status", label: "状態" },
  { key: "assignee", label: "担当者" },
  { key: "due", label: "期限" },
  { key: "all", label: "その他" },
] as const;
type Action = (typeof actions)[number]["key"];

export function TaskBulkActions({
  projectId,
  selectedCount,
  selectionCleared,
  eligibleCount,
  requiresReturnReason,
  isPending,
  onApply,
  onClearSelection,
  copyAction,
  feedback,
  actionKinds,
  onOpenAction,
  hideIdle,
}: {
  projectId: number;
  selectedCount: number;
  selectionCleared: boolean;
  eligibleCount: number;
  requiresReturnReason: boolean;
  isPending: boolean;
  onApply: (values: TaskBulkUpdateValues) => Promise<boolean>;
  onClearSelection: () => void;
  copyAction?: ReactNode;
  feedback?: ReactNode;
  actionKinds?: readonly Action[];
  onOpenAction?: () => void;
  hideIdle?: boolean;
}) {
  const fieldId = useId();
  const [active, setActive] = useState<Action>();
  const [values, setValues] = useState<TaskBulkUpdateValues>({});
  if (selectedCount === 0 && active) {
    setActive(undefined);
    setValues({});
  }
  const needsReason = requiresReturnReason && values.status === "returned";
  const hasChanges = Boolean(
    values.status || values.assigneeId || values.dueDate,
  );
  const mayApply =
    eligibleCount > 0 &&
    hasChanges &&
    (!needsReason || Boolean(values.changeReason?.trim()));

  return (
    <GridBulkBar
      count={selectedCount}
      hideIdle={hideIdle}
      idle={
        selectionCleared
          ? "表示条件が変わったため行の選択を解除しました"
          : undefined
      }
      label="選択したタスクの一括更新"
      afterActions={feedback}
    >
      {actions
        .filter(({ key }) => !actionKinds || actionKinds.includes(key))
        .map(({ key, label }) => (
          <Popover
            key={key}
            open={active === key && selectedCount > 0}
            onOpenChange={(open) => {
              if (isPending) return;
              if (open) onOpenAction?.();
              setActive(open ? key : undefined);
              setValues({});
            }}
          >
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isPending || eligibleCount === 0}
              >
                {label}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              aria-labelledby={fieldId + "-title"}
              className="grid max-h-[65dvh] w-80 max-w-[calc(100vw-2rem)] gap-3 overflow-y-auto"
              onEscapeKeyDown={(event) => {
                if (isPending) event.preventDefault();
              }}
              onInteractOutside={(event) => {
                if (isPending) event.preventDefault();
              }}
            >
              <PopoverTitle id={fieldId + "-title"}>
                {eligibleCount}件のタスクを一括変更
              </PopoverTitle>
              {(key === "status" || key === "all") && (
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor={fieldId + "-status"}>ステータス</Label>
                  <Select
                    value={values.status || NO_BULK_STATUS_CHANGE}
                    disabled={isPending}
                    onValueChange={(value) =>
                      setValues((current) => ({
                        ...current,
                        status:
                          value === NO_BULK_STATUS_CHANGE ? undefined : value,
                        changeReason:
                          value === "returned"
                            ? current.changeReason
                            : undefined,
                      }))
                    }
                  >
                    <SelectTrigger id={fieldId + "-status"} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value={NO_BULK_STATUS_CHANGE}>
                          変更しない
                        </SelectItem>
                        {TASK_STATUS_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              )}
              {needsReason && (
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor={fieldId + "-reason"}>
                    差し戻し理由（必須）
                  </Label>
                  <Textarea
                    id={fieldId + "-reason"}
                    required
                    disabled={isPending}
                    value={values.changeReason ?? ""}
                    onChange={(event) =>
                      setValues({ ...values, changeReason: event.target.value })
                    }
                  />
                </div>
              )}
              {(key === "assignee" || key === "all") && (
                <TaskUserSelectField
                  projectId={projectId}
                  label="担当者"
                  value={values.assigneeId ?? ""}
                  placeholder="変更しない"
                  disabled={isPending}
                  onChange={(assigneeId) =>
                    setValues({ ...values, assigneeId })
                  }
                />
              )}
              {(key === "due" || key === "all") && (
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor={fieldId + "-due"}>終了予定日</Label>
                  <Input
                    id={fieldId + "-due"}
                    type="date"
                    disabled={isPending}
                    value={values.dueDate ?? ""}
                    onChange={(event) =>
                      setValues({ ...values, dueDate: event.target.value })
                    }
                  />
                </div>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  onClick={() => {
                    setActive(undefined);
                    setValues({});
                  }}
                >
                  キャンセル
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!mayApply || isPending}
                  onClick={async () => {
                    if (await onApply(values)) {
                      setActive(undefined);
                      setValues({});
                    }
                  }}
                >
                  一括更新
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        ))}
      {copyAction}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={isPending}
        onClick={onClearSelection}
      >
        選択解除
      </Button>
    </GridBulkBar>
  );
}

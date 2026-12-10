"use client";

import { useState } from "react";
import {
  UserAvatar,
  UserDisplay,
} from "@/components/shared/display/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { AssigneeChoices } from "@/components/shared/forms/assignee-choices";
import { useProjectMemberUsers } from "@/features/projects";
import type { TaskRead } from "@/lib/api/generated/model";
import {
  displayedPlanningValues,
  type TaskPlanningController,
} from "../../hooks/use-task-planning";

function Choices({
  projectId,
  clear,
  choose,
}: {
  projectId: number;
  clear: boolean;
  choose: (value: string) => void;
}) {
  const [search, setSearch] = useState("");
  const { users, isLoading, error } = useProjectMemberUsers(projectId, {
    q: search.trim() || undefined,
    limit: 30,
  });
  return (
    <AssigneeChoices
      users={users}
      clear={clear}
      search={search}
      onSearch={setSearch}
      status={
        error
          ? "担当者を取得できませんでした。"
          : isLoading
            ? "取得中…"
            : undefined
      }
      onSelect={(value) => choose(value === null ? "" : String(value))}
    />
  );
}

export function PlanningAssigneeCell({
  task,
  planning,
  editable,
  name,
  avatarUrl,
  compact = false,
  displayEmptyAsDash = false,
}: {
  task: TaskRead;
  planning: TaskPlanningController;
  editable: boolean;
  name: string;
  avatarUrl?: string | null;
  compact?: boolean;
  displayEmptyAsDash?: boolean;
}) {
  const [snapshot, setSnapshot] = useState<TaskRead | null>(null);
  const [pending, setPending] = useState(false);
  const assigned = displayedPlanningValues(
    planning.rows[task.id],
    task,
  ).assigneeId;
  const label = assigned ? name || "担当者情報なし" : "未割り当て";
  const content =
    !assigned && displayEmptyAsDash ? (
      <span title={label} className="text-muted-foreground">
        —
      </span>
    ) : compact ? (
      <UserAvatar
        size="sm"
        name={assigned ? name : undefined}
        src={assigned ? avatarUrl : undefined}
        decorative
      />
    ) : (
      <UserDisplay
        name={assigned ? name : undefined}
        src={assigned ? avatarUrl : undefined}
        emptyLabel={label}
        truncate
      />
    );
  if (!editable)
    return (
      <span
        title={compact ? label : undefined}
        className="inline-flex min-w-0 items-center gap-1"
      >
        {content}
        {compact && <span className="sr-only">{label}</span>}
      </span>
    );
  return (
    <Popover
      open={Boolean(snapshot)}
      onOpenChange={(open) => setSnapshot(open ? task : null)}
    >
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          data-cell="assignee_id"
          disabled={
            pending ||
            Boolean(planning.pendingDraft) ||
            ["unknown", "conflict"].includes(
              planning.rows[task.id]?.status ?? "",
            )
          }
          aria-busy={pending}
          data-effort-pending={pending}
          title={label}
          aria-label={task.task_code + "の担当者 " + label}
          className={
            compact ? "size-8 p-0" : "h-7 max-w-full justify-start gap-1 px-1"
          }
        >
          {content}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-60 p-0"
        aria-label="担当者を選択"
      >
        {snapshot && (
          <Choices
            projectId={task.project_id}
            clear={Boolean(assigned)}
            choose={async (value) => {
              setSnapshot(null);
              if (value === String(assigned ?? "")) return;
              setPending(true);
              try {
                await planning.commit(snapshot, { assigneeId: value });
              } finally {
                setPending(false);
              }
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

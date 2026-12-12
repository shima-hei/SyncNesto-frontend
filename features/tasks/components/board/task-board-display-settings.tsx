"use client";

import { useId } from "react";
import { Settings2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useProjectViewPreference } from "@/hooks/use-project-view-preference";

const fields = [
  { id: "tags", label: "タグ" },
  { id: "parent", label: "親タスク" },
  { id: "progress", label: "進捗" },
  { id: "start", label: "開始予定日" },
] as const;
const defaults = "tags";
type Field = (typeof fields)[number]["id"];
export type TaskBoardDisplayFields = ReadonlySet<Field>;

export function useTaskBoardDisplaySettings(projectId: number) {
  const [stored, save] = useProjectViewPreference<string>(
    projectId,
    "task-board-card-fields",
    defaults,
    true,
  );
  const savedFields = stored.split(",");
  return {
    visible: new Set(
      fields.map(({ id }) => id).filter((id) => savedFields.includes(id)),
    ),
    setVisibility: (id: Field, visible: boolean) =>
      save((current) => {
        const values = new Set(current.split(","));
        if (visible) values.add(id);
        else values.delete(id);
        return fields
          .map((field) => field.id)
          .filter((field) => values.has(field))
          .join(",");
      }),
    reset: () => save(defaults),
  };
}

export function TaskBoardDisplaySettings({
  visible,
  setVisibility,
  reset,
}: ReturnType<typeof useTaskBoardDisplaySettings>) {
  const titleId = useId();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Settings2Icon data-icon="inline-start" /> カード表示
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-labelledby={titleId}
        className="grid w-56 max-w-[calc(100vw-1.5rem)] gap-2"
      >
        <PopoverTitle id={titleId}>カードの表示項目</PopoverTitle>
        {fields.map(({ id, label }) => (
          <label key={id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={visible.has(id)}
              onChange={(event) => setVisibility(id, event.target.checked)}
            />
            {label}
          </label>
        ))}
        <Button type="button" size="sm" variant="ghost" onClick={reset}>
          初期表示に戻す
        </Button>
      </PopoverContent>
    </Popover>
  );
}

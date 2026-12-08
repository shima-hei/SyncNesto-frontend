"use client";

import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import {
  ganttEffortText,
  parseGanttEffort,
  type GanttEffortUnit,
} from "../../lib/gantt-display";

export function GanttEffortInput({
  minutes,
  unit,
  onChange,
  ...props
}: Omit<ComponentProps<"input">, "value" | "onChange" | "inputMode"> & {
  minutes: string;
  unit: GanttEffortUnit;
  onChange: (minutes: string) => void;
}) {
  const [input, setInput] = useState<{
    text: string;
    minutes: string;
    unit: GanttEffortUnit;
  }>();
  const text =
    input?.unit === unit && input.minutes === minutes
      ? input.text
      : ganttEffortText(minutes, unit);
  return (
    <Input
      {...props}
      inputMode={unit === "hours" ? "decimal" : "numeric"}
      value={text}
      onChange={(event) => {
        const text = event.target.value;
        const parsed = parseGanttEffort(text, unit);
        const next = text.trim()
          ? parsed === null
            ? `工数:${text}`
            : String(parsed)
          : "";
        setInput({ text, minutes: next, unit });
        onChange(next);
      }}
    />
  );
}

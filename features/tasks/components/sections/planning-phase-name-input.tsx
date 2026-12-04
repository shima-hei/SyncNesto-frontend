"use client";

import { useRef } from "react";
import type { PhaseRead } from "@/lib/api/generated/model";
import { readPlanningPhases } from "../../hooks/use-planning-phases";
import {
  PlanningCellInput,
  type CellExit,
} from "../shared/planning-cell-input";

export function PlanningPhaseNameInput({
  projectId,
  phase,
  existingIds,
  onSave,
  onConfirmed,
  onExit,
  onTab,
}: {
  projectId: number;
  phase: PhaseRead | null;
  existingIds: readonly number[];
  onSave: (name: string, baseline: PhaseRead | null) => Promise<void>;
  onConfirmed: (phase: PhaseRead, creating: boolean) => Promise<void>;
  onExit: (exit: CellExit) => void;
  onTab: (backwards: boolean) => boolean;
}) {
  const baseline = useRef(phase);
  const initialIds = useRef(existingIds);
  return (
    <PlanningCellInput
      label="工程名"
      initial={phase?.name ?? ""}
      required
      maxLength={100}
      onTab={onTab}
      onExit={onExit}
      onSave={(name) => onSave(name, baseline.current)}
      onReconcile={async (name) => {
        const phases = await readPlanningPhases(projectId);
        const original = baseline.current;
        if (!original) {
          const created = phases.find(
            (item) =>
              item.name === name && !initialIds.current.includes(item.id),
          );
          if (created) await onConfirmed(created, true);
          return { saved: Boolean(created) };
        }
        const latest = phases.find((item) => item.id === original.id);
        if (!latest || latest.version < original.version)
          throw new Error("工程を確認できませんでした。");
        baseline.current = latest;
        if (latest.name === name) {
          await onConfirmed(latest, false);
          return { saved: true };
        }
        return { saved: false, current: latest.name };
      }}
    />
  );
}

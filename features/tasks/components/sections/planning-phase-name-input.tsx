"use client";

import { useRef } from "react";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import type { PhaseRead } from "@/lib/api/generated/model";
import { isVersionConflictError } from "@/lib/api/conflict";
import { readPlanningPhases } from "../../hooks/use-planning-phases";
import {
  storePhaseNameSave,
  type PhaseNameSave,
} from "../../lib/phase-name-save";
import {
  PlanningCellInput,
  type CellExit,
} from "../shared/planning-cell-input";

export function PlanningPhaseNameInput({
  projectId,
  phase,
  existingIds,
  storageKey,
  restoredSave,
  onSave,
  onConfirmed,
  onExit,
  onTab,
}: {
  projectId: number;
  phase: PhaseRead | null;
  existingIds: readonly number[];
  storageKey?: string;
  restoredSave?: PhaseNameSave;
  onSave: (name: string, baseline: PhaseRead | null) => Promise<void>;
  onConfirmed: (phase: PhaseRead, creating: boolean) => Promise<void>;
  onExit: (exit: CellExit) => void;
  onTab: (backwards: boolean) => boolean;
}) {
  const baseline = useRef(phase);
  const initialIds = useRef(existingIds);
  const attempt = useRef(restoredSave);

  function clearSave(save: PhaseNameSave) {
    storePhaseNameSave(storageKey, save, true);
    if (attempt.current === save) attempt.current = undefined;
  }

  return (
    <PlanningCellInput
      label="工程名"
      initial={phase?.name ?? ""}
      restoredValue={restoredSave?.name}
      required
      maxLength={100}
      onTab={onTab}
      onExit={(how) => {
        if (attempt.current) clearSave(attempt.current);
        onExit(how);
      }}
      onSave={async (name) => {
        const original = baseline.current;
        const save = original
          ? { phaseId: original.id, version: original.version, name }
          : { phaseId: null, existingIds: initialIds.current, name };
        attempt.current = save;
        storePhaseNameSave(storageKey, save);
        try {
          await onSave(name, original);
          clearSave(save);
        } catch (error) {
          if (
            mutationFailure(error) !== "unknown" &&
            !isVersionConflictError(error)
          )
            clearSave(save);
          throw error;
        }
      }}
      onReconcile={async (name) => {
        const save = attempt.current;
        if (!save) throw new Error("工程を確認できませんでした。");
        const phases = await readPlanningPhases(projectId);
        if (save.phaseId === null) {
          const created = phases.find(
            (item) => item.name === name && !save.existingIds.includes(item.id),
          );
          if (created) await onConfirmed(created, true);
          else initialIds.current = phases.map(({ id }) => id);
          return { saved: Boolean(created) };
        }
        const latest = phases.find((item) => item.id === save.phaseId);
        if (!latest || latest.version < save.version)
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

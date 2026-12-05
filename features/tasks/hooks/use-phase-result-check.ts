import { useRef, useState } from "react";
import type { PhaseRead } from "@/lib/api/generated/model";
import { readPlanningPhases } from "./use-planning-phases";

export function usePhaseResultCheck(projectId: number) {
  const lock = useRef(false);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);

  async function checkAll(
    reconcile: (phases: PhaseRead[]) => Promise<void> | void,
  ) {
    if (lock.current) return;
    lock.current = true;
    setChecking(true);
    setFailed(false);
    try {
      await reconcile(await readPlanningPhases(projectId));
    } catch {
      setFailed(true);
    } finally {
      lock.current = false;
      setChecking(false);
    }
  }

  async function check(
    phaseId: number,
    reconcile: (latest: PhaseRead) => Promise<void> | void,
  ) {
    return checkAll((phases) => {
      const latest = phases.find(({ id }) => id === phaseId);
      if (!latest) throw new Error("工程が見つかりません。");
      return reconcile(latest);
    });
  }

  return { check, checkAll, checking, failed };
}

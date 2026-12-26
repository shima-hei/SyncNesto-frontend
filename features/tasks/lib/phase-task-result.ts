import type { PhaseTransfer, TaskRead } from "@/lib/api/generated/model";

export function isPhaseTransfer(value: unknown): value is PhaseTransfer {
  if (
    !value ||
    typeof value !== "object" ||
    !("tasks" in value) ||
    !Array.isArray(value.tasks) ||
    !value.tasks.length ||
    value.tasks.length > 100 ||
    !("destination" in value)
  )
    return false;
  const { destination, tasks } = value;
  if (
    !destination ||
    typeof destination !== "object" ||
    !("kind" in destination)
  )
    return false;
  return (
    (destination.kind === "phase"
      ? "phase_id" in destination &&
        Number.isSafeInteger(destination.phase_id) &&
        Number(destination.phase_id) > 0
      : (destination.kind === "unclassified" ||
          destination.kind === "shared") &&
        (!("phase_id" in destination) || destination.phase_id == null)) &&
    tasks.every(
      (task) =>
        task &&
        Number.isSafeInteger(task.id) &&
        task.id > 0 &&
        Number.isSafeInteger(task.version) &&
        task.version > 0,
    ) &&
    new Set(tasks.map((task) => task.id)).size === tasks.length
  );
}

export function phaseTaskResult(
  projectId: number,
  { tasks, destination }: PhaseTransfer,
  latest: readonly TaskRead[],
) {
  if (
    tasks.length !== latest.length ||
    latest.some(
      (row, i) => row.project_id !== projectId || row.id !== tasks[i].id,
    )
  ) {
    throw new Error("所属変更の確認対象が一致しません。");
  }
  if (
    latest.every(
      (row, i) =>
        row.version === tasks[i].version + 1 &&
        row.phase_scope === destination.kind &&
        (row.phase_id ?? null) === (destination.phase_id ?? null),
    )
  )
    return "matched";
  if (latest.every((row, i) => row.version === tasks[i].version))
    return "unchanged";
  return "changed";
}

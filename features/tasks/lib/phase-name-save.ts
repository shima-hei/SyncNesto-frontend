export type PhaseNameSave =
  | { phaseId: number; name: string; version: number }
  | { phaseId: null; name: string; existingIds: readonly number[] };

function isPhaseNameSave(value: unknown): value is PhaseNameSave {
  if (
    !value ||
    typeof value !== "object" ||
    !("name" in value) ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    value.name.length > 100 ||
    !("phaseId" in value)
  )
    return false;
  return value.phaseId === null
    ? "existingIds" in value &&
        Array.isArray(value.existingIds) &&
        value.existingIds.every(Number.isSafeInteger)
    : Number.isSafeInteger(value.phaseId) &&
        "version" in value &&
        Number.isSafeInteger(value.version);
}

export function readPhaseNameSaves(key: string): PhaseNameSave[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter(isPhaseNameSave) : [];
  } catch {
    return [];
  }
}

export function storePhaseNameSave(
  key: string | undefined,
  save: PhaseNameSave,
  remove = false,
) {
  if (!key) return;
  const saves = readPhaseNameSaves(key).filter(
    (entry) =>
      entry.phaseId !== save.phaseId ||
      (remove && JSON.stringify(entry) !== JSON.stringify(save)),
  );
  if (!remove) saves.push(save);
  try {
    if (saves.length) sessionStorage.setItem(key, JSON.stringify(saves));
    else sessionStorage.removeItem(key);
  } catch {
    // Keep the current editor available when browser storage is unavailable.
  }
}

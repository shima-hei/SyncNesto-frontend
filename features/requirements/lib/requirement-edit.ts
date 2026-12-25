import { getConflictFields } from "@/lib/api/conflict";

type FormValues = Record<string, string | boolean | undefined>;

// Compare mapped PATCH fields. Read values may carry more precision than
// the form control (notably approved_at). Never echo untouched controls.
export function requirementChanges<T extends { version: number }>(
  original: T,
  update: T,
): T {
  const result = { ...update };
  for (const key in result) {
    if (key !== "version" && result[key] === original[key]) delete result[key];
  }
  return result;
}

export const hasRequirementChanges = (update: { version: number }) =>
  Object.keys(update).some((key) => key !== "version");

export type RequirementEditDraft<T extends FormValues> = T & {
  sourceVersion?: number;
  sourceValues?: Partial<T>;
};

// Keep the flat draft readable by existing clients. Only edited fields need
// their original values for a three-way comparison after a reload.
export function requirementDraft<T extends FormValues>(
  original: T,
  values: T,
  sourceVersion?: number,
): RequirementEditDraft<T> {
  if (sourceVersion === undefined) return values;
  const sourceValues: Partial<T> = {};
  for (const key in original) {
    if (values[key] !== original[key]) sourceValues[key] = original[key];
  }
  return { ...values, sourceVersion, sourceValues };
}

export function compareRequirementEdit<T extends FormValues>(
  current: T,
  draft: RequirementEditDraft<T>,
) {
  const { sourceVersion, sourceValues } = draft;
  const hasBase =
    typeof sourceVersion === "number" &&
    Number.isSafeInteger(sourceVersion) &&
    sourceVersion > 0 &&
    sourceValues !== null &&
    typeof sourceValues === "object" &&
    !Array.isArray(sourceValues);
  const local = { ...current };
  const original: Record<string, unknown> = { ...current };

  // Never carry metadata, read-only identifiers or absent fields into a
  // business update. Older drafts cannot tell us who changed a field.
  for (const key in current) {
    if (key === "requirementCode" || typeof draft[key] !== typeof current[key])
      continue;
    if (hasBase && !Object.hasOwn(sourceValues, key)) continue;
    const base = hasBase ? sourceValues[key] : undefined;
    if (base !== draft[key]) {
      original[key] = typeof base === typeof current[key] ? base : undefined;
      local[key] = draft[key];
    }
  }
  return {
    local,
    fields: getConflictFields({ original, local, current }),
  };
}

import { ApiError } from "@/lib/api/error";

// A transient refetch failure must not unmount an editor with unsaved input.
// Never keep displaying a cached record on access denial or removal.
export function transientManagementError(error: unknown) {
  return (
    error instanceof TypeError ||
    (error instanceof ApiError && (error.status === 408 || error.status >= 500))
  );
}

// Only scalar form values participate. An unchanged field must not undo a
// concurrent server change when the form submits the entire record.
export function mergeManagementValues<
  T extends Record<string, string | boolean>,
>(initial: T, local: T, current: T) {
  const merged = { ...local };
  const carried: (keyof T & string)[] = [];
  for (const key in initial) {
    if (local[key] === initial[key] && current[key] !== initial[key]) {
      merged[key] = current[key];
      carried.push(key);
    }
  }
  return { merged, carried };
}

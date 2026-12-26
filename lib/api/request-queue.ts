/** Bound concurrent reads within one workspace without sharing responses. */
export function createRequestQueue(size: number) {
  if (!Number.isInteger(size) || size < 1) throw new RangeError("size");
  let active = 0;
  const waiting = new Set<() => void>();
  return async <Result>(
    signal: AbortSignal,
    request: () => Promise<Result>,
  ) => {
    signal.throwIfAborted();
    if (active < size) active++;
    else {
      await new Promise<void>((resolve, reject) => {
        const start = () => {
          waiting.delete(start);
          signal.removeEventListener("abort", cancel);
          resolve();
        };
        const cancel = () => {
          waiting.delete(start);
          reject(signal.reason);
        };
        waiting.add(start);
        signal.addEventListener("abort", cancel, { once: true });
      });
    }
    try {
      // A queued read can be cancelled between handoff and its continuation.
      signal.throwIfAborted();
      return await request();
    } finally {
      const next = waiting.values().next().value;
      if (next) next();
      else active--;
    }
  };
}

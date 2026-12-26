import type {
  ConditionalDraftWrite,
  DraftRead,
} from "@/lib/api/generated/model";

type DraftInput = Omit<ConditionalDraftWrite, "draft_id" | "version">;

type Failure = "conflict" | "unknown" | "error";
export type DraftSyncState = "idle" | "pending" | "success" | Failure;
export type LocalDraftReason = "different" | "unverified";

type DraftPort = {
  active: () => boolean;
  read: () => Promise<DraftRead | undefined>;
  put: (body: ConditionalDraftWrite) => Promise<DraftRead>;
  remove: (id: number, version: number) => Promise<void>;
  accept: (draft: DraftRead | undefined) => void;
  failure: (error: unknown) => Failure;
  notify: (state: DraftSyncState) => void;
};

// The API may return object properties in a different order. Array order matters.
const comparable = (content: unknown) =>
  JSON.stringify(content, (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((k) => [k, value[k]]),
        )
      : value,
  );

export const sameDraftContent = (left: unknown, right: unknown) =>
  left === right || comparable(left) === comparable(right);

export function createFormDraftSync(port: DraftPort) {
  let tail = Promise.resolve();
  let version: DraftRead | undefined;
  let initialized = false;
  let blocked = false;
  let sequence = 0;

  const start = (base: DraftRead | undefined) => {
    if (!initialized) {
      version = base;
      initialized = true;
    }
  };

  const enqueue = (base: DraftRead | undefined, body: DraftInput | null) => {
    if (blocked || !port.active()) return tail;
    start(base);
    const order = ++sequence;
    const current = () => port.active() && order === sequence;
    const fail = (reason: Failure) => {
      blocked = true;
      if (port.active()) port.notify(reason);
    };

    const run = async () => {
      if (!current() || blocked) return;
      const before = version;
      if (body && before && sameDraftContent(before.content, body.content)) {
        port.notify("success");
        return;
      }
      if (!body && !before) {
        port.notify("idle");
        return;
      }
      port.notify("pending");
      // Fail early on known conflicts. The server checks again at write time.
      if (!body || !before) {
        const latest = await port.read();
        if (!current()) return;
        if (before?.id !== latest?.id || before?.version !== latest?.version) {
          fail("conflict");
          return;
        }
      }
      try {
        if (body)
          version = await port.put({
            ...body,
            draft_id: before?.id ?? null,
            version: before?.version ?? null,
          });
        else if (before) {
          await port.remove(before.id, before.version);
          version = undefined;
        }
      } catch (error) {
        if (!port.active()) return;
        const reason = port.failure(error);
        if (reason !== "unknown") return fail(reason);
        // A lost response may have committed. Never replay the request.
        const latest = await port.read();
        if (!port.active()) return;
        if (
          body
            ? !latest ||
              (before && latest.id !== before.id) ||
              latest.version !== (before?.version ?? 0) + 1 ||
              !sameDraftContent(latest.content, body.content)
            : !!latest
        ) {
          return fail("unknown");
        }
        version = latest;
      }
      if (port.active()) port.accept(version);
      if (current()) port.notify(version ? "success" : "idle");
    };
    tail = tail.then(run).catch((error) => fail(port.failure(error)));
    return tail;
  };
  return { enqueue, start };
}

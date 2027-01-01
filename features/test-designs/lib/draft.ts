import type { Design } from "./design";
import { hasSameDesignDraft } from "./save-result";
import {
  readDemoDraft,
  writeDemoDraft,
  removeDemoDraft,
} from "@/lib/demo/session";

export type DesignDraft = {
  design: Design;
  baseVersion: number;
  savedAt: number;
};
export type PendingDesignSave = Omit<DesignDraft, "savedAt"> & {
  token: string;
};
let queue: Promise<unknown> = Promise.resolve();

function transaction<T>(
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const result = queue
    .catch(() => undefined)
    .then(
      () =>
        new Promise<T>((resolve, reject) => {
          const request = indexedDB.open("syncnesto-test-design-drafts", 1);
          request.onupgradeneeded = () =>
            request.result.createObjectStore("drafts");
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction("drafts", "readwrite");
            const operation = action(tx.objectStore("drafts"));
            tx.oncomplete = () => {
              resolve(operation.result);
              db.close();
            };
            tx.onerror = () => {
              reject(tx.error);
              db.close();
            };
            tx.onabort = () => {
              reject(tx.error);
              db.close();
            };
          };
        }),
    );
  queue = result;
  return result;
}

export const readDraft = (key: string) =>
  key.startsWith("demo:")
    ? Promise.resolve(readDemoDraft<DesignDraft>(key) ?? undefined)
    : transaction<DesignDraft | undefined>((store) => store.get(key));
export const writeDraft = (key: string, draft: DesignDraft) =>
  key.startsWith("demo:")
    ? Promise.resolve(writeDemoDraft(key, draft))
    : transaction((store) => store.put(draft, key));
export const removeDraft = (key: string) =>
  key.startsWith("demo:")
    ? Promise.resolve(removeDemoDraft(key))
    : transaction((store) => store.delete(key));

// 下書き・保存確認・名称変更の予約は、どれも利用者IDで始まる。
const userRange = (userId: number) =>
  IDBKeyRange.bound(`${userId}:`, `${userId}:\uffff`);
export const countUserDrafts = (userId: number) =>
  transaction((store) => store.count(userRange(userId)));
export const removeUserDrafts = (userId: number) =>
  transaction((store) => store.delete(userRange(userId)));

export function removeSavedDraft(key: string, attempt: PendingDesignSave) {
  if (key.startsWith("demo:")) {
    const draft = readDemoDraft<DesignDraft>(key);
    if (draft && hasSameDesignDraft(draft, attempt)) removeDemoDraft(key);
    return Promise.resolve();
  }
  return transaction<DesignDraft | undefined>((store) => {
    const read = store.get(key);
    read.onsuccess = () => {
      const draft: DesignDraft | undefined = read.result;
      if (draft && hasSameDesignDraft(draft, attempt)) store.delete(key);
    };
    return read;
  });
}

const pendingKey = (key: string) => `${key}:pending-save`;

const renameKey = (key: string) => `${key}:pending-rename`;

// 一覧からは本文を取得しない。別の保存と同じトランザクションで予約を確認する。
export type PendingDesignRename = {
  token: string;
  baseVersion: number;
  id: number;
  projectId: number;
  name: string;
};

export async function reserveDesignRename(
  key: string,
  legacy: string | null,
  attempt: PendingDesignRename,
) {
  const slot = renameKey(key);
  if (key.startsWith("demo:")) {
    if (readDemoDraft(key)) return "draft";
    if (readDemoDraft(pendingKey(key)) || readDemoDraft(slot)) return "pending";
    writeDemoDraft(slot, attempt);
    if (readDemoDraft<PendingDesignRename>(slot)?.token !== attempt.token)
      throw new Error("デモの有効期限を確認してください。");
    return;
  }
  let blocked: "draft" | "pending" | undefined;
  await transaction((store) => {
    const draft = store.get(key);
    const old = legacy ? store.get(legacy) : null;
    const pending = store.get(pendingKey(key));
    const rename = store.get(slot);
    rename.onsuccess = () => {
      const design = old?.result?.design;
      if (
        draft.result ||
        (design?.id === attempt.id && design.project_id === attempt.projectId)
      )
        blocked = "draft";
      else if (pending.result || rename.result) blocked = "pending";
      else store.add(attempt, slot);
    };
    return rename;
  });
  return blocked;
}

function editorAttempt(
  current: Design,
  pending?: PendingDesignSave | null,
  rename?: PendingDesignRename | null,
): PendingDesignSave | undefined {
  if (pending) return pending;
  if (!rename) return;
  if (current.id !== rename.id || current.project_id !== rename.projectId)
    throw new Error("名称の照合対象が一致しません。");
  // 照合画面には取得した本文を使用し、名称以外を下書きから復元しない。
  return {
    design: { ...current, name: rename.name },
    token: rename.token,
    baseVersion: rename.baseVersion,
  };
}

export async function readPendingDesignSave(
  key: string,
  current: Design,
  reserve?: PendingDesignSave,
) {
  const slot = pendingKey(key);
  if (key.startsWith("demo:")) {
    const previous = editorAttempt(
      current,
      readDemoDraft(slot),
      readDemoDraft(renameKey(key)),
    );
    if (!previous && reserve) writeDemoDraft(slot, reserve);
    return previous;
  }
  let existing: PendingDesignSave | undefined;
  const rename = await transaction<PendingDesignRename | undefined>((store) => {
    const read = store.get(slot);
    const other = store.get(renameKey(key));
    other.onsuccess = () => {
      existing = read.result;
      if (!existing && !other.result && reserve) store.add(reserve, slot);
    };
    return other;
  });
  return editorAttempt(current, existing, rename);
}

export function reserveDesignSave(key: string, attempt: PendingDesignSave) {
  return readPendingDesignSave(key, attempt.design, attempt);
}

export function releaseDesignSave(key: string, token: string) {
  const slots = [pendingKey(key), renameKey(key)];
  if (key.startsWith("demo:")) {
    for (const slot of slots)
      if (readDemoDraft<{ token: string }>(slot)?.token === token)
        removeDemoDraft(slot);
    return Promise.resolve();
  }
  return transaction((store) => {
    function release(slot: string) {
      const read = store.get(slot);
      read.onsuccess = () => {
        if (read.result?.token === token) store.delete(slot);
      };
      return read;
    }
    release(slots[0]);
    return release(slots[1]);
  });
}

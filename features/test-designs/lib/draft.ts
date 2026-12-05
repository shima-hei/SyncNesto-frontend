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

export const readPendingDesignSave = (key: string) =>
  key.startsWith("demo:")
    ? Promise.resolve(readDemoDraft<PendingDesignSave>(pendingKey(key)))
    : transaction<PendingDesignSave | undefined>((store) =>
        store.get(pendingKey(key)),
      );

export function reserveDesignSave(key: string, attempt: PendingDesignSave) {
  const slot = pendingKey(key);
  if (key.startsWith("demo:")) {
    const existing = readDemoDraft<PendingDesignSave>(slot);
    if (!existing) writeDemoDraft(slot, attempt);
    return Promise.resolve(existing);
  }
  return transaction<PendingDesignSave | undefined>((store) => {
    const read = store.get(slot);
    read.onsuccess = () => {
      if (!read.result) store.add(attempt, slot);
    };
    return read;
  });
}

export function releaseDesignSave(key: string, token: string) {
  const slot = pendingKey(key);
  if (key.startsWith("demo:")) {
    if (readDemoDraft<PendingDesignSave>(slot)?.token === token)
      removeDemoDraft(slot);
    return Promise.resolve();
  }
  return transaction<PendingDesignSave | undefined>((store) => {
    const read = store.get(slot);
    read.onsuccess = () => {
      if (read.result?.token === token) store.delete(slot);
    };
    return read;
  });
}

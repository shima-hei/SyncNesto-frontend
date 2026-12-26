"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useServerFormDraft,
  type ServerDraftOptions,
} from "./use-server-form-draft";
import { getApiTenant } from "@/lib/api/tenant-context";
import type { DraftRead } from "@/lib/api/generated/model";
import {
  readStoredDraft,
  removeStoredDraft,
  type StoredDraft,
  writeStoredDraft,
} from "@/lib/draft/draft-storage";
import { getDraftSession, isCurrentDraftSession } from "@/lib/demo/session";
import {
  sameDraftContent,
  type LocalDraftReason,
} from "@/lib/draft/form-draft-sync";

type UseFormDraftOptions<TValues> = {
  userId: number | null | undefined;
  scope: string;
  values: TValues;
  initialValues: TValues;
  schemaVersion?: number;
  debounceMs?: number;
  serverDraft?: ServerDraftOptions;
  onRestore: (values: TValues) => void;
};

export const useFormDraft = <TValues>({
  userId,
  scope,
  values,
  initialValues,
  schemaVersion = 1,
  debounceMs = 750,
  serverDraft,
  onRestore,
}: UseFormDraftOptions<TValues>) => {
  const [handled, setHandled] = useState<{
    key: string;
    localOnly?: LocalDraftReason;
  }>();
  const handledDraftKey = handled?.key;
  const serializedValues = useMemo(() => JSON.stringify(values), [values]);
  const serializedInitialValues = useMemo(
    () => JSON.stringify(initialValues),
    [initialValues],
  );
  const draftSession = userId ? getDraftSession(userId) : null;
  const tenant = getApiTenant();
  const draftKey = [tenant, draftSession, scope, schemaVersion].join(":");
  const server = useServerFormDraft(
    userId,
    draftSession,
    scope,
    schemaVersion,
    serverDraft,
  );
  const currentServerDraft = server.draft;
  const resourceType = serverDraft?.resourceType;
  const resourceId = serverDraft?.resourceId;
  const projectId = serverDraft?.projectId;
  const timeout = useRef<number | undefined>(undefined);
  const [storageError, setStorageError] = useState(false);
  const pendingDraft = useMemo(() => {
    // Discard needs the server record even when a local copy is available.
    if (!scope || handledDraftKey === draftKey || server.pending) {
      return null;
    }
    return (
      readStoredDraft<TValues>(userId, scope, schemaVersion, draftSession) ??
      toStoredDraft<TValues>(currentServerDraft)
    );
  }, [
    currentServerDraft,
    draftKey,
    draftSession,
    handledDraftKey,
    schemaVersion,
    scope,
    server.pending,
    userId,
  ]);

  // The local copy has no server version. Never use a different draft's
  // version for autosave or deletion, even after the dialog closes.
  const localOnly: LocalDraftReason | undefined =
    handled?.key === draftKey
      ? handled.localOnly
      : server.unverified
        ? "unverified"
        : pendingDraft &&
            currentServerDraft &&
            !sameDraftContent(pendingDraft.values, currentServerDraft.content)
          ? "different"
          : undefined;
  const sync = localOnly ? undefined : server.sync;
  const markHandled = useCallback(() => {
    setHandled((previous) =>
      previous?.key === draftKey ? previous : { key: draftKey, localOnly },
    );
  }, [draftKey, localOnly]);
  const hasChanges = serializedValues !== serializedInitialValues;
  // A reconnect can finish before the first debounced write. Never adopt
  // a server version that arrived after editing began without a baseline.
  if (
    server.unverified &&
    !pendingDraft &&
    hasChanges &&
    handledDraftKey !== draftKey
  )
    setHandled({ key: draftKey, localOnly: "unverified" });
  const writeLocal = useCallback(() => {
    if (
      !userId ||
      !scope ||
      pendingDraft ||
      server.pending ||
      !hasChanges ||
      tenant !== getApiTenant() ||
      !isCurrentDraftSession(userId, draftSession)
    )
      return;
    const snapshot = JSON.parse(serializedValues) as TValues;
    try {
      writeStoredDraft(userId, scope, snapshot, schemaVersion, draftSession);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
    markHandled();
    return snapshot;
  }, [
    markHandled,
    draftSession,
    hasChanges,
    pendingDraft,
    schemaVersion,
    scope,
    serializedValues,
    server.pending,
    tenant,
    userId,
  ]);

  // Preserve the input immediately if a save fails before the debounce ends.
  // The normal timer still owns server draft synchronisation.
  const flushLocalDraft = useCallback(() => {
    if (writeLocal() !== undefined && !sync)
      window.clearTimeout(timeout.current);
  }, [writeLocal, sync]);

  const baseDraft = useEffectEvent(() => currentServerDraft);
  useEffect(() => {
    if (!userId || !scope || pendingDraft || server.pending || !hasChanges)
      return;
    timeout.current = window.setTimeout(() => {
      const snapshot = writeLocal();
      if (snapshot !== undefined && sync && resourceType) {
        void sync.enqueue(baseDraft(), {
          resource_type: resourceType,
          resource_id: resourceId ?? null,
          project_id: projectId ?? null,
          schema_version: schemaVersion,
          content: snapshot as Record<string, unknown>,
        });
      }
    }, debounceMs);
    return () => window.clearTimeout(timeout.current);
  }, [
    debounceMs,
    writeLocal,
    hasChanges,
    schemaVersion,
    scope,
    resourceType,
    resourceId,
    projectId,
    sync,
    server.pending,
    pendingDraft,
    userId,
  ]);

  const restoreSelectedDraft = useCallback(
    (selected: TValues) => {
      if (!pendingDraft) return;
      onRestore(selected);
      markHandled();
    },
    [markHandled, onRestore, pendingDraft],
  );
  const restoreDraft = useCallback(() => {
    if (pendingDraft) restoreSelectedDraft(pendingDraft.values);
  }, [pendingDraft, restoreSelectedDraft]);

  const clearDraft = useCallback(() => {
    if (
      !userId ||
      !scope ||
      tenant !== getApiTenant() ||
      !isCurrentDraftSession(userId, draftSession)
    )
      return;
    window.clearTimeout(timeout.current);
    try {
      removeStoredDraft(userId, scope, draftSession);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
    markHandled();
    void sync?.enqueue(currentServerDraft, null);
  }, [
    currentServerDraft,
    markHandled,
    draftSession,
    tenant,
    scope,
    sync,
    userId,
  ]);

  return {
    pendingDraft,
    localOnly,
    restoreDraft,
    restoreSelectedDraft,
    flushLocalDraft,
    discardDraft: clearDraft,
    clearDraft,
    draftState: storageError ? ("error" as const) : server.state,
    loadingDraft: server.pending,
  };
};

const toStoredDraft = <TValues>(
  draft: DraftRead | null | undefined,
): StoredDraft<TValues> | null => {
  if (!draft) {
    return null;
  }
  return {
    schemaVersion: draft.schema_version,
    values: draft.content as TValues,
    updatedAt: draft.updated_at,
    expiresAt: draft.expires_at,
  };
};

"use client";

import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  deleteDraftIfCurrentDraftsConditionalByIdDraftIdDelete,
  getListDraftsDraftsGetQueryKey,
  listDraftsDraftsGet,
  saveDraftIfCurrentDraftsConditionalScopeKeyPut,
  useListDraftsDraftsGet,
} from "@/lib/api/generated/drafts/drafts";
import type { DraftListResponse, DraftRead } from "@/lib/api/generated/model";
import { getApiTenant } from "@/lib/api/tenant-context";
import { ApiError } from "@/lib/api/error";
import { isCurrentDraftSession, isDemoUser } from "@/lib/demo/session";
import {
  createFormDraftSync,
  type DraftSyncState,
} from "@/lib/draft/form-draft-sync";

export type ServerDraftOptions = {
  enabled: boolean;
  resourceType: string;
  resourceId?: number | null;
  projectId?: number | null;
};

export function useServerFormDraft(
  userId: number | null | undefined,
  session: string | null,
  scope: string,
  schemaVersion: number,
  options?: ServerDraftOptions,
) {
  const tenant = getApiTenant();
  const enabled = Boolean(
    userId && session && scope && options?.enabled && !isDemoUser(userId),
  );
  const resourceType = options?.resourceType;
  const projectId = options?.projectId;
  const params = useMemo(
    () => ({
      resource_type: resourceType,
      project_id: projectId ?? undefined,
    }),
    [resourceType, projectId],
  );
  const key = useMemo(
    () => [...getListDraftsDraftsGetQueryKey(params), tenant, session],
    [params, tenant, session],
  );
  const query = useListDraftsDraftsGet(params, {
    query: {
      queryKey: key,
      enabled,
      retry: false,
    },
  });
  const client = useQueryClient();
  const [feedback, setFeedback] = useState<{
    scope: string;
    state: DraftSyncState;
  }>();
  const sync = useMemo(() => {
    if (!enabled || !userId) return;
    const find = (item: DraftRead) =>
      item.scope_key === scope && item.owner_user_id === userId;
    return createFormDraftSync({
      active: () =>
        tenant === getApiTenant() && isCurrentDraftSession(userId, session),
      read: async () => (await listDraftsDraftsGet(params)).items.find(find),
      put: (data) =>
        saveDraftIfCurrentDraftsConditionalScopeKeyPut(scope, data),
      remove: (id, version) =>
        deleteDraftIfCurrentDraftsConditionalByIdDraftIdDelete(id, { version }),
      accept: (record) => {
        client.setQueryData<DraftListResponse>(key, (old) => {
          if (!old) return old;
          const items = old.items.filter((item) => !find(item));
          if (record) items.push(record);
          return { items, total: items.length };
        });
      },
      failure: (error) => {
        if (error instanceof ApiError) {
          if (error.status === 409) return "conflict";
          if (error.status >= 400 && error.status < 500 && error.status !== 408)
            return "error";
        }
        return "unknown";
      },
      notify: (state) => setFeedback({ scope, state }),
    });
  }, [client, enabled, key, params, scope, session, tenant, userId]);

  const draft = enabled
    ? query.data?.items.find(
        (d) => d.scope_key === scope && d.owner_user_id === userId,
      )
    : undefined;
  useEffect(() => {
    if (query.isSuccess && !query.isFetching) sync?.start(draft);
  }, [sync, query.isSuccess, query.isFetching, draft]);
  const incompatible = draft && draft.schema_version !== schemaVersion;
  const state: DraftSyncState =
    enabled && query.isError
      ? "error"
      : incompatible
        ? "conflict"
        : enabled && feedback?.scope === scope
          ? feedback.state
          : "idle";
  return {
    pending: enabled && query.isPending,
    unverified: enabled && (query.isError || !!incompatible),
    draft: query.isSuccess && !incompatible ? draft : undefined,
    sync: query.isSuccess && !incompatible ? sync : undefined,
    state,
  };
}

"use client";

import { useRef, type ReactNode } from "react";
import {
  planEntityListPaste,
  titlePasteValue,
} from "@/lib/tables/entity-list-paste";
import { useEntityListPaste } from "@/components/shared/grids/use-entity-list-paste";
import { useQueryClient } from "@tanstack/react-query";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import {
  EntityTitleEditor,
  TitleEditBlocked,
} from "@/components/shared/grids/grid-title-editor";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useTenant } from "@/features/tenants/providers/tenant-provider";
import { getApiTenant } from "@/lib/api/tenant-context";
import type { TestDesignSummary } from "@/lib/api/generated/model";
import {
  readTestDesignProjectsProjectIdTestDesignsDesignIdGet as readDesign,
  updateTestDesignProjectsProjectIdTestDesignsDesignIdPut as updateDesign,
} from "@/lib/api/generated/test-designs/test-designs";
import { designDraftKey, designSaveBody, type Design } from "../../lib/design";
import {
  readDraft,
  releaseDesignSave,
  reserveDesignSave,
  type PendingDesignSave,
} from "../../lib/draft";
import { getDesignSaveResult } from "../../lib/save-result";
import { useDesignTitleBatch } from "../../hooks/use-design-title-batch";

function titleResult(design: Design) {
  return {
    id: design.id,
    project_id: design.project_id,
    title: design.name,
    version: design.version,
    design,
  };
}

function useDesignTitleActions(projectId: number) {
  const { user } = useAuth();
  const { tenant } = useTenant();
  const cache = useQueryClient();
  const pending = useRef<PendingDesignSave | null>(null);
  function saveKey(id: number) {
    if (!user) throw new TitleEditBlocked("利用者を確認できませんでした。");
    return designDraftKey(user, tenant?.id, { project_id: projectId, id });
  }
  function legacyKey(id: number) {
    return user && !user.demo ? [user.id, projectId, id].join(":") : null;
  }
  function checkTenant() {
    if (getApiTenant() !== (tenant?.id ?? null))
      throw new TitleEditBlocked(
        "組織が切り替わりました。一覧を開き直してください。",
      );
  }
  async function read(id: number) {
    checkTenant();
    const design = await readDesign(projectId, id);
    checkTenant();
    if (design.project_id !== projectId || design.id !== id)
      throw new TitleEditBlocked("対象の設計書を確認できませんでした。");
    return design;
  }
  async function finish(key: string, attempt: PendingDesignSave) {
    await releaseDesignSave(key, attempt.token);
    pending.current = null;
  }
  function readForSave(id: number) {
    return read(id).catch((error) => {
      if (error instanceof TitleEditBlocked) throw error;
      throw new TitleEditBlocked(
        "設計内容を確認できなかったため保存していません。",
      );
    });
  }
  async function rename(
    id: number,
    title: string,
    version: number,
    current?: Design,
  ) {
    const key = saveKey(id);
    const legacy = legacyKey(id);
    const latest = current ?? (await readForSave(id));
    checkTenant();
    if (
      latest.id !== id ||
      latest.project_id !== projectId ||
      latest.version !== version
    )
      throw new TitleEditBlocked(
        "設計書が更新されています。最新の名前を確認してください。",
        true,
        {
          id: latest.id,
          project_id: latest.project_id,
          version: latest.version,
          name: latest.name,
        },
      );
    const attempt = {
      design: { ...latest, name: title },
      baseVersion: version,
      token: crypto.randomUUID(),
    };
    try {
      const draft = await readDraft(key);
      const old = legacy && (await readDraft(legacy));
      if (
        draft ||
        (old && old.design.id === id && old.design.project_id === projectId)
      ) {
        throw new TitleEditBlocked(
          "下書きがあります。設計書を開いて内容を確認してください。",
        );
      }
      if (await reserveDesignSave(key, attempt))
        throw new TitleEditBlocked(
          "保存結果が未確認です。設計書を開いて結果を確認してください。",
        );
    } catch (error) {
      if (error instanceof TitleEditBlocked) throw error;
      throw new TitleEditBlocked(
        "下書きの状態を確認できないため、保存を中止しました。",
      );
    }
    pending.current = attempt;
    try {
      checkTenant();
      const result = await updateDesign(
        projectId,
        id,
        designSaveBody(attempt.design, version),
      );
      await finish(key, attempt);
      return result;
    } catch (error) {
      if (
        error instanceof TitleEditBlocked ||
        mutationFailure(error) !== "unknown"
      )
        await finish(key, attempt);
      throw error;
    }
  }
  async function confirm(id: number) {
    const latest = await read(id);
    const attempt = pending.current;
    if (attempt) {
      if (
        attempt.design.id !== id ||
        getDesignSaveResult(attempt, latest) === "conflict"
      )
        throw new TitleEditBlocked(
          "設計内容が変わりました。設計書を開いて保存結果を確認してください。",
        );
      await finish(saveKey(id), attempt);
    }
    return latest;
  }
  function remember(design: Design) {
    cache.setQueryData(["test-design", projectId, design.id], design);
    cache.setQueryData(["test-design-current", projectId, design.id], design);
  }
  const invalidate = () =>
    cache.invalidateQueries({ queryKey: ["test-designs", projectId] });
  async function refresh(design: Design) {
    remember(design);
    await invalidate();
  }
  return {
    user,
    rename,
    readForSave,
    confirm,
    remember,
    invalidate,
    refresh,
    saveKey,
    legacyKey,
    checkTenant,
  };
}

export function useDesignTitlePaste(
  projectId: number,
  items: readonly TestDesignSummary[],
  canUpdate: boolean,
) {
  const actions = useDesignTitleActions(projectId);
  const batch = useDesignTitleBatch(projectId, actions);
  const code = (row: TestDesignSummary) => "#" + row.id;
  return useEntityListPaste<TestDesignSummary, { title: string }, Design>({
    items,
    projectId,
    canUpdate: canUpdate && !!actions.user,
    code,
    plan: (cells, rows) =>
      planEntityListPaste<TestDesignSummary, { title: string }>(
        cells,
        rows,
        (row) => code(row) + " · 版 " + row.version,
        (row, column, input) =>
          column === "title" && row.project_id === projectId
            ? titlePasteValue(row.name, input, 200)
            : undefined,
      ),
    readForSave: actions.readForSave,
    batch,
    save: async (row, { title }, current) =>
      actions.remember(
        await actions.rename(row.id, title, row.version, current),
      ),
    read: actions.confirm,
    refresh: actions.refresh,
    afterSave: actions.invalidate,
    describe: (latest) => "現在の名前は " + latest.name + " です。",
  });
}

export function DesignListTitle({
  projectId,
  row,
  onTab,
  children,
  paste,
}: {
  projectId: number;
  row: TestDesignSummary;
  onTab: (backward: boolean) => void;
  children: ReactNode;
  paste: ReturnType<typeof useDesignTitlePaste>;
}) {
  const actions = useDesignTitleActions(projectId);
  if (
    !actions.user ||
    row.project_id !== projectId ||
    paste.pending ||
    paste.unknown
  )
    return children;
  const single = paste.single?.row.id === row.id ? paste.single : undefined;
  return (
    <EntityTitleEditor
      node={{
        id: row.id,
        project_id: row.project_id,
        title: row.name,
        version: row.version,
      }}
      maxLength={200}
      saveTitle={async (title, version) =>
        titleResult(await actions.rename(row.id, title, version))
      }
      readTitle={async () => titleResult(await actions.confirm(row.id))}
      onSave={({ design }) => actions.refresh(design)}
      pasteEdit={
        single
          ? {
              before: single.row.name,
              after: single.values.title,
              version: single.row.version,
            }
          : undefined
      }
      onPasteClose={paste.close}
      onTab={onTab}
    >
      {children}
    </EntityTitleEditor>
  );
}

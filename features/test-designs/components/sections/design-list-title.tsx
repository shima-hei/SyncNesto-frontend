"use client";

import { useRef, type ReactNode } from "react";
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

function titleResult(design: Design) {
  return { title: design.name, version: design.version, design };
}

export function DesignListTitle({
  projectId,
  row,
  onTab,
  children,
}: {
  projectId: number;
  row: TestDesignSummary;
  onTab: (backward: boolean) => void;
  children: ReactNode;
}) {
  const { user } = useAuth();
  const { tenant } = useTenant();
  const cache = useQueryClient();
  const pending = useRef<PendingDesignSave | null>(null);
  if (!user || row.project_id !== projectId) return children;
  const key = designDraftKey(user, tenant?.id, row);
  const legacy = user.demo ? null : `${user.id}:${projectId}:${row.id}`;
  function checkTenant() {
    if (getApiTenant() !== (tenant?.id ?? null))
      throw new TitleEditBlocked(
        "組織が切り替わりました。一覧を開き直してください。",
      );
  }
  async function read() {
    checkTenant();
    const design = await readDesign(projectId, row.id);
    checkTenant();
    if (design.project_id !== projectId || design.id !== row.id)
      throw new TitleEditBlocked("対象の設計書を確認できませんでした。");
    return design;
  }
  async function finish(attempt: PendingDesignSave) {
    await releaseDesignSave(key, attempt.token);
    pending.current = null;
  }
  async function rename(title: string, version: number) {
    const latest = await read();
    if (latest.version !== version)
      throw new TitleEditBlocked(
        "設計書が更新されています。最新の名前を確認してください。",
        true,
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
        (old && old.design.id === row.id && old.design.project_id === projectId)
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
        row.id,
        designSaveBody(attempt.design, version),
      );
      await finish(attempt);
      return titleResult(result);
    } catch (error) {
      if (
        error instanceof TitleEditBlocked ||
        mutationFailure(error) !== "unknown"
      )
        await finish(attempt);
      throw error;
    }
  }
  return (
    <EntityTitleEditor
      node={{ title: row.name, version: row.version }}
      maxLength={200}
      saveTitle={rename}
      readTitle={async () => {
        const latest = await read();
        const attempt = pending.current;
        if (attempt) {
          const result = getDesignSaveResult(attempt, latest);
          if (result === "conflict")
            throw new TitleEditBlocked(
              "設計内容が変わりました。設計書を開いて保存結果を確認してください。",
            );
          await finish(attempt);
        }
        return titleResult(latest);
      }}
      onSave={async ({ design }) => {
        cache.setQueryData(["test-design", projectId, row.id], design);
        cache.setQueryData(["test-design-current", projectId, row.id], design);
        await cache.invalidateQueries({
          queryKey: ["test-designs", projectId],
        });
      }}
      onTab={onTab}
    >
      {children}
    </EntityTitleEditor>
  );
}

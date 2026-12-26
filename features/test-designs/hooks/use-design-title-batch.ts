"use client";

import { useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  API_ERROR_MESSAGES,
  API_ERROR_FALLBACK_MESSAGES,
} from "@/lib/messages/api-error-message";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { TitleEditBlocked } from "@/components/shared/grids/grid-title-editor";
import type { ListSaveResult } from "@/lib/tables/entity-list-paste";
import type { TestDesignSummary } from "@/lib/api/generated/model";
import {
  bulkRenameTestDesignsProjectsProjectIdTestDesignsBulkRenamePost as bulkRename,
  listTestDesignsProjectsProjectIdTestDesignsGet as listDesigns,
} from "@/lib/api/generated/test-designs/test-designs";
import { reserveDesignRename, releaseDesignSave } from "../lib/draft";
import {
  compareRenames,
  matchesRenameResult,
  renameInput,
  type TitleChange,
} from "../lib/title-batch";

type Reservation = { key: string; token: string; change: TitleChange };

async function release(rows: Reservation[]) {
  const results = await Promise.allSettled(
    rows.map(({ key, token }) => releaseDesignSave(key, token)),
  );
  if (results.some((result) => result.status === "rejected"))
    toast.error(
      "端末の保存記録を整理できませんでした。設計書を開いて結果を照合してください。",
    );
}

export function useDesignTitleBatch(
  projectId: number,
  actions: {
    saveKey: (id: number) => string;
    legacyKey: (id: number) => string | null;
    checkTenant: () => void;
    invalidate: () => Promise<void>;
  },
) {
  const cache = useQueryClient();
  const uncertain = useRef<Reservation[]>([]);
  function invalidateDetails(rows: Reservation[]) {
    for (const {
      change: { row },
    } of rows) {
      for (const key of ["test-design", "test-design-current"]) {
        const queryKey = [key, projectId, row.id];
        // 再訪時は古い初期値で編集を始めない。現在編集中の本文は保持する。
        cache.removeQueries({ queryKey, exact: true, type: "inactive" });
        void cache.invalidateQueries({
          queryKey,
          exact: true,
          refetchType: "none",
        });
      }
    }
  }
  async function reserve(change: TitleChange) {
    const { id, version, name } = renameInput(change);
    actions.checkTenant();
    const key = actions.saveKey(id);
    const token = crypto.randomUUID();
    const blocked = await reserveDesignRename(key, actions.legacyKey(id), {
      id,
      projectId,
      token,
      baseVersion: version,
      name,
    });
    if (blocked)
      throw new TitleEditBlocked(
        blocked === "draft"
          ? "下書きがあります。設計書を開いて内容を確認してください。"
          : "保存結果が未確認です。設計書を開いて結果を確認してください。",
      );
    return { token, key, change };
  }

  async function save(
    changes: TitleChange[],
    onSaved?: (count: number) => void,
  ): Promise<ListSaveResult<TestDesignSummary, { title: string }>> {
    let saved = 0;
    while (saved < changes.length) {
      const rows: Reservation[] = [];
      let blocked: TitleEditBlocked | undefined;
      for (const change of changes.slice(saved, saved + 30)) {
        try {
          rows.push(await reserve(change));
        } catch (error) {
          blocked =
            error instanceof TitleEditBlocked
              ? error
              : new TitleEditBlocked(
                  "下書きの状態を確認できないため、保存を中止しました。",
                );
          break;
        }
      }
      // 下書きにぶつかった場合は、その前の行だけを指定順に送る。
      if (rows.length) {
        const input = rows.map((r) => renameInput(r.change));
        let result;
        try {
          actions.checkTenant();
          result = await bulkRename(projectId, { changes: input });
          if (!matchesRenameResult(projectId, input, result)) throw new Error();
        } catch (error) {
          if (
            !(error instanceof TitleEditBlocked) &&
            mutationFailure(error) === "unknown"
          ) {
            uncertain.current = rows;
            invalidateDetails(rows);
            return {
              saved,
              failure: {
                change: changes[saved],
                error,
                uncertainIds: input.map((row) => row.id),
              },
            };
          }
          await release(rows);
          return { saved, failure: { change: changes[saved], error } };
        }
        saved += result.saved.length;
        onSaved?.(saved);
        invalidateDetails(
          rows.slice(0, result.saved.length + Number(!!result.failed)),
        );
        await release(rows);
        if (result.failed)
          return {
            saved,
            failure: {
              change: changes[saved],
              error: new TitleEditBlocked(
                API_ERROR_MESSAGES[result.failed.code] ??
                  API_ERROR_FALLBACK_MESSAGES.default,
                result.failed.code === "VERSION_CONFLICT",
                result.failed.code === "VERSION_CONFLICT" &&
                  result.failed.current
                  ? {
                      id: result.failed.current.id,
                      project_id: projectId,
                      name: result.failed.current.name,
                      version: result.failed.current.version,
                    }
                  : undefined,
              ),
            },
          };
      }
      if (blocked)
        return { saved, failure: { change: changes[saved], error: blocked } };
    }
    return { saved };
  }

  async function reconcile() {
    const rows = uncertain.current;
    actions.checkTenant();
    if (
      !rows.length ||
      rows.some(({ key, change }) => key !== actions.saveKey(change.row.id))
    )
      throw new TitleEditBlocked(
        "保存時の組織と利用者で結果を照合してください。",
      );
    const latest = await listDesigns(projectId, { cache: "no-store" });
    actions.checkTenant();
    const status = compareRenames(
      projectId,
      rows.map((r) => renameInput(r.change)),
      latest,
    );
    if (!status)
      throw new TitleEditBlocked(
        "一部の設計書の版を確認できませんでした。再度照合してください。",
      );
    await release(rows);
    uncertain.current = [];
    invalidateDetails(rows);
    await actions.invalidate();
    return status;
  }

  return { save, reconcile };
}

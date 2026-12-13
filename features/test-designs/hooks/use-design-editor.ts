"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { getConflictCurrent } from "@/lib/api/conflict";
import { ApiError } from "@/lib/api/error";
import {
  readTestDesignProjectsProjectIdTestDesignsDesignIdGet as readDesign,
  updateTestDesignProjectsProjectIdTestDesignsDesignIdPut as updateDesign,
} from "@/lib/api/generated/test-designs/test-designs";
import {
  designDraftKey,
  designSaveBody,
  withOrderedItemCodes,
  type Design,
} from "../lib/design";
import {
  readDraft,
  readPendingDesignSave,
  releaseDesignSave,
  reserveDesignSave,
  writeDraft,
  removeDraft,
  removeSavedDraft,
  type DesignDraft,
  type PendingDesignSave,
} from "../lib/draft";
import { getDesignSaveResult, hasSameDesignDraft } from "../lib/save-result";
import { useConfirmAction } from "./use-confirm-action";
import { useTenant } from "@/features/tenants/providers/tenant-provider";

export function useDesignEditor(initial: Design, canEdit: boolean) {
  const router = useRouter();
  const { confirm, confirmDialogProps } = useConfirmAction();
  const approvedNavigation = useRef(false);
  const { user } = useAuth();
  const { tenant } = useTenant();
  const draftKey =
    canEdit && user ? designDraftKey(user, tenant?.id, initial) : null;
  const [recovery, setRecovery] = useState<DesignDraft | null>(null);
  const [draftError, setDraftError] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [design, setDesign] = useState(() => withOrderedItemCodes(initial));
  const [saved, setSaved] = useState(initial);
  const [past, setPast] = useState<Design[]>([]);
  const [future, setFuture] = useState<Design[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saveForbidden, setSaveForbidden] = useState(false);
  const [pendingSave, setPendingSave] = useState<PendingDesignSave | null>(
    null,
  );
  const [checkingSave, setCheckingSave] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);
  const savingRef = useRef(false);
  const [conflict, setConflict] = useState<Design | null>(null);
  const dirty = design !== saved;
  useEffect(() => {
    if (!draftKey) return;
    let active = true;
    Promise.all([readDraft(draftKey), readPendingDesignSave(draftKey)])
      .then(async ([draft, pending]) => {
        if (!active) return;
        if (pending) {
          setPendingSave(pending);
          setDesign(pending.design);
          setSaved((current) => ({ ...current, version: pending.baseVersion }));
          if (draft && !hasSameDesignDraft(draft, pending)) setRecovery(draft);
          return;
        }
        if (draft || !user || user.demo) {
          if (draft && Date.now() - draft.savedAt < 7 * 86400000)
            setRecovery(draft);
          return;
        }
        // Backendからこの組織の設計書を取得できた後だけ、旧形式の下書きを引き継ぐ。
        const legacyKey = `${user.id}:${initial.project_id}:${initial.id}`;
        const legacy = await readDraft(legacyKey);
        if (
          legacy &&
          legacy.design.id === initial.id &&
          legacy.design.project_id === initial.project_id
        ) {
          await writeDraft(draftKey, legacy);
          await removeDraft(legacyKey);
          if (active && Date.now() - legacy.savedAt < 7 * 86400000)
            setRecovery(legacy);
        }
      })
      .catch(() => {
        if (active) setDraftError(true);
      })
      .finally(() => {
        if (active) setDraftLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [draftKey, user, initial.id, initial.project_id]);
  useEffect(() => {
    if (!draftKey || !dirty || !draftLoaded || recovery || pendingSave) return;
    writeDraft(draftKey, {
      design,
      baseVersion: saved.version,
      savedAt: Date.now(),
    }).catch(() => setDraftError(true));
  }, [
    draftKey,
    design,
    dirty,
    saved.version,
    draftLoaded,
    recovery,
    pendingSave,
  ]);
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (!approvedNavigation.current) e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.shiftKey ||
        !(e.target instanceof Element)
      )
        return;
      const link = e.target.closest("a");
      if (!link || link.download || (link.target && link.target !== "_self"))
        return;
      const destination = new URL(link.href);
      if (destination.href === window.location.href) return;
      // The generated case opens in the same mounted editor, retaining its draft.
      if (
        link.hasAttribute("data-case-detail") &&
        destination.origin === window.location.origin &&
        destination.pathname === window.location.pathname &&
        destination.searchParams.get("tab") === "cases" &&
        destination.searchParams.has("case")
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      confirm({
        title: "未保存の変更があります",
        description:
          "編集内容がまだ保存されていません。このまま移動すると変更内容が失われます。",
        cancelLabel: "編集を続ける",
        confirmLabel: "変更を破棄して移動",
        destructive: true,
        onConfirm: () => {
          if (destination.origin === window.location.origin) {
            router.push(
              destination.pathname + destination.search + destination.hash,
            );
          } else {
            approvedNavigation.current = true;
            window.location.assign(destination.href);
          }
        },
      });
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, confirm, router]);

  function change(mutate: (next: Design) => void) {
    if (savingRef.current || pendingSave) return;
    try {
      const next = structuredClone(design);
      mutate(next);
      setPast((p) => [...p.slice(-29), design]);
      setFuture([]);
      setRecovery(null);
      setDesign(next);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "編集できませんでした",
      );
    }
  }
  function undo() {
    if (savingRef.current || pendingSave || !past.length) return;
    setFuture((f) => [design, ...f]);
    setDesign(past.at(-1)!);
    setPast(past.slice(0, -1));
  }
  function redo() {
    if (savingRef.current || pendingSave || !future.length) return;
    setPast((p) => [...p, design]);
    setDesign(future[0]);
    setFuture(future.slice(1));
  }
  function adoptSaved(result: Design, attempt: PendingDesignSave) {
    setDesign(result);
    setSaved(result);
    setPast([]);
    setFuture([]);
    setRecovery((draft) =>
      draft && !hasSameDesignDraft(draft, attempt) ? draft : null,
    );
    setSaveFailed(false);
    setConflict(null);
    if (draftKey)
      void removeSavedDraft(draftKey, attempt).catch(() => setDraftError(true));
  }

  async function finishAttempt(attempt: PendingDesignSave) {
    if (draftKey)
      await releaseDesignSave(draftKey, attempt.token).catch(() =>
        setDraftError(true),
      );
  }

  async function save() {
    if (
      !canEdit ||
      savingRef.current ||
      pendingSave ||
      saveForbidden ||
      !dirty ||
      (draftKey && !draftLoaded)
    )
      return;
    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    const attempt = {
      design,
      baseVersion: saved.version,
      token: crypto.randomUUID(),
    };
    try {
      if (draftKey) {
        const previous = await reserveDesignSave(draftKey, attempt).catch(
          () => {
            setDraftError(true);
            return null;
          },
        );
        if (previous) {
          await writeDraft(draftKey, {
            design,
            baseVersion: saved.version,
            savedAt: Date.now(),
          }).catch(() => setDraftError(true));
          setPendingSave(previous);
          return;
        }
      }
      const result = await updateDesign(
        design.project_id,
        design.id,
        designSaveBody(design, attempt.baseVersion),
      );
      await finishAttempt(attempt);
      adoptSaved(result, attempt);
      toast.success("テスト設計を保存しました");
      return result;
    } catch (error) {
      const latest = getConflictCurrent<Design>(error);
      const failure = mutationFailure(error);
      if (latest) {
        await finishAttempt(attempt);
        setConflict(latest);
      } else if (failure === "error") {
        await finishAttempt(attempt);
        setSaveFailed(true);
        if (error instanceof ApiError && error.status === 403)
          setSaveForbidden(true);
        toast.error(
          error instanceof Error
            ? error.message
            : "保存できませんでした。編集内容は保持されています",
        );
      } else {
        setPendingSave(attempt);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  async function reconcileSave(onResolved: () => void) {
    if (!canEdit || !pendingSave || savingRef.current) return;
    savingRef.current = true;
    setCheckingSave(true);
    setCheckFailed(false);
    try {
      const { project_id, id } = pendingSave.design;
      const latest = await readDesign(project_id, id, { cache: "no-store" });
      if (latest.id !== id || latest.project_id !== project_id)
        throw new Error("照合対象の設計書が一致しません");
      const result = getDesignSaveResult(pendingSave, latest);
      await finishAttempt(pendingSave);
      onResolved();
      if (!dirty || (result === "saved" && design === pendingSave.design)) {
        adoptSaved(latest, pendingSave);
      } else if (result === "unchanged" && saved.version === latest.version) {
        setSaved(latest);
      } else {
        setConflict(latest);
      }
      setPendingSave(null);
    } catch {
      setCheckFailed(true);
    } finally {
      savingRef.current = false;
      setCheckingSave(false);
    }
  }
  function exportDraft() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(design, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `test-design-${design.id}-draft.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
  function useLatest() {
    if (!conflict) return;
    setDesign(withOrderedItemCodes(conflict));
    setSaved(conflict);
    setPast([]);
    setFuture([]);
    setConflict(null);
    setSaveFailed(false);
    if (draftKey) void removeDraft(draftKey).catch(() => setDraftError(true));
  }
  function restoreDraft() {
    if (!recovery) return;
    setDesign(withOrderedItemCodes(recovery.design));
    setSaved({ ...initial, version: recovery.baseVersion });
    setRecovery(null);
  }
  function discardDraft() {
    setRecovery(null);
    if (draftKey) void removeDraft(draftKey).catch(() => setDraftError(true));
  }
  return {
    design,
    dirty,
    loadingDraft: Boolean(draftKey && !draftLoaded),
    confirmDialogProps,
    saving,
    pendingSave: Boolean(pendingSave),
    checkingSave,
    checkFailed,
    saveFailed: dirty && saveFailed,
    saveForbidden,
    conflict,
    recovery,
    draftError,
    restoreDraft,
    discardDraft,
    change,
    undo,
    redo,
    canUndo: !!past.length,
    canRedo: !!future.length,
    save,
    reconcileSave,
    exportDraft,
    useLatest,
    dismissConflict: () => setConflict(null),
  };
}

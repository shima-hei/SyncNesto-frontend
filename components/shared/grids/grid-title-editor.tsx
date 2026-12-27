"use client";

import { useState, useRef, useEffect, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { PencilIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import {
  MutationFeedback,
  mutationFailure,
} from "@/components/shared/forms/mutation-feedback";
import { cn } from "@/lib/utils";
import { guardCellComposition } from "@/lib/tables/cell-composition";
import { getConflictCurrent } from "@/lib/api/conflict";
import {
  compareGridChange,
  type ConflictSource,
} from "@/lib/tables/grid-conflict";
import { GridChangeComparison } from "./grid-change-comparison";

type Title = ConflictSource & { title: string };
type Draft = {
  value: string;
  version: number;
  before: string;
  startVersion: number;
};

export class TitleEditBlocked extends Error {
  constructor(
    message: string,
    readonly conflict = false,
    readonly current?: ConflictSource,
  ) {
    super(message);
  }
}

export function gridConflictCurrent(error: unknown) {
  return error instanceof TitleEditBlocked
    ? error.current
    : getConflictCurrent(error);
}

function TitleError({ error }: { error: Error | null }) {
  return error instanceof TitleEditBlocked ? (
    <p role="alert" className="text-xs text-destructive">
      {error.message}
    </p>
  ) : (
    <FormApiError error={error} />
  );
}

export function EntityTitleEditor<Saved extends Title>({
  children,
  ...props
}: Omit<Parameters<typeof GridTitleEditor<Saved>>[0], "explicit">) {
  return (
    <div className="flex min-w-0 max-w-(--entity-title-width) items-start gap-1">
      <GridTitleEditor {...props} explicit>
        <div className="min-w-0 flex-1 whitespace-normal">{children}</div>
      </GridTitleEditor>
    </div>
  );
}

export function GridTitleEditor<Saved extends Title>({
  saveTitle,
  readTitle,
  maxLength,
  children,
  explicit = false,
  node,
  pasteEdit,
  onPasteClose,
  onEditingChange,
  onSavingChange,
  onSave,
  onTab,
}: {
  node: Title;
  maxLength: number;
  explicit?: boolean;
  children?: ReactNode;
  readTitle: () => Promise<Saved>;
  saveTitle: (title: string, version: number) => Promise<Saved>;
  pasteEdit?: { before: string; after: string; version: number };
  onPasteClose?: () => void;
  onEditingChange?: (editing: boolean) => void;
  onSavingChange?: (pending: boolean) => void;
  onSave: (row: Saved) => Promise<void>;
  onTab: (backward: boolean) => void;
}) {
  const [draft, setDraft] = useState<Draft>();
  const edit =
    draft ??
    (pasteEdit && {
      value: pasteEdit.after,
      version: pasteEdit.version,
      before: pasteEdit.before,
      startVersion: pasteEdit.version,
    });
  const value = edit?.value ?? node.title;
  const [checkedTitle, setCheckedTitle] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);
  const [showSuccess, setShowSuccess] = useState(false);
  useEffect(() => {
    if (!showSuccess) return;
    const timer = window.setTimeout(() => setShowSuccess(false), 1600);
    return () => window.clearTimeout(timer);
  }, [showSuccess]);
  const focusTrigger = () => trigger.current?.focus({ preventScroll: true });
  const close = (focus?: () => void) => {
    setDraft(undefined);
    onEditingChange?.(false);
    if (pasteEdit) onPasteClose?.();
    setCheckedTitle(undefined);
    if (focus) requestAnimationFrame(focus);
  };
  const save = useMutation({
    mutationFn: async (returnFocus?: () => void) => {
      if (!edit) throw new Error("編集中の名称を取得できませんでした。");
      if (document.visibilityState === "visible") {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      }
      const saved = await saveTitle(value.trim(), edit.version);
      return { returnFocus, saved };
    },
    onSuccess: async ({ returnFocus, saved }) => {
      await onSave(saved);
      setShowSuccess(true);
      close(returnFocus);
    },
    onSettled: () => {
      inFlight.current = false;
      onSavingChange?.(false);
    },
  });
  const failure =
    save.error instanceof TitleEditBlocked
      ? save.error.conflict
        ? "conflict"
        : "error"
      : save.error
        ? mutationFailure(save.error)
        : undefined;
  const submit = (returnFocus?: () => void) => {
    if (inFlight.current || failure === "unknown" || failure === "conflict")
      return;
    inFlight.current = true;
    onSavingChange?.(true);
    save.mutate(returnFocus);
  };
  const check = useMutation({
    mutationFn: async () => {
      const latest = await readTitle();
      if (
        latest.id !== node.id ||
        (node.project_id !== undefined &&
          latest.project_id !== node.project_id) ||
        (node.document_id !== undefined &&
          latest.document_id !== node.document_id) ||
        !Number.isSafeInteger(latest.version) ||
        !edit ||
        latest.version < edit.version
      )
        throw new TitleEditBlocked("対象の名前と版を確認できませんでした。");
      return latest;
    },
    onSuccess: async (latest) => {
      if (latest.title === value.trim()) {
        await onSave(latest);
        setShowSuccess(true);
        close(focusTrigger);
      } else {
        setCheckedTitle(latest.title);
        if (edit) setDraft({ ...edit, version: latest.version });
      }
      save.reset();
    },
  });
  if (!edit) {
    return (
      <>
        {children}
        <div className="relative min-w-0">
          <Button
            ref={trigger}
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            data-grid-edit=""
            data-grid-title-edit=""
            aria-label={`${node.title}の名前を編集`}
            onClick={() => {
              save.reset();
              onEditingChange?.(true);
              setDraft({
                value: node.title,
                version: node.version,
                before: node.title,
                startVersion: node.version,
              });
            }}
          >
            <PencilIcon
              className="size-3.5 text-muted-foreground"
              aria-hidden
            />
          </Button>
          {showSuccess && (
            <span className="sr-only">
              <MutationFeedback state="success" />
            </span>
          )}
        </div>
      </>
    );
  }
  const comparison =
    failure === "conflict" ||
    (!failure && checkedTitle !== undefined && edit.version > edit.startVersion)
      ? compareGridChange(
          {
            id: node.id,
            project_id: node.project_id,
            document_id: node.document_id,
            title: edit.before,
            version: edit.startVersion,
          },
          { title: value },
          failure
            ? gridConflictCurrent(save.error)
            : {
                id: node.id,
                project_id: node.project_id,
                document_id: node.document_id,
                title: checkedTitle,
                version: edit.version,
              },
        )
      : undefined;
  return (
    <form
      data-grid-title-input=""
      onClick={(event) => event.stopPropagation()}
      className={cn(
        "relative py-1",
        (pasteEdit || explicit || failure || checkedTitle !== undefined) &&
          "w-full min-w-0 whitespace-normal",
      )}
      style={
        pasteEdit && !explicit
          ? {
              maxInlineSize:
                "min(13rem, max(7rem, calc(100dvi - var(--design-list-fixed-offset, 0px) - 4rem)))",
            }
          : undefined
      }
      onSubmit={(event) => {
        event.preventDefault();
        if (save.isPending || check.isPending) return;
        if (value.trim() && value.trim() !== (checkedTitle ?? node.title))
          submit(focusTrigger);
        else if (value.trim()) close(focusTrigger);
      }}
    >
      <Input
        className="h-7"
        autoFocus
        value={value}
        required
        readOnly={save.isPending || check.isPending}
        aria-label={`${node.title}の名前`}
        maxLength={maxLength}
        onChange={(event) => {
          event.currentTarget.setCustomValidity(
            event.target.value.trim() ? "" : "名前を入力してください。",
          );
          setDraft({ ...edit, value: event.target.value });
        }}
        onKeyDown={(event) => {
          if (guardCellComposition(event)) return;
          if (
            event.key === "Tab" &&
            !save.isPending &&
            !check.isPending &&
            !failure
          ) {
            event.preventDefault();
            if (!value.trim()) {
              event.currentTarget.reportValidity();
              return;
            }
            const backward = event.shiftKey;
            const advance = () => onTab(backward);
            if (value.trim() !== (checkedTitle ?? node.title)) submit(advance);
            else close(advance);
            return;
          }
          if (event.key === "Escape" && !save.isPending && !check.isPending) {
            event.preventDefault();
            close(focusTrigger);
          }
        }}
        onBlur={() => {
          if (explicit || pasteEdit || checkedTitle !== undefined) return;
          if (
            value.trim() &&
            value.trim() !== node.title &&
            !save.isPending &&
            !check.isPending &&
            !save.error
          )
            submit();
          else if (
            !save.isPending &&
            !check.isPending &&
            !save.error &&
            value === node.title
          ) {
            close();
          }
        }}
      />
      {(pasteEdit || explicit || checkedTitle !== undefined) && (
        <div className="mt-1 flex flex-wrap gap-1">
          <Button
            type="submit"
            size="sm"
            disabled={
              save.isPending ||
              check.isPending ||
              failure === "unknown" ||
              failure === "conflict"
            }
          >
            保存
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={save.isPending || check.isPending}
            onClick={() => close(focusTrigger)}
          >
            取消
          </Button>
        </div>
      )}
      {comparison && !save.isPending && (
        <GridChangeComparison inline comparison={comparison} />
      )}
      {checkedTitle !== undefined &&
        !comparison &&
        !save.isPending &&
        !failure && (
          <p
            role="status"
            className="text-xs break-words text-muted-foreground"
          >
            最新の名前　{checkedTitle}
          </p>
        )}
      {save.isPending && (
        <span
          className={
            explicit
              ? "block text-xs"
              : "pointer-events-none absolute top-full right-0 z-20 rounded bg-background px-1 shadow"
          }
        >
          <MutationFeedback state="pending" />
        </span>
      )}
      {failure && (
        <div className="relative z-10">
          <MutationFeedback state={failure} />
          <TitleError error={save.error} />
          {(failure === "unknown" || failure === "conflict") && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={check.isPending}
              onClick={() => check.mutate()}
            >
              最新の名前を確認する
            </Button>
          )}
          <TitleError error={check.error} />
        </div>
      )}
    </form>
  );
}

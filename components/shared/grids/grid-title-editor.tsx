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

type Title = { title: string; version: number };

export class TitleEditBlocked extends Error {
  constructor(
    message: string,
    readonly conflict = false,
  ) {
    super(message);
  }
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
  onSave,
  onTab,
}: {
  node: Title;
  maxLength: number;
  explicit?: boolean;
  children?: ReactNode;
  readTitle: () => Promise<Saved>;
  saveTitle: (title: string, version: number) => Promise<Saved>;
  pasteEdit?: { after: string; version: number };
  onPasteClose?: () => void;
  onSave: (row: Saved) => Promise<void>;
  onTab: (backward: boolean) => void;
}) {
  const [draft, setDraft] = useState<{ value: string; version: number }>();
  const edit =
    draft ??
    (pasteEdit && { value: pasteEdit.after, version: pasteEdit.version });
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
    save.mutate(returnFocus);
  };
  const check = useMutation({
    mutationFn: readTitle,
    onSuccess: async (latest) => {
      if (latest.title === value.trim()) {
        await onSave(latest);
        setShowSuccess(true);
        close(focusTrigger);
      } else {
        setCheckedTitle(latest.title);
        setDraft({ value, version: latest.version });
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
              setDraft({ value: node.title, version: node.version });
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
  return (
    <form
      data-grid-title-input=""
      onClick={(event) => event.stopPropagation()}
      className={cn(
        "relative py-1",
        (pasteEdit || explicit) && "w-full min-w-0 whitespace-normal",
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
          setDraft({ value: event.target.value, version: edit.version });
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) {
            if (event.key === "Enter" || event.key === "Tab")
              event.preventDefault();
            return;
          }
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
          if (
            event.key === "Escape" &&
            !event.nativeEvent.isComposing &&
            !save.isPending &&
            !check.isPending
          ) {
            event.preventDefault();
            close(focusTrigger);
          }
        }}
        onBlur={() => {
          if (explicit || pasteEdit) return;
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
      {(pasteEdit || explicit) && (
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
      {checkedTitle !== undefined && !save.isPending && !failure && (
        <p role="status" className="text-xs break-words text-muted-foreground">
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

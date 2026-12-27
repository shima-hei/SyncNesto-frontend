"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MutationFeedback,
  mutationFailure,
} from "@/components/shared/forms/mutation-feedback";
import { isVersionConflictError } from "@/lib/api/conflict";
import { ApiError } from "@/lib/api/error";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import { guardCellComposition } from "@/lib/tables/cell-composition";

export type CellExit = "stay" | "blur" | "next" | "previous";

export type CellSaveReconciliation = { saved: boolean; current?: string };

export function PlanningCellInput({
  initial,
  label,
  numeric,
  required,
  maxLength,
  onSave,
  onExit,
  onTab,
  onReconcile,
  restoredValue,
}: {
  initial: string;
  label: string;
  numeric?: boolean;
  required?: boolean;
  maxLength?: number;
  onSave: (value: string) => Promise<void>;
  onExit: (exit: CellExit) => void;
  onTab?: (backwards: boolean) => boolean;
  onReconcile?: (attemptedValue: string) => Promise<CellSaveReconciliation>;
  restoredValue?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const locked = useRef(false);
  const [value, setValue] = useState(restoredValue ?? initial);
  const [pending, setPending] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [saveRejected, setSaveRejected] = useState(restoredValue !== undefined);
  const [readOnly, setReadOnly] = useState(false);
  const [recovery, setRecovery] = useState<"unknown" | "conflict" | null>(
    restoredValue === undefined ? null : "unknown",
  );
  const [currentValue, setCurrentValue] = useState<string>();
  const [message, setMessage] = useState<string>();
  useEffect(() => {
    if (restoredValue !== undefined) return;
    const field = input.current;
    field?.focus({ preventScroll: numeric });
    field?.select();
  }, [numeric, restoredValue]);
  async function finish(exit: CellExit) {
    if (
      locked.current ||
      readOnly ||
      recovery ||
      (saveRejected && exit === "blur")
    )
      return;
    const next = value.trim();
    const el = input.current;
    if (!el) return;
    if (next === (currentValue ?? initial) && !el.validity.badInput) {
      locked.current = true;
      onExit(exit);
      return;
    }
    if (!el.checkValidity() || (required && !next)) {
      setInvalid(true);
      el.reportValidity();
      return;
    }
    locked.current = true;
    setPending(true);
    setSaveRejected(false);
    setMessage(undefined);
    try {
      await onSave(next);
      if (input.current === el) onExit(exit);
    } catch (error) {
      if (input.current !== el) return;
      locked.current = false;
      setPending(false);
      setSaveRejected(true);
      const failure = mutationFailure(error);
      if (onReconcile) {
        if (error instanceof ApiError && [401, 403].includes(error.status)) {
          setReadOnly(true);
          setMessage(
            getApiErrorMessage(error) ?? "この工程を更新する権限がありません。",
          );
        } else if (failure === "unknown" || isVersionConflictError(error)) {
          setRecovery(failure === "unknown" ? "unknown" : "conflict");
        } else {
          setMessage(
            getApiErrorMessage(error) ??
              "保存できませんでした。入力を保持しています。",
          );
        }
        return;
      }
      const fallback =
        (error instanceof ApiError || error instanceof TypeError) &&
        failure === "unknown"
          ? "保存結果を確認してください。入力を保持しています。"
          : getApiErrorMessage(error);
      toast.error(fallback, { description: label });
    }
  }

  async function reconcile() {
    const el = input.current;
    if (!onReconcile || !recovery || locked.current || !el) return;
    locked.current = true;
    setPending(true);
    setMessage(undefined);
    let saved = false;
    try {
      const result = await onReconcile(value.trim());
      if (input.current !== el) return;
      saved = result.saved;
      if (saved) {
        onExit("stay");
      } else {
        setRecovery(null);
        setCurrentValue(result.current ?? undefined);
        if (el.ownerDocument.activeElement === el.ownerDocument.body) {
          el.focus({ preventScroll: true });
        }
      }
    } catch {
      if (input.current === el)
        setMessage("現在の値を確認できませんでした。入力を保持しています。");
    } finally {
      if (!saved && input.current === el) {
        locked.current = false;
        setPending(false);
      }
    }
  }

  const field = (
    <Input
      ref={input}
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-busy={pending}
      data-effort-pending={pending}
      data-effort-dirty={value !== (currentValue ?? initial)}
      className={
        numeric
          ? "ml-auto h-7 w-20 max-w-full min-w-0 px-1 text-end tabular-nums read-only:opacity-60"
          : "h-7 w-full min-w-0 px-1 read-only:opacity-60"
      }
      type={numeric ? "number" : "text"}
      min={numeric ? 0 : undefined}
      step={numeric ? "any" : undefined}
      required={required}
      maxLength={maxLength}
      readOnly={pending || readOnly || Boolean(recovery)}
      value={value}
      onChange={(e) => {
        setValue(e.target.value);
        setInvalid(false);
        setMessage(undefined);
      }}
      onBlur={() => void finish("blur")}
      onKeyDown={(e) => {
        if (guardCellComposition(e)) return;
        if (e.key === "Escape") {
          e.stopPropagation();
          e.preventDefault();
          if (!locked.current && !recovery) {
            locked.current = true;
            onExit("stay");
          }
        } else if (e.key === "Enter") {
          e.preventDefault();
          void finish("stay");
        } else if (
          e.key === "Tab" &&
          !locked.current &&
          !readOnly &&
          !recovery &&
          onTab?.(e.shiftKey)
        ) {
          e.preventDefault();
          void finish(e.shiftKey ? "previous" : "next");
        }
      }}
    />
  );
  if (!onReconcile) return field;
  return (
    <div className="min-w-0 flex-1 space-y-1">
      {field}
      <div className="flex flex-wrap items-center gap-1">
        <MutationFeedback
          state={
            pending ? "pending" : readOnly ? "readonly" : (recovery ?? "idle")
          }
        />
        {recovery && (
          <Button
            size="sm"
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => void reconcile()}
          >
            保存結果を確認
          </Button>
        )}
      </div>
      {currentValue !== undefined && (
        <p className="text-xs wrap-anywhere text-muted-foreground">
          現在の値　{currentValue}
        </p>
      )}
      {message && (
        <p role="alert" className="text-xs text-destructive">
          {message}
        </p>
      )}
    </div>
  );
}

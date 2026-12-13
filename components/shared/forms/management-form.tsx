"use client";

import { StickyFormActions } from "@/components/shared/forms/sticky-form-actions";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import type { ZodType } from "zod";

import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { ConflictResolutionDialog } from "@/components/shared/dialogs/conflict-resolution-dialog";
import { useDraftLeaveGuard } from "@/components/shared/navigation/use-draft-leave-guard";
import { getConflictFields } from "@/lib/api/conflict";
import { mergeManagementValues } from "@/lib/management-form";
import { FormApiError } from "./form-api-error";
import { FormSubmitButton } from "./form-submit-button";
import { mutationFailure } from "./mutation-feedback";
import { SaveStatus } from "./save-status";

type Values = Record<string, string | boolean>;
type Draft<T> = { initial: T; values: T; version?: number };
export type ManagementFormProps<T> = {
  initialValues: T;
  returnHref: string;
  isPending: boolean;
  error?: Error | null;
} & (
  | { mode: "create"; onSubmit: (values: T) => Promise<unknown> }
  | {
      mode: "update";
      version: number;
      conflict?: { values: T; version: number };
      onCloseConflict: () => void;
      onSubmit: (values: T, version: number) => Promise<unknown>;
    }
);

type FormFields<T> = {
  values: T;
  errors: Partial<Record<keyof T, string>>;
  updateValue: <K extends keyof T>(field: K, value: T[K]) => void;
};

export function ManagementForm<T extends Values>(
  props: ManagementFormProps<T> & {
    schema: ZodType<T>;
    fieldLabels: Partial<Record<keyof T & string, string>>;
    valueFormatters?: Partial<
      Record<keyof T & string, (value: unknown) => string>
    >;
    normalize?: (values: T) => T;
    children: (fields: FormFields<T>) => ReactNode;
  },
) {
  const pathname = usePathname();
  const { isPending, initialValues, returnHref, error, fieldLabels } = props;
  const version = props.mode === "update" ? props.version : undefined;
  const conflict = props.mode === "update" ? props.conflict : undefined;
  // Pin values and version together on the first edit. A clean form follows query refreshes.
  const [draft, setDraft] = useState<Draft<T> | null>(null);
  const [errors, setErrors] = useState<FormFields<T>["errors"]>({});
  const [outcomeUnknown, setUnknown] = useState(false);
  const [created, setCreated] = useState(false);
  const submitting = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const initial = draft?.initial ?? initialValues;
  const values = draft?.values ?? initialValues;
  const stale = !!draft && draft.version !== version;
  const locked = isPending || outcomeUnknown || created;
  const guard = useDraftLeaveGuard(
    !!draft && !created,
    "入力を破棄して移動しますか？",
    isPending,
  );
  const comparison = conflict
    ? mergeManagementValues(initial, values, conflict.values)
    : undefined;
  const fields = conflict
    ? getConflictFields({
        original: initial,
        local: values,
        current: conflict.values,
      })
    : [];

  const updateValue: FormFields<T>["updateValue"] = (field, value) => {
    if (locked) return;
    setDraft((previous) => {
      const base = previous ?? {
        initial: initialValues,
        version,
        values: initialValues,
      };
      const next = { ...base.values, [field]: value };
      const normalized = props.normalize?.(next) ?? next;
      return Object.keys(normalized).every(
        (key) => normalized[key] === base.initial[key],
      )
        ? null
        : { ...base, values: normalized };
    });
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  const submit = async (next: T, resolved = false) => {
    if (locked || submitting.current || (!resolved && conflict)) return;
    const result = props.schema.safeParse(next);
    if (!result.success) {
      const issues: FormFields<T>["errors"] = {};
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof T;
        issues[key] ??= issue.message;
      }
      setErrors(issues);
      if (resolved && props.mode === "update") props.onCloseConflict();
      requestAnimationFrame(() =>
        form.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      );
      return;
    }
    submitting.current = true;
    setErrors({});
    try {
      if (props.mode === "create") {
        await props.onSubmit(result.data);
        setCreated(true);
      } else {
        const target = resolved ? props.conflict?.version : draft?.version;
        await props.onSubmit(result.data, target ?? props.version);
      }
      guard.markSaved();
      setDraft(null);
    } catch (reason) {
      if (mutationFailure(reason) === "unknown") {
        if (props.mode === "update") props.onCloseConflict();
        setUnknown(true);
        requestAnimationFrame(() =>
          form.current
            ?.querySelector<HTMLElement>("[data-save-check]")
            ?.focus(),
        );
      }
    } finally {
      submitting.current = false;
    }
  };
  return (
    <>
      <form
        ref={form}
        className="flex w-full max-w-2xl flex-col gap-5"
        aria-busy={isPending}
        onSubmit={(event) => {
          event.preventDefault();
          void submit(values);
        }}
      >
        <fieldset className="min-w-0" disabled={locked}>
          <FieldGroup>
            {props.children({ values, errors, updateValue })}
          </FieldGroup>
        </fieldset>
        {outcomeUnknown ? (
          <div
            data-save-check=""
            tabIndex={-1}
            role="alert"
            className="flex scroll-mb-28 flex-col gap-2 rounded-md border p-3 text-sm"
          >
            <p>
              保存結果がわかりません。別タブで登録内容を確認してから操作を続けてください。
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link
                  target="_blank"
                  rel="noopener"
                  href={
                    props.mode === "create"
                      ? returnHref.split("?")[0]
                      : pathname
                  }
                >
                  別タブで確認
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setUnknown(false)}
              >
                確認して入力に戻る
              </Button>
            </div>
          </div>
        ) : !conflict && error && mutationFailure(error) !== "unknown" ? (
          <FormApiError error={error} />
        ) : null}
        <StickyFormActions className="flex flex-wrap items-center justify-end gap-2 border-t py-3">
          {draft || isPending || outcomeUnknown || created ? (
            <SaveStatus
              saving={isPending}
              dirty={!!draft}
              unknown={outcomeUnknown}
              failed={!!error && mutationFailure(error) !== "unknown"}
              conflict={!outcomeUnknown && (stale || !!conflict)}
            />
          ) : null}
          {isPending || created ? (
            <Button type="button" variant="outline" disabled>
              キャンセル
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link href={returnHref}>キャンセル</Link>
            </Button>
          )}
          <div>
            <FormSubmitButton isPending={isPending} disabled={locked}>
              {props.mode === "create" ? "登録" : "更新"}
            </FormSubmitButton>
          </div>
        </StickyFormActions>
      </form>
      <ConfirmDialog {...guard.dialogProps} />
      {props.mode === "update" && conflict && comparison ? (
        <ConflictResolutionDialog
          key={conflict.version}
          open
          fields={fields}
          fieldLabels={fieldLabels}
          valueFormatters={props.valueFormatters}
          localValues={comparison.merged}
          currentValues={conflict.values}
          isPending={isPending}
          description="変更した項目を確認し、最新の版に反映します。"
          comparison={
            comparison.carried.length ? (
              <p className="text-sm">
                他の人の変更を保持する項目　
                {comparison.carried
                  .map((key) => fieldLabels[key] ?? key)
                  .join("、")}
              </p>
            ) : null
          }
          onOpenChange={(open) => {
            if (!open && !isPending) props.onCloseConflict();
          }}
          onResolve={(resolved) => submit(resolved, true)}
        />
      ) : null}
    </>
  );
}

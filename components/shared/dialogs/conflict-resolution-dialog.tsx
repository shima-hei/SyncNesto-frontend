"use client";

import { type ReactNode, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ConflictField } from "@/lib/api/conflict";

type ConflictChoice = "local" | "current";

type ConflictResolutionDialogProps<TValues extends Record<string, unknown>> = {
  open: boolean;
  fields: ConflictField[];
  comparison?: ReactNode;
  localValues: TValues;
  currentValues: TValues;
  fieldLabels: Partial<Record<keyof TValues & string, string>>;
  valueFormatters?: Partial<
    Record<keyof TValues & string, (value: unknown) => string>
  >;
  isPending?: boolean;
  requireChoice?: boolean;
  title?: string;
  description?: string;
  submitLabel?: string;
  onOpenChange: (open: boolean) => void;
  onResolve: (values: TValues) => Promise<unknown> | unknown;
};

export function ConflictResolutionDialog<
  TValues extends Record<string, unknown>,
>({
  open,
  fields,
  comparison,
  localValues,
  currentValues,
  fieldLabels,
  valueFormatters,
  isPending = false,
  requireChoice = false,
  title = "更新内容が競合しました",
  description = "項目ごとに反映する内容を選択して、最新のversionで再度更新します。",
  submitLabel = "再更新",
  onOpenChange,
  onResolve,
}: ConflictResolutionDialogProps<TValues>) {
  const [choices, setChoices] = useState<Record<string, ConflictChoice>>({});
  const incomplete = requireChoice && fields.some(({ key }) => !choices[key]);
  const resolvedValues = getResolvedValues({
    fields,
    localValues,
    currentValues,
    choices,
  });

  const handleChoiceChange = (fieldKey: string, choice: string) => {
    if (!isConflictChoice(choice)) {
      return;
    }

    setChoices((current) => ({
      ...current,
      [fieldKey]: choice,
    }));
  };

  const handleResolve = async () => {
    await Promise.resolve(onResolve(resolvedValues)).catch(() => undefined);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="flex max-h-[60dvh] min-w-0 flex-col gap-3 overflow-y-auto">
          {comparison}
          {fields.length ? (
            fields.map((field) => {
              const choice =
                choices[field.key] ?? (requireChoice ? "" : "local");
              const label = fieldLabels[field.key] ?? field.key;

              return (
                <div
                  key={field.key}
                  className="grid gap-3 rounded-lg border p-3 md:grid-cols-[160px_minmax(0,1fr)]"
                >
                  <div className="text-sm font-medium">{label}</div>
                  <div className="flex min-w-0 flex-col gap-2">
                    <ToggleGroup
                      aria-label={label}
                      type="single"
                      value={choice}
                      onValueChange={(value) =>
                        handleChoiceChange(field.key, value)
                      }
                      variant="outline"
                    >
                      <ToggleGroupItem value="local">
                        自分の入力
                      </ToggleGroupItem>
                      <ToggleGroupItem value="current">
                        サーバー最新値
                      </ToggleGroupItem>
                    </ToggleGroup>
                    <div className="grid gap-2 md:grid-cols-2">
                      <ConflictValue
                        label="自分の入力"
                        selected={choice === "local"}
                        value={field.localValue}
                        formatter={valueFormatters?.[field.key]}
                      />
                      <ConflictValue
                        label="サーバー最新値"
                        selected={choice === "current"}
                        value={field.currentValue}
                        formatter={valueFormatters?.[field.key]}
                      />
                    </div>
                    <div className="text-xs whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">
                      {field.originalValue === undefined ? (
                        "編集前の値は記録されていません"
                      ) : (
                        <>
                          編集前の値　
                          {formatConflictValue(
                            field.originalValue,
                            valueFormatters?.[field.key],
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          ) : comparison ? null : (
            <div className="rounded-lg border p-3 text-sm text-muted-foreground">
              同じ項目への変更はありません。最新の版に自分の変更を反映できます。
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            キャンセル
          </Button>
          <Button
            type="button"
            disabled={isPending || incomplete}
            onClick={handleResolve}
          >
            {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConflictValue({
  label,
  value,
  selected,
  formatter,
}: {
  label: string;
  value: unknown;
  selected: boolean;
  formatter?: (value: unknown) => string;
}) {
  return (
    <div
      className={
        selected ? "rounded-lg border bg-muted p-2" : "rounded-lg border p-2"
      }
    >
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">
        {formatConflictValue(value, formatter)}
      </div>
    </div>
  );
}

const getResolvedValues = <TValues extends Record<string, unknown>>({
  fields,
  localValues,
  currentValues,
  choices,
}: {
  fields: ConflictField[];
  localValues: TValues;
  currentValues: TValues;
  choices: Record<string, ConflictChoice>;
}) => {
  return fields.reduce<TValues>(
    (resolvedValues, field) => {
      const choice = choices[field.key] ?? "local";

      if (choice === "current") {
        return {
          ...resolvedValues,
          [field.key]: currentValues[field.key],
        };
      }

      return resolvedValues;
    },
    { ...localValues },
  );
};

const isConflictChoice = (value: string): value is ConflictChoice => {
  return value === "local" || value === "current";
};

const formatConflictValue = (
  value: unknown,
  formatter?: (value: unknown) => string,
) => {
  if (formatter) {
    return formatter(value);
  }

  if (value === null || value === undefined || value === "") {
    return "-";
  }

  if (typeof value === "boolean") {
    return value ? "はい" : "いいえ";
  }

  if (Array.isArray(value)) {
    return value.length ? value.join(", ") : "-";
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
};

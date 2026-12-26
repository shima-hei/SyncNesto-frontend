"use client";

import { useId, useState } from "react";

import { useDialogReturnFocus } from "@/components/shared/dialogs/use-dialog-return-focus";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { FormSubmitButton } from "@/components/shared/forms/form-submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

export type QaActionRequest = {
  title: string;
  description: string;
  label: string;
  submitLabel: string;
  required: boolean;
  run: (text: string) => Promise<unknown>;
};

// 了承・差し戻し・取り下げ・再開の確認と理由の入力。失敗しても入力を残す。
export function QaActionDialog({
  request,
  onClose,
}: {
  request: QaActionRequest | null;
  onClose: () => void;
}) {
  const id = useId();
  const focus = useDialogReturnFocus();
  const [text, setText] = useState("");
  const [missing, setMissing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const close = (open: boolean) => {
    if (open || pending) return;
    setText("");
    setMissing(false);
    setError(null);
    onClose();
  };
  return (
    <Dialog open={request !== null} onOpenChange={close}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] grid-cols-1 overflow-y-auto"
        // 開く直前の操作元へ、閉じたときにフォーカスを戻す。
        onOpenAutoFocus={() => {
          if (document.activeElement instanceof HTMLElement)
            focus.remember(document.activeElement);
        }}
        onCloseAutoFocus={focus.onCloseAutoFocus}
      >
        {request ? (
          <form
            className="grid gap-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (pending) return;
              if (request.required && !text.trim()) {
                setMissing(true);
                return;
              }
              setPending(true);
              setError(null);
              try {
                await request.run(text.trim());
                setPending(false);
                close(false);
              } catch (caught) {
                setPending(false);
                setError(
                  caught instanceof Error ? caught : new Error(String(caught)),
                );
              }
            }}
          >
            <DialogHeader>
              <DialogTitle>{request.title}</DialogTitle>
              <DialogDescription>{request.description}</DialogDescription>
            </DialogHeader>
            <Field data-invalid={missing ? true : undefined}>
              <FieldLabel htmlFor={id}>
                {request.label}
                {request.required ? (
                  <span className="text-destructive">*</span>
                ) : (
                  <span className="text-muted-foreground">（任意）</span>
                )}
              </FieldLabel>
              <Textarea
                id={id}
                value={text}
                rows={3}
                maxLength={2000}
                aria-invalid={missing}
                onChange={(event) => {
                  setText(event.target.value);
                  setMissing(false);
                }}
              />
              {missing ? (
                <FieldError>{request.label}を入力してください</FieldError>
              ) : null}
            </Field>
            <FormApiError error={error} />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => close(false)}
              >
                キャンセル
              </Button>
              <FormSubmitButton isPending={pending}>
                {request.submitLabel}
              </FormSubmitButton>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

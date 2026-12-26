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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createSharedQaItemSharedProjectsParticipationIdQaItemsPost as createItem } from "@/lib/api/generated/shared-qa/shared-qa";
import type { QaItemRead } from "@/lib/api/generated/model";

// 招待ゲストの起票。公開範囲は顧客公開に固定され、回答者は社内側が決める。
export function GuestQaCreateDialog({
  participationId,
  open,
  onOpenChange,
  onCreated,
}: {
  participationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (item: QaItemRead) => void;
}) {
  const id = useId();
  const focus = useDialogReturnFocus();
  const [title, setTitle] = useState("");
  const [question, setQuestion] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [missing, setMissing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const close = (next: boolean) => {
    if (next || pending) return onOpenChange(next);
    setMissing(false);
    setError(null);
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] grid-cols-1 overflow-y-auto sm:max-w-xl"
        // 開く直前の操作元へ、閉じたときにフォーカスを戻す。
        onOpenAutoFocus={() => {
          if (document.activeElement instanceof HTMLElement)
            focus.remember(document.activeElement);
        }}
        onCloseAutoFocus={focus.onCloseAutoFocus}
      >
        <form
          className="grid min-w-0 grid-cols-1 gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (pending) return;
            if (!title.trim()) {
              setMissing(true);
              return;
            }
            setPending(true);
            setError(null);
            try {
              const item = await createItem(participationId, {
                title: title.trim(),
                question,
                due_date: dueDate || null,
              });
              setTitle("");
              setQuestion("");
              setDueDate("");
              setPending(false);
              onOpenChange(false);
              onCreated(item);
            } catch (caught) {
              // 失敗しても入力は残す。
              setPending(false);
              setError(
                caught instanceof Error ? caught : new Error(String(caught)),
              );
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>質問する</DialogTitle>
            <DialogDescription>
              プロジェクトの担当者へ質問を送ります。回答者は担当者側で決めます。
            </DialogDescription>
          </DialogHeader>
          <Field data-invalid={missing ? true : undefined}>
            <FieldLabel htmlFor={`${id}-title`}>
              件名<span className="text-destructive">*</span>
            </FieldLabel>
            <Input
              id={`${id}-title`}
              value={title}
              maxLength={255}
              aria-invalid={missing}
              onChange={(event) => {
                setTitle(event.target.value);
                setMissing(false);
              }}
            />
            {missing ? <FieldError>件名を入力してください</FieldError> : null}
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-question`}>
              質問内容<span className="text-muted-foreground">（任意）</span>
            </FieldLabel>
            <Textarea
              id={`${id}-question`}
              value={question}
              rows={6}
              maxLength={20000}
              placeholder="確認したいこと、背景などを書きます"
              onChange={(event) => setQuestion(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-due`}>
              回答希望日<span className="text-muted-foreground">（任意）</span>
            </FieldLabel>
            <Input
              id={`${id}-due`}
              type="date"
              className="w-fit max-w-full"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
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
            <FormSubmitButton isPending={pending}>送信</FormSubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

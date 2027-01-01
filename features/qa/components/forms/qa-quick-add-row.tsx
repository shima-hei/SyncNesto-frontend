"use client";

import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState } from "react";

import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { QaItemRead } from "@/lib/api/generated/model";
import { createQaItemProjectsProjectIdQaItemsPost as createQaItem } from "@/lib/api/generated/qa/qa";
import { isSubmitEnter } from "@/features/todos/lib/todo";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";

// 一覧の末尾で、件名だけの質問を続けて登録する（AC-04）。
// 失敗時は入力を残し、送信中のEnterでは重ねて送らない。
export function QaQuickAddRow({
  projectId,
  visibilityLabel,
  visibleIds,
  detailHref,
  onCreated,
}: {
  projectId: number;
  visibilityLabel: string;
  visibleIds: number[];
  detailHref: (id: number) => string;
  onCreated: (item: QaItemRead) => Promise<void>;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const sending = useRef(false);
  const [title, setTitle] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<QaItemRead | null>(null);

  const submit = async () => {
    const value = title.trim();
    if (!value || sending.current) return;
    sending.current = true;
    setPending(true);
    setError(null);
    setCreated(null);
    try {
      const item = await createQaItem(projectId, { title: value });
      setTitle("");
      await onCreated(item);
      setCreated(item);
    } catch (caught) {
      setError(
        mutationFailure(caught) === "unknown"
          ? "登録できたか確認できませんでした。一覧を確認してから、もう一度お試しください。"
          : getApiErrorMessage(caught),
      );
    } finally {
      sending.current = false;
      setPending(false);
      input.current?.focus({ preventScroll: true });
    }
  };

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap gap-2">
        <label htmlFor={id} className="sr-only">
          件名だけで質問を登録
        </label>
        <Input
          ref={input}
          id={id}
          className="min-w-0 flex-[1_1_12rem]"
          value={title}
          maxLength={255}
          readOnly={pending}
          autoComplete="off"
          enterKeyHint="done"
          placeholder="件名を入力してEnterで登録"
          aria-describedby={`${id}-note`}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (!isSubmitEnter(event)) return;
            event.preventDefault();
            void submit();
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={pending || !title.trim()}
          onClick={() => void submit()}
        >
          {pending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <PlusIcon data-icon="inline-start" />
          )}
          登録
        </Button>
      </div>
      <p id={`${id}-note`} className="text-xs text-muted-foreground">
        {visibilityLabel}・回答者は未割当で登録します。
      </p>
      {error ? <FieldError>{error}</FieldError> : null}
      <p role="status" className="text-sm empty:sr-only">
        {created ? (
          <>
            {created.qa_code}「{created.title}」を登録しました。
            {visibleIds.includes(created.id)
              ? null
              : "現在の表示条件・ページには表示されません。"}
            <Link
              className="ms-2 font-medium text-primary underline-offset-4 hover:underline"
              href={detailHref(created.id)}
            >
              詳細を開く
            </Link>
          </>
        ) : null}
      </p>
    </div>
  );
}

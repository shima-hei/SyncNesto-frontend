"use client";

import { useId, useRef, useState } from "react";

import {
  CommentComposer,
  CommentSubmit,
} from "@/components/shared/comments/comment-composer";
import { MentionTextarea } from "@/components/shared/comments/mention-textarea";
import { useInspectorFormState } from "@/components/shared/detail/inspector-form-guard";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type {
  CommentMentionOccurrence,
  QaCommentReadAudience,
} from "@/lib/api/generated/model";

export type QaCommentValues = {
  body: string;
  mentions: CommentMentionOccurrence[];
  audience: QaCommentReadAudience;
};

// 顧客公開の質問だけ顧客向けを選べる。返信と編集は公開先を変えない。
export function QaCommentForm({
  projectId,
  initial,
  allowCustomer,
  fixedAudience = false,
  submitLabel = "コメントを投稿",
  onSubmit,
  onSuccess,
}: {
  projectId: number;
  initial?: Partial<QaCommentValues>;
  allowCustomer: boolean;
  fixedAudience?: boolean;
  submitLabel?: string;
  onSubmit: (values: QaCommentValues) => Promise<unknown>;
  onSuccess?: () => void;
}) {
  const bodyId = useId();
  const defaults: QaCommentValues = {
    body: "",
    mentions: [],
    audience: "internal",
    ...initial,
  };
  const [values, setValues] = useState(defaults);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const inFlight = useRef(false);
  useInspectorFormState(values.body !== defaults.body, pending);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !values.body.trim()) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      await onSubmit(values);
      setValues({ ...defaults, audience: values.audience });
      onSuccess?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught : new Error(String(caught)));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <CommentComposer>
        <FieldGroup className="gap-2">
          {allowCustomer && !fixedAudience ? (
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-label="コメントの公開先"
              value={values.audience}
              onValueChange={(audience) =>
                audience &&
                setValues((current) => ({
                  ...current,
                  audience: audience as QaCommentReadAudience,
                }))
              }
              className="w-fit"
            >
              <ToggleGroupItem value="internal">社内向け</ToggleGroupItem>
              <ToggleGroupItem value="customer">顧客向け</ToggleGroupItem>
            </ToggleGroup>
          ) : null}
          <Field>
            <FieldLabel htmlFor={bodyId} className="sr-only">
              コメント本文
            </FieldLabel>
            <MentionTextarea
              id={bodyId}
              rows={2}
              disabled={pending}
              placeholder={
                values.audience === "customer"
                  ? "顧客にも表示されるコメントを入力…"
                  : "社内向けのコメントを入力…"
              }
              className="min-h-12 max-h-32 resize-none overflow-y-auto"
              projectId={projectId}
              permission="qa:read"
              mentions={values.mentions}
              value={values.body}
              onChange={(body, mentions) =>
                setValues((current) => ({ ...current, body, mentions }))
              }
            />
          </Field>
          <FormApiError error={error} />
          <div className="flex justify-end">
            <CommentSubmit pending={pending} body={values.body}>
              {submitLabel}
            </CommentSubmit>
          </div>
        </FieldGroup>
      </CommentComposer>
    </form>
  );
}

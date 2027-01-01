"use client";

import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { FormSubmitButton } from "@/components/shared/forms/form-submit-button";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  NewPasswordFields,
  validateNewPassword,
  type NewPasswordErrors,
} from "@/features/auth/components/account-actions/new-password-fields";
import { PublicActionShell } from "@/features/auth/components/account-actions/public-action-shell";
import { useMailLink } from "@/features/auth/hooks/use-account-action-link";
import {
  declineInvitationByMailTenantsInvitationsInvitationIdDeclineByMailPost as decline,
  inspectInvitationTenantsInvitationsInvitationIdInspectPost as inspect,
  registerWithInvitationTenantsInvitationsInvitationIdRegisterPost as register,
} from "@/lib/api/generated/tenant-invitations/tenant-invitations";
import type { TenantInvitationInspection } from "@/lib/api/generated/model";
import { InvitationSummary } from "./invitation-summary";

const LOGIN_HREF = `/login?next=${encodeURIComponent("/organization-invitations")}`;

export function InvitationLinkPage({ invitationId }: { invitationId: string }) {
  const link = useMailLink<TenantInvitationInspection>((body, options) =>
    inspect(invitationId, body, options),
  );
  return (
    <InvitationLinkContent
      key={link.revision}
      invitationId={invitationId}
      link={link}
    />
  );
}

function InvitationLinkContent({
  invitationId,
  link,
}: {
  invitationId: string;
  link: ReturnType<typeof useMailLink<TenantInvitationInspection>>;
}) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<{ name: string; password: string } | null>(null);
  const [errors, setErrors] = useState<NewPasswordErrors>({});
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<"joined" | "declined" | null>(null);
  const join = useMutation({
    // 入力したパスワードは、Mutationの状態へ残さず送信後に捨てる。
    mutationFn: () =>
      register(invitationId, { token: link.getToken()!, ...input.current! }),
    onSuccess: () => {
      form.current?.reset();
      link.clearToken();
      setResult("joined");
    },
    onSettled: () => {
      input.current = null;
    },
  });
  const refuse = useMutation({
    mutationFn: () => decline(invitationId, { token: link.getToken()! }),
    onSuccess: () => {
      link.clearToken();
      setConfirming(false);
      setResult("declined");
    },
  });
  const pending = join.isPending || refuse.isPending;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || !link.getToken()) return;
    const password = validateNewPassword(event.currentTarget, setErrors);
    if (password === null) return;
    const name = String(new FormData(event.currentTarget).get("name"));
    input.current = { name, password };
    join.mutate();
  };
  const info = link.inspection;
  return (
    <PublicActionShell
      title="組織への招待"
      description="招待の内容を確認して、参加するかどうかを選んでください。"
      loginHref={result === "joined" ? "/login" : LOGIN_HREF}
    >
      {link.isPending ? (
        <Skeleton className="h-48" />
      ) : result === "joined" ? (
        <p role="status">
          アカウントを作成し、組織に参加しました。設定したパスワードでログインしてください。
        </p>
      ) : result === "declined" ? (
        <p role="status">招待を辞退しました。この画面を閉じてください。</p>
      ) : !info ? (
        <p role="alert">{link.error?.message}</p>
      ) : (
        <div className="flex flex-col gap-5">
          <InvitationSummary invitation={info} email={info.email} />
          {info.next_step === "login" ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm">
                このメールアドレスのアカウントでログインすると、参加を選べます。
              </p>
              <Button asChild>
                <Link href={LOGIN_HREF} prefetch={false}>
                  ログインして参加を確認
                </Link>
              </Button>
            </div>
          ) : (
            <form ref={form} onSubmit={submit}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor={`${id}-name`}>あなたの氏名</FieldLabel>
                  <Input
                    id={`${id}-name`}
                    name="name"
                    autoComplete="name"
                    required
                    maxLength={255}
                    disabled={pending}
                  />
                </Field>
                <NewPasswordFields disabled={pending} errors={errors} />
                <FormApiError error={join.error} />
                <FormSubmitButton isPending={join.isPending}>
                  {join.isPending ? "参加中…" : "アカウントを作成して参加"}
                </FormSubmitButton>
              </FieldGroup>
            </form>
          )}
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => setConfirming(true)}
          >
            参加しない
          </Button>
          <FormApiError error={refuse.error} />
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={(open) => !refuse.isPending && setConfirming(open)}
        title="招待を辞退しますか？"
        description="辞退したことが招待した組織に伝わります。参加するには、もう一度招待してもらう必要があります。"
        confirmLabel="辞退する"
        isPending={refuse.isPending}
        onConfirm={() => refuse.mutate()}
      />
    </PublicActionShell>
  );
}

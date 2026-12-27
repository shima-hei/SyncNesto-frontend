"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { FormSubmitButton } from "@/components/shared/forms/form-submit-button";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import { useAuthQueryClient } from "../../providers/auth-provider";
import { invalidateCurrentUser } from "../../lib/current-user-cache";
import { useAccountActionLink } from "../../hooks/use-account-action-link";
import { accountActionApi } from "../../lib/account-action-api";
import {
  NewPasswordFields,
  validateNewPassword,
  type NewPasswordErrors,
} from "./new-password-fields";
import { PublicActionShell } from "./public-action-shell";

export function ResetPasswordPage() {
  const link = useAccountActionLink();
  return <PasswordResetScreen key={link.revision} link={link} />;
}

function PasswordResetScreen({
  link,
}: {
  link: ReturnType<typeof useAccountActionLink>;
}) {
  const authClient = useAuthQueryClient();
  const password = useRef<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<NewPasswordErrors>({});
  const reset = useMutation({
    mutationFn: () =>
      accountActionApi.confirmPasswordReset({
        token: link.getToken()!,
        password: password.current!,
      }),
    onSuccess: () => {
      link.clearToken();
      form.current?.reset();
      void invalidateCurrentUser(authClient);
    },
    onSettled: () => {
      password.current = null;
    },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      password.current ||
      !link.getToken() ||
      reset.isPending ||
      reset.isSuccess
    )
      return;
    const nextPassword = validateNewPassword(event.currentTarget, setErrors);
    if (nextPassword === null) return;
    password.current = nextPassword;
    reset.mutate();
  };
  return (
    <PublicActionShell
      title="新しいパスワードを設定"
      description="登録したメールアドレスに届いたリンクで、本人がパスワードを設定します。"
    >
      {link.isPending ? (
        <Skeleton className="h-48" />
      ) : link.error ? (
        <div className="flex flex-col gap-4">
          <p role="alert">
            {getApiErrorMessage(link.error, link.error.message)}
          </p>
          <Button asChild variant="outline">
            <Link href="/forgot-password">再設定メールを再発行</Link>
          </Button>
        </div>
      ) : reset.data ? (
        <p role="status">{reset.data.message}</p>
      ) : link.inspection?.purpose !== "password_reset" ? (
        <p role="alert">このリンクはパスワード再設定用ではありません。</p>
      ) : (
        <form ref={form} onSubmit={submit}>
          <FieldGroup>
            <NewPasswordFields disabled={reset.isPending} errors={errors} />
            <FormApiError error={reset.error} />
            <FormSubmitButton isPending={reset.isPending}>
              {reset.isPending ? "設定中…" : "パスワードを設定"}
            </FormSubmitButton>
            <p className="text-xs text-muted-foreground">
              設定後は、すべての端末で再ログインが必要です。
            </p>
          </FieldGroup>
        </form>
      )}
    </PublicActionShell>
  );
}

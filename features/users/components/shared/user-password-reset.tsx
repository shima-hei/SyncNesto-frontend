"use client";

import { FormApiError } from "@/components/shared/forms/form-api-error";
import { FormSubmitButton } from "@/components/shared/forms/form-submit-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useRequestUserPasswordResetUsersUserIdPasswordResetPost } from "@/lib/api/generated/users/users";

export function UserPasswordReset({
  userId,
  email,
  isActive,
}: {
  userId: number;
  email: string;
  isActive: boolean;
}) {
  const reset = useRequestUserPasswordResetUsersUserIdPasswordResetPost({
    mutation: { retry: false },
  });
  return (
    <Card id="user-password" tabIndex={-1} className="max-w-2xl scroll-mt-20">
      <CardHeader>
        <CardTitle>パスワードの再設定</CardTitle>
        <CardDescription>
          本人がメール内のリンクから新しいパスワードを設定します。運営者はパスワードを指定できません。
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isActive ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!reset.isPending) reset.mutate({ userId });
            }}
          >
            <p className="text-sm break-all">送信先: {email}</p>
            <FormApiError error={reset.error} />
            {reset.data ? (
              <p role="status" className="text-sm">
                {reset.data.message}
              </p>
            ) : null}
            <FormSubmitButton isPending={reset.isPending}>
              {reset.isPending ? "送信中…" : "パスワード再設定メールを送る"}
            </FormSubmitButton>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            停止中のユーザーには送れません。有効にして更新してから送ってください。
          </p>
        )}
      </CardContent>
    </Card>
  );
}

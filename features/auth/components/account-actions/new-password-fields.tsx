import { useId } from "react";
import {
  Field,
  FieldLabel,
  FieldDescription,
  FieldError,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { passwordResetSchema } from "../../schemas/account-action-schema";

export type NewPasswordErrors = {
  password?: string;
  passwordConfirmation?: string;
};

export function validateNewPassword(
  form: HTMLFormElement,
  setErrors: (errors: NewPasswordErrors) => void,
) {
  const data = new FormData(form);
  const result = passwordResetSchema.safeParse({
    password: data.get("password"),
    passwordConfirmation: data.get("password_confirmation"),
  });
  if (result.success) {
    setErrors({});
    return result.data.password;
  }
  const fields = result.error.flatten().fieldErrors;
  setErrors({
    password: fields.password?.[0],
    passwordConfirmation: fields.passwordConfirmation?.[0],
  });
  form
    .querySelector<HTMLInputElement>(
      fields.password ? '[name="password"]' : '[name="password_confirmation"]',
    )
    ?.focus();
  return null;
}

export function NewPasswordFields({
  initial = false,
  disabled,
  errors,
}: {
  initial?: boolean;
  disabled: boolean;
  errors: NewPasswordErrors;
}) {
  const id = useId();
  return (
    <>
      <Field data-invalid={Boolean(errors.password)}>
        <FieldLabel htmlFor={id}>新しいパスワード</FieldLabel>
        <Input
          id={id}
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
          disabled={disabled}
          aria-invalid={Boolean(errors.password)}
          aria-describedby={
            errors.password
              ? id + "-description " + id + "-error"
              : id + "-description"
          }
        />
        <FieldDescription id={id + "-description"}>
          12〜128文字で設定してください。
          {!initial && "他のサービスと異なるパスワードを使用してください。"}
        </FieldDescription>
        {errors.password && (
          <FieldError id={id + "-error"}>{errors.password}</FieldError>
        )}
      </Field>
      <Field data-invalid={Boolean(errors.passwordConfirmation)}>
        <FieldLabel htmlFor={id + "-confirmation"}>
          {initial ? "新しいパスワード（確認）" : "パスワード（確認）"}
        </FieldLabel>
        <Input
          id={id + "-confirmation"}
          name="password_confirmation"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
          disabled={disabled}
          aria-invalid={Boolean(errors.passwordConfirmation)}
          aria-describedby={
            errors.passwordConfirmation ? id + "-confirmation-error" : undefined
          }
        />
        {errors.passwordConfirmation && (
          <FieldError id={id + "-confirmation-error"}>
            {errors.passwordConfirmation}
          </FieldError>
        )}
      </Field>
    </>
  );
}

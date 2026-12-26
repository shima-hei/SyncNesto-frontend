"use client";

import { useId } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { USER_TYPE_KEYS } from "@/features/auth/constants/roles";
import {
  ManagementForm,
  type ManagementFormProps,
} from "@/components/shared/forms/management-form";

import {
  USER_CONFLICT_FIELD_LABELS,
  USER_CONFLICT_VALUE_FORMATTERS,
} from "../../constants/user-conflict-fields";
import { USER_TYPE_OPTIONS } from "../../constants/user-types";
import { userCreateSchema, userUpdateSchema } from "../../schemas/user-schema";
import type { UserFormValues } from "../../types/user-form";

export function UserForm(props: ManagementFormProps<UserFormValues>) {
  const { mode } = props;
  const emailId = useId();
  const nameId = useId();
  const passwordId = useId();
  const departmentId = useId();
  const positionId = useId();
  return (
    <ManagementForm<UserFormValues>
      {...props}
      fieldLabels={USER_CONFLICT_FIELD_LABELS}
      schema={mode === "create" ? userCreateSchema : userUpdateSchema}
      valueFormatters={USER_CONFLICT_VALUE_FORMATTERS}
      normalize={(next) =>
        next.userType === USER_TYPE_KEYS.guest
          ? { ...next, isSystemAdmin: false }
          : next
      }
    >
      {({ values, errors, updateValue }) => {
        const isGuest = values.userType === USER_TYPE_KEYS.guest;
        return (
          <>
            {" "}
            <Field data-invalid={errors.email ? true : undefined}>
              <FieldLabel htmlFor={emailId}>メールアドレス</FieldLabel>
              <Input
                id={emailId}
                type="email"
                value={values.email}
                onChange={(event) => updateValue("email", event.target.value)}
                aria-invalid={Boolean(errors.email)}
              />
              {errors.email ? <FieldError>{errors.email}</FieldError> : null}
            </Field>
            <Field data-invalid={errors.name ? true : undefined}>
              <FieldLabel htmlFor={nameId}>名前</FieldLabel>
              <Input
                id={nameId}
                value={values.name}
                onChange={(event) => updateValue("name", event.target.value)}
                aria-invalid={Boolean(errors.name)}
              />
              {errors.name ? <FieldError>{errors.name}</FieldError> : null}
            </Field>
            <Field data-invalid={errors.password ? true : undefined}>
              <FieldLabel htmlFor={passwordId}>
                {mode === "create" ? "初回パスワード" : "パスワード"}
              </FieldLabel>
              <Input
                id={passwordId}
                name="new-password"
                type="password"
                autoComplete="new-password"
                value={values.password}
                placeholder={
                  mode === "update" ? "変更する場合のみ入力" : undefined
                }
                onChange={(event) =>
                  updateValue("password", event.target.value)
                }
                aria-invalid={Boolean(errors.password)}
              />
              {errors.password ? (
                <FieldError>{errors.password}</FieldError>
              ) : null}
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              <Field>
                <FieldLabel htmlFor={departmentId}>部署</FieldLabel>
                <Input
                  id={departmentId}
                  value={values.department}
                  onChange={(event) =>
                    updateValue("department", event.target.value)
                  }
                />
              </Field>

              <Field>
                <FieldLabel htmlFor={positionId}>役職</FieldLabel>
                <Input
                  id={positionId}
                  value={values.position}
                  onChange={(event) =>
                    updateValue("position", event.target.value)
                  }
                />
              </Field>
            </div>
            <FieldSet>
              <FieldLabel>区分・状態・システム運営の役割</FieldLabel>
              <Field data-invalid={errors.userType ? true : undefined}>
                <FieldLabel>ユーザー区分</FieldLabel>
                <Select
                  value={values.userType}
                  onValueChange={(value) =>
                    updateValue("userType", value as UserFormValues["userType"])
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="ユーザー区分を選択" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {USER_TYPE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                {errors.userType ? (
                  <FieldError>{errors.userType}</FieldError>
                ) : null}
              </Field>
              <Field orientation="horizontal">
                <Checkbox
                  id="is-active"
                  aria-label="有効ユーザー"
                  checked={values.isActive}
                  onCheckedChange={(checked) =>
                    updateValue("isActive", checked === true)
                  }
                />
                <FieldContent>
                  <FieldTitle>有効ユーザー</FieldTitle>
                  <FieldDescription>
                    無効にするとログインや操作対象から除外されます。
                  </FieldDescription>
                </FieldContent>
              </Field>
              <Field orientation="horizontal">
                <Checkbox
                  id="is-system-admin"
                  aria-label="システム管理者"
                  aria-invalid={!!errors.isSystemAdmin}
                  checked={values.isSystemAdmin}
                  disabled={isGuest}
                  onCheckedChange={(checked) =>
                    updateValue("isSystemAdmin", checked === true)
                  }
                />
                <FieldContent>
                  <FieldTitle>システム管理者</FieldTitle>
                  <FieldDescription>
                    {isGuest
                      ? "ゲストには付与できません。"
                      : "サービス全体のユーザー・組織運営を許可します。業務内容の閲覧には組織・プロジェクトへの所属が必要です。"}
                  </FieldDescription>
                </FieldContent>
              </Field>
              {errors.isSystemAdmin ? (
                <FieldError>{errors.isSystemAdmin}</FieldError>
              ) : null}
            </FieldSet>
          </>
        );
      }}
    </ManagementForm>
  );
}

"use client";

import { useId } from "react";

import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ManagementForm,
  type ManagementFormProps,
} from "@/components/shared/forms/management-form";

import { PROJECT_CONFLICT_FIELD_LABELS } from "../../constants/project-conflict-fields";
import { PROJECT_STATUS_OPTIONS } from "../../constants/project-form";
import { projectSchema } from "../../schemas/project-schema";
import type { ProjectFormValues } from "../../types/project-form";

export function ProjectForm(props: ManagementFormProps<ProjectFormValues>) {
  const { mode } = props;
  const projectCodeId = useId();
  const nameId = useId();
  const descriptionId = useId();
  const startDateId = useId();
  const endDateId = useId();
  return (
    <ManagementForm<ProjectFormValues>
      {...props}
      fieldLabels={PROJECT_CONFLICT_FIELD_LABELS}
      schema={projectSchema}
    >
      {({ values, errors, updateValue }) => {
        return (
          <>
            {" "}
            <Field data-invalid={errors.projectCode ? true : undefined}>
              <FieldLabel htmlFor={projectCodeId}>
                プロジェクトコード
              </FieldLabel>
              <Input
                id={projectCodeId}
                value={values.projectCode}
                onChange={(event) =>
                  updateValue("projectCode", event.target.value)
                }
                aria-invalid={Boolean(errors.projectCode)}
              />
              {errors.projectCode ? (
                <FieldError>{errors.projectCode}</FieldError>
              ) : null}
            </Field>
            <Field data-invalid={errors.name ? true : undefined}>
              <FieldLabel htmlFor={nameId}>プロジェクト名</FieldLabel>
              <Input
                id={nameId}
                value={values.name}
                onChange={(event) => updateValue("name", event.target.value)}
                aria-invalid={Boolean(errors.name)}
              />
              {errors.name ? <FieldError>{errors.name}</FieldError> : null}
            </Field>
            <Field>
              <FieldLabel htmlFor={descriptionId}>説明</FieldLabel>
              <Input
                id={descriptionId}
                value={values.description}
                onChange={(event) =>
                  updateValue("description", event.target.value)
                }
              />
            </Field>
            <Field data-invalid={errors.status ? true : undefined}>
              <FieldLabel>ステータス</FieldLabel>
              <Select
                value={values.status}
                onValueChange={(value) => updateValue("status", value)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="ステータスを選択" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {PROJECT_STATUS_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {errors.status ? <FieldError>{errors.status}</FieldError> : null}
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              <Field>
                <FieldLabel htmlFor={startDateId}>開始日</FieldLabel>
                <Input
                  id={startDateId}
                  type="date"
                  value={values.startDate}
                  onChange={(event) =>
                    updateValue("startDate", event.target.value)
                  }
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={endDateId}>終了日</FieldLabel>
                <Input
                  id={endDateId}
                  type="date"
                  value={values.endDate}
                  onChange={(event) =>
                    updateValue("endDate", event.target.value)
                  }
                />
              </Field>
            </div>
            {mode === "update" ? (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={values.requirementReviewRequired}
                  disabled={props.isPending}
                  onChange={(event) =>
                    updateValue(
                      "requirementReviewRequired",
                      event.currentTarget.checked,
                    )
                  }
                />
                要件定義書の正式承認前にレビューを必須にする
              </label>
            ) : null}
          </>
        );
      }}
    </ManagementForm>
  );
}

"use client";

import { useId, useState } from "react";

import {
  type SelectableUser,
  UserSelect,
} from "@/components/shared/forms/user-select";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { useProjectMemberUsers } from "@/features/projects";

import { TaskAssignee } from "@/components/shared/display/task-assignee";
import { TaskFieldError } from "./task-form-fields";

type TaskUserSelectFieldProps = {
  projectId: number;
  label: string;
  value: string;
  placeholder?: string;
  showLabel?: boolean;
  assigneeDisplay?: boolean;
  retainedUser?: SelectableUser;
  loadUsersOnOpen?: boolean;
  disabled?: boolean;
  error?: string;
  onChange: (value: string) => void;
};

export function TaskUserSelectField({
  projectId,
  label,
  value,
  placeholder,
  showLabel = true,
  assigneeDisplay = false,
  retainedUser,
  loadUsersOnOpen = false,
  disabled = false,
  error,
  onChange,
}: TaskUserSelectFieldProps) {
  const triggerId = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState<SelectableUser | null>(null);
  const userId = Number(value);
  const pickedUser = selectedUser?.id === userId ? selectedUser : undefined;
  const existingUser = retainedUser?.id === userId ? retainedUser : undefined;
  const { users, isLoading } = useProjectMemberUsers(
    projectId,
    { q: search.trim() || undefined, limit: 20 },
    !loadUsersOnOpen ||
      open ||
      (Boolean(value) && !pickedUser && !existingUser),
  );
  const resolvedUser =
    pickedUser ?? users.find((user) => user.id === userId) ?? existingUser;
  const selectedValue = resolvedUser ?? getFallbackSelectedUser(value);

  const handleSelect = (user: SelectableUser) => {
    setSelectedUser(user);
    onChange(String(user.id));
    setOpen(false);
  };

  const handleClear = () => {
    setSelectedUser(null);
    onChange("");
  };

  return (
    <Field data-invalid={error ? true : undefined}>
      {showLabel ? <FieldLabel htmlFor={triggerId}>{label}</FieldLabel> : null}
      <div className="flex min-w-0 gap-2">
        <div className="min-w-0 flex-1">
          <UserSelect
            triggerId={triggerId}
            triggerInvalid={Boolean(error)}
            triggerDescriptionId={error ? `${triggerId}-error` : undefined}
            users={users}
            selectedUser={selectedValue}
            renderTriggerUser={
              assigneeDisplay
                ? () => (
                    <TaskAssignee
                      user={resolvedUser}
                      userId={value ? Number(value) : null}
                    />
                  )
                : undefined
            }
            open={open}
            search={search}
            isLoading={isLoading}
            placeholder={placeholder ?? `${label}を選択`}
            disabled={disabled}
            onOpenChange={setOpen}
            onSearchChange={setSearch}
            onSelect={handleSelect}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          className="shrink-0"
          disabled={!value || disabled}
          onClick={handleClear}
        >
          解除
        </Button>
      </div>
      <TaskFieldError id={triggerId} error={error} />
    </Field>
  );
}

const getFallbackSelectedUser = (value: string): SelectableUser | null => {
  const userId = Number(value);

  if (!Number.isInteger(userId) || userId <= 0) {
    return null;
  }

  return {
    id: userId,
    name: "ユーザー情報なし",
    email: "ユーザー情報未取得",
    user_type: "internal",
    is_active: true,
  };
};

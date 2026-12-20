"use client";

import { useState } from "react";

import {
  type SelectableUser,
  UserSelect,
} from "@/components/shared/forms/user-select";
import { Button } from "@/components/ui/button";
import { useProjectMemberUsers } from "@/features/projects";
import type { QaUserRead } from "@/lib/api/generated/model";

type MemberUserFieldProps = {
  projectId: number;
  id: string;
  value: number | null;
  current?: QaUserRead | null;
  disabled?: boolean;
  invalid?: boolean;
  onChange: (user: SelectableUser | null) => void;
};

// 回答者はQ&Aを閲覧できる案件メンバーから選ぶ。社内限定の質問のゲスト種別はAPIが拒否する。
export function QaAnswererField(props: MemberUserFieldProps) {
  return <MemberUserField {...props} permission="qa:read" />;
}

// ToDoはゲストへ公開しないため、担当はToDoを閲覧できる社内メンバーから選ぶ。
export function TodoAssigneeField(props: MemberUserFieldProps) {
  return <MemberUserField {...props} permission="todo:read" internalOnly />;
}

function MemberUserField({
  projectId,
  id,
  value,
  current,
  disabled,
  invalid,
  onChange,
  permission,
  internalOnly = false,
}: MemberUserFieldProps & {
  permission: "qa:read" | "todo:read";
  internalOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<SelectableUser | null>(null);
  const members = useProjectMemberUsers(
    projectId,
    {
      q: search.trim() || undefined,
      limit: 20,
      mention_permission: permission,
    },
    open,
  );
  const { isLoading } = members;
  const users = internalOnly
    ? members.users.filter((user) => user.user_type === "internal")
    : members.users;
  const selected =
    value === null
      ? null
      : picked?.id === value
        ? picked
        : current?.id === value
          ? ({
              id: current.id,
              name: current.name,
              email: "",
              user_type: "internal",
              is_active: true,
            } satisfies SelectableUser)
          : (users.find((user) => user.id === value) ?? null);
  return (
    <div className="flex min-w-0 gap-2">
      <div className="min-w-0 flex-1">
        <UserSelect
          triggerId={id}
          triggerInvalid={invalid}
          users={users}
          selectedUser={selected}
          open={open}
          search={search}
          isLoading={isLoading}
          placeholder="未割り当て"
          disabled={disabled}
          onOpenChange={setOpen}
          onSearchChange={setSearch}
          onSelect={(user) => {
            setPicked(user);
            onChange(user);
            setOpen(false);
          }}
        />
      </div>
      <Button
        type="button"
        variant="outline"
        className="shrink-0"
        disabled={value === null || disabled}
        onClick={() => onChange(null)}
      >
        解除
      </Button>
    </div>
  );
}

"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import {
  type SelectableUser,
  UserSelect,
} from "@/components/shared/forms/user-select";
import { Button } from "@/components/ui/button";
import { useProjectMemberUsers } from "@/features/projects";
import { listQaGuestAnswerersProjectsProjectIdQaGuestAnswerersGet as listGuestAnswerers } from "@/lib/api/generated/qa/qa";
import type { QaUserRead } from "@/lib/api/generated/model";

import { qaKeys } from "../../lib/qa-keys";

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
// 顧客公開の質問では、参加中の招待ゲストも候補に加える（QA-007、Q-02）。
export function QaAnswererField({
  customer = false,
  ...props
}: MemberUserFieldProps & { customer?: boolean }) {
  return (
    <MemberUserField {...props} permission="qa:read" withGuests={customer} />
  );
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
  withGuests = false,
}: MemberUserFieldProps & {
  permission: "qa:read" | "todo:read";
  internalOnly?: boolean;
  withGuests?: boolean;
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
  const guests = useQuery({
    queryKey: [...qaKeys.all(projectId), "guest-answerers"],
    queryFn: ({ signal }) => listGuestAnswerers(projectId, { signal }),
    enabled: withGuests && open,
    staleTime: 30_000,
  });
  const keyword = search.trim().toLowerCase();
  const memberUsers = internalOnly
    ? members.users.filter((user) => user.user_type === "internal")
    : members.users;
  const guestUsers: SelectableUser[] = withGuests
    ? (guests.data?.items ?? [])
        .filter(
          (guest) =>
            !memberUsers.some((user) => user.id === guest.id) &&
            (!keyword ||
              `${guest.name} ${guest.display_label}`
                .toLowerCase()
                .includes(keyword)),
        )
        .map((guest) => ({
          id: guest.id,
          name: `${guest.name}（招待ゲスト：${guest.display_label}）`,
          email: "",
          user_type: "guest",
          is_active: true,
        }))
    : [];
  const users = [...memberUsers, ...guestUsers];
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
    <div className="flex min-w-0 flex-wrap gap-2">
      <div className="min-w-0 flex-[1_1_10rem]">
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

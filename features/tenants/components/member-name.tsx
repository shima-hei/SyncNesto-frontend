"use client";

import { UserAvatar } from "@/components/shared/display/user-avatar";
import {
  EntityTitleEditor,
  TitleEditBlocked,
} from "@/components/shared/grids/grid-title-editor";
import { TableDetailLink } from "@/components/shared/tables/table-detail-link";
import { getConflictCurrent } from "@/lib/api/conflict";
import type { TenantMemberRead } from "@/lib/api/generated/model";
import {
  listMembersTenantsCurrentMembersGet,
  updateMemberTenantsCurrentMembersUserIdPatch,
} from "@/lib/api/generated/tenants/tenants";
import { getApiTenant } from "@/lib/api/tenant-context";

const titleRow = (member: TenantMemberRead) => ({
  ...member,
  title: member.display_name,
});

export function MemberName({
  tenantId,
  member,
  href,
  editable,
  onEditingChange,
  onSavingChange,
  onSaved,
  moveByTab,
}: {
  tenantId: number;
  member: TenantMemberRead;
  href: string;
  editable: boolean;
  onEditingChange: (editing: boolean) => void;
  onSavingChange: (pending: boolean) => void;
  onSaved: (member: TenantMemberRead) => Promise<void>;
  moveByTab: (backward: boolean) => void;
}) {
  const link = (
    <TableDetailLink
      href={href}
      label={member.display_name}
      secondary={member.email}
      leading={<UserAvatar name={member.display_name} decorative />}
      data-list-return={`member-${member.id}`}
      className="w-full max-w-full"
    />
  );
  if (!editable) return link;
  const verifyTenant = () => {
    if (getApiTenant() !== tenantId)
      throw new TitleEditBlocked("組織を選び直してください。");
  };
  const sameMember = (row: TenantMemberRead) =>
    row.id === member.id && row.user_id === member.user_id;
  const readTitle = async () => {
    verifyTenant();
    const current = (await listMembersTenantsCurrentMembersGet()).find(
      sameMember,
    );
    verifyTenant();
    if (!current) throw new TitleEditBlocked("所属を確認できませんでした。");
    return titleRow(current);
  };
  return (
    <EntityTitleEditor
      node={titleRow(member)}
      maxLength={255}
      onEditingChange={onEditingChange}
      onSavingChange={onSavingChange}
      onTab={moveByTab}
      readTitle={readTitle}
      saveTitle={async (display_name, version) => {
        verifyTenant();
        try {
          const saved = await updateMemberTenantsCurrentMembersUserIdPatch(
            member.user_id,
            { display_name, version },
          );
          verifyTenant();
          if (!sameMember(saved))
            throw new TitleEditBlocked(
              "更新した所属を確認できませんでした。",
              true,
            );
          return titleRow(saved);
        } catch (error) {
          const current = getConflictCurrent<TenantMemberRead>(error);
          if (!current || !sameMember(current)) throw error;
          throw new TitleEditBlocked(
            "所属が更新されました。最新の名前を確認してください。",
            true,
            titleRow(current),
          );
        }
      }}
      onSave={onSaved}
    >
      {link}
    </EntityTitleEditor>
  );
}

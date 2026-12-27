import type { TenantMemberRead } from "@/lib/api/generated/model";
import { formatDateTime } from "@/lib/format/date";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TENANT_ROLE_LABELS } from "../constants/roles";

export function MemberDetailDialog({
  member,
  close,
  restoreFocus,
}: {
  member?: TenantMemberRead;
  close: () => void;
  restoreFocus: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent
        className="max-h-[85dvh] overflow-y-auto"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="pr-7 wrap-anywhere">
            {member?.display_name ?? "所属を確認できません"}
          </DialogTitle>
          <DialogDescription>
            {member
              ? "この組織でのプロフィール"
              : "現在の組織に対象のメンバーがいません。"}
          </DialogDescription>
        </DialogHeader>
        {member && (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3">
            {[
              ["メール", member.email],
              ["部署", member.department],
              ["役職", member.position],
              ["組織内の役割", TENANT_ROLE_LABELS[member.role_key]],
              ["所属状態", member.status === "active" ? "有効" : "停止中"],
              ["参加日時", formatDateTime(member.joined_at)],
            ].map(([label, value]) => (
              <div className="contents" key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="wrap-anywhere">{value || "未設定"}</dd>
              </div>
            ))}
          </dl>
        )}
      </DialogContent>
    </Dialog>
  );
}

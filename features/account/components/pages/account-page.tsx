"use client";

import {
  KeyRoundIcon,
  PlugIcon,
  ShieldCheckIcon,
  UserRoundIcon,
} from "lucide-react";
import { ContextSidebar } from "@/components/shared/layout/context-sidebar";
import { WorkspaceFrame } from "@/components/shared/layout/workspace-frame";
import { PageHeader } from "@/components/shared/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useTenant } from "@/features/tenants/providers/tenant-provider";
import { formatDateTime } from "@/lib/format/date";

import { AccountAvatarSection } from "../avatar/account-avatar-section";
import { AccountProfileForm } from "../forms/account-profile-form";
import { AccountReadonlyInfo } from "../shared/account-readonly-info";
import { AccountCredentialsSection } from "../sections/account-credentials-section";
import { McpConnections } from "@/features/mcp/components/mcp-connections";
import { MfaSecuritySection } from "../sections/mfa-security-section";

export function AccountPage({
  mcpEnabled = false,
  mcpInstallUrl,
  guestWorkspace = false,
}: {
  mcpEnabled?: boolean;
  mcpInstallUrl?: string;
  guestWorkspace?: boolean;
}) {
  if (guestWorkspace) return <AccountForm guestWorkspace />;
  return (
    <TenantAccountForm mcpEnabled={mcpEnabled} mcpInstallUrl={mcpInstallUrl} />
  );
}

function TenantAccountForm({
  mcpEnabled,
  mcpInstallUrl,
}: {
  mcpEnabled: boolean;
  mcpInstallUrl?: string;
}) {
  const { tenant } = useTenant();
  return (
    <AccountForm
      tenant={tenant}
      mcpEnabled={mcpEnabled}
      mcpInstallUrl={mcpInstallUrl}
    />
  );
}

function AccountForm({
  tenant = null,
  guestWorkspace = false,
  mcpEnabled = false,
  mcpInstallUrl,
}: {
  tenant?: ReturnType<typeof useTenant>["tenant"];
  guestWorkspace?: boolean;
  mcpEnabled?: boolean;
  mcpInstallUrl?: string;
}) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <AccountPageSkeleton />;
  }

  if (!user) {
    return (
      <div className="text-sm text-muted-foreground">
        アカウント情報を取得できませんでした。
      </div>
    );
  }

  const content = (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="アカウント"
        description={
          guestWorkspace
            ? "プロフィールとログイン情報を管理します。"
            : "プロフィール、ログイン情報、外部サービスとの連携を管理します。"
        }
      />

      {user.review_access_expires_at ? (
        <p className="rounded-md border bg-muted p-4 text-sm">
          公開審査用アカウントです。サンプル組織内で利用できます。 利用期限：
          {formatDateTime(user.review_access_expires_at)}。
          このアカウントはMFAの対象外で、プロフィール・認証情報は変更できません。
        </p>
      ) : null}
      <section id="profile" className="flex scroll-mt-16 flex-col gap-4">
        {!user.review_access_expires_at ? (
          <AccountAvatarSection user={user} />
        ) : null}
        <AccountReadonlyInfo user={user} tenant={tenant} />
      </section>

      {!user.review_access_expires_at ? (
        <>
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-semibold">プロフィール編集</h2>
              <p className="text-sm text-muted-foreground">
                {guestWorkspace
                  ? "表示名を変更します。"
                  : "共通の名前を変更します。組織内の表示名・部署・役職は組織管理者が管理します。"}
              </p>
            </div>
            <AccountProfileForm key={user.version} user={user} />
          </section>
          <div id="credentials" className="scroll-mt-16">
            <AccountCredentialsSection
              key={`credentials:${user.email}`}
              user={user}
            />
          </div>
          {!user.demo && (
            <div id="security" className="scroll-mt-16">
              <MfaSecuritySection />
            </div>
          )}
        </>
      ) : null}
      {mcpEnabled && !user.demo ? (
        <div id="integrations" className="scroll-mt-16">
          <McpConnections installUrl={mcpInstallUrl} />
        </div>
      ) : null}
    </div>
  );
  if (guestWorkspace) return content;

  const sections = [
    { id: "profile", label: "プロフィール", icon: UserRoundIcon },
  ];
  if (!user.review_access_expires_at) {
    sections.push({
      id: "credentials",
      label: "ログイン情報",
      icon: KeyRoundIcon,
    });
    if (!user.demo)
      sections.push({
        id: "security",
        label: "追加認証",
        icon: ShieldCheckIcon,
      });
  }
  if (mcpEnabled && !user.demo)
    sections.push({ id: "integrations", label: "外部連携", icon: PlugIcon });
  const scope = [
    user.demo?.id ?? "normal",
    user.id,
    tenant?.id ?? "account",
    "account",
  ].join(":");
  return (
    <WorkspaceFrame
      template="settings"
      className="isolate gap-2 min-[1024px]:gap-4"
      navigation={
        <ContextSidebar
          key={scope}
          scope={scope}
          label="アカウント設定"
          sticky
          items={sections.map((item) => ({ ...item, href: `#${item.id}` }))}
        />
      }
    >
      {content}
    </WorkspaceFrame>
  );
}

function AccountPageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
      <Skeleton className="h-72 w-full max-w-2xl" />
    </div>
  );
}

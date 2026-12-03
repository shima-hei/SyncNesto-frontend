"use client";

import { PageHeader } from "@/components/shared/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { SectionLinks } from "@/components/shared/navigation/section-links";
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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="アカウント"
        description={
          guestWorkspace
            ? "プロフィールとログイン情報を管理します。"
            : "プロフィール、ログイン情報、外部サービスとの連携を管理します。"
        }
      />

      <SectionLinks
        sections={[
          { id: "account-profile", name: "プロフィール" },
          ...(!user.review_access_expires_at
            ? [{ id: "account-credentials", name: "ログイン情報" }]
            : []),
          ...(!user.review_access_expires_at && !user.demo
            ? [{ id: "account-security", name: "多要素認証" }]
            : []),
          ...(mcpEnabled && !user.demo
            ? [{ id: "account-integrations", name: "外部サービス連携" }]
            : []),
        ]}
      />

      {user.review_access_expires_at ? (
        <p className="rounded-md border bg-muted p-4 text-sm">
          公開審査用アカウントです。サンプル組織内で利用できます。 利用期限：
          {formatDateTime(user.review_access_expires_at)}。
          このアカウントはMFAの対象外で、プロフィール・認証情報は変更できません。
        </p>
      ) : null}
      <section
        id="account-profile"
        tabIndex={-1}
        aria-label="プロフィール"
        className="flex scroll-mt-20 flex-col gap-4"
      >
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
          <section
            id="account-credentials"
            tabIndex={-1}
            aria-label="ログイン情報"
            className="scroll-mt-20"
          >
            <AccountCredentialsSection
              key={`credentials:${user.email}`}
              user={user}
            />
          </section>
          {!user.demo ? (
            <section
              id="account-security"
              tabIndex={-1}
              aria-label="多要素認証"
              className="scroll-mt-20"
            >
              <MfaSecuritySection />
            </section>
          ) : null}
        </>
      ) : null}
      {mcpEnabled && !user.demo ? (
        <section
          id="account-integrations"
          tabIndex={-1}
          aria-label="外部サービス連携"
          className="scroll-mt-20"
        >
          <McpConnections installUrl={mcpInstallUrl} />
        </section>
      ) : null}
    </div>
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

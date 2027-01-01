export function InvitationSummary({
  invitation,
  email,
}: {
  invitation: {
    organization_name: string;
    invited_by_name: string;
    expires_at: string;
  };
  email?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold break-words">
        {invitation.organization_name}
      </h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt>招待した人</dt>
        <dd className="break-words">{invitation.invited_by_name}</dd>
        {email ? (
          <>
            <dt>招待先</dt>
            <dd className="break-all">{email}</dd>
          </>
        ) : null}
        <dt>有効期限</dt>
        <dd>
          {new Intl.DateTimeFormat("ja-JP", {
            dateStyle: "medium",
            timeStyle: "short",
          }).format(new Date(invitation.expires_at))}
        </dd>
      </dl>
    </div>
  );
}

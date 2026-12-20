"use client";

import { ActivityTimelineItem } from "@/components/shared/detail/activity-timeline-item";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldDescription,
} from "@/components/ui/field";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { listColumns } from "@/components/shared/grids/list-columns";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { RevokeAccessDialog } from "@/features/artifact-publications/components/access-controls";
import {
  invitationListProjectsProjectIdGuestInvitationsGet as list,
  invitationCreateProjectsProjectIdGuestInvitationsPost as create,
  invitationResendProjectsProjectIdGuestInvitationsInvitationIdResendPost as resend,
  invitationRevokeProjectsProjectIdGuestInvitationsInvitationIdRevokePost as revoke,
  invitationEventsProjectsProjectIdGuestInvitationsInvitationIdEventsGet as events,
} from "@/lib/api/generated/guest-invitations/guest-invitations";
import type {
  InvitationCreate,
  InvitationRead,
} from "@/lib/api/generated/model";
import {
  deliveryStateLabel,
  invitationActorLabel,
  invitationCommand,
  invitationDate,
  invitationStateLabel,
} from "../lib/invitations";

async function refreshInvitations(cache: QueryClient, projectId: number) {
  await Promise.all([
    cache.invalidateQueries({ queryKey: ["guest-invitations", projectId] }),
    cache.invalidateQueries({ queryKey: ["guest-participations", projectId] }),
  ]);
}

export function GuestInvitationForm({
  projectId,
  onCreated,
  onSending,
}: {
  projectId: number;
  onCreated: (invitationId: string) => void;
  onSending: (pending: boolean) => void;
}) {
  const id = useId();
  const emailInput = useRef<HTMLInputElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const [command, setCommand] = useState<InvitationCreate | null>(null);
  const [inputError, setInputError] = useState<string>();
  const attempt = useRef<InvitationCreate | null>(null);
  const [defaultDate] = useState(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  );
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: (input: InvitationCreate) => create(projectId, input),
    onMutate: () => onSending(true),
    onSuccess: async (invitation) => {
      await refreshInvitations(cache, projectId);
      onCreated(invitation.id);
    },
    onSettled: () => onSending(false),
  });
  useEffect(() => {
    if (command) reviewHeading.current?.focus();
    else emailInput.current?.focus();
  }, [command]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) return;
    const values = new FormData(event.currentTarget);
    const label = String(values.get("label")).trim();
    if (!label) {
      setInputError("招待先の呼び名を入力してください。");
      return;
    }
    setInputError(undefined);
    const fields = {
      email: String(values.get("email")).trim(),
      display_label: label,
      participation_expires_at: new Date(
        `${values.get("expires")}T23:59:59`,
      ).toISOString(),
    };
    if (
      !attempt.current ||
      Object.entries(fields).some(
        ([key, value]) =>
          attempt.current?.[key as keyof InvitationCreate] !== value,
      )
    )
      attempt.current = { request_id: crypto.randomUUID(), ...fields };
    setCommand(attempt.current);
  };

  return (
    <>
      <form onSubmit={submit} hidden={Boolean(command)} className="max-w-2xl">
        <FieldGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${id}-email`}>
                招待先メールアドレス
              </FieldLabel>
              <Input
                id={`${id}-email`}
                ref={emailInput}
                name="email"
                type="email"
                autoComplete="off"
                required
                maxLength={255}
                disabled={Boolean(command) || mutation.isPending}
              />
              <FieldDescription>
                招待するご本人のメールアドレスを入力してください。
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-label`}>招待先の呼び名</FieldLabel>
              <Input
                id={`${id}-label`}
                name="label"
                required
                maxLength={255}
                disabled={Boolean(command) || mutation.isPending}
              />
              <FieldDescription>
                本人の氏名は初回設定で入力します。
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-expires`}>参加期限</FieldLabel>
              <Input
                id={`${id}-expires`}
                name="expires"
                type="date"
                defaultValue={defaultDate}
                required
                disabled={Boolean(command) || mutation.isPending}
              />
              <FieldDescription>
                メールへの返答期限は参加期限とは別です。最長7日間です。
              </FieldDescription>
            </Field>
          </div>
          {inputError ? (
            <p role="alert" className="text-sm text-destructive">
              {inputError}
            </p>
          ) : null}
          <div>
            <Button type="submit">送信内容を確認</Button>
          </div>
        </FieldGroup>
      </form>
      {command ? (
        <section className="grid min-w-0 gap-4">
          <h3
            ref={reviewHeading}
            tabIndex={-1}
            className="font-medium outline-none"
          >
            送信内容
          </h3>
          <dl className="grid gap-3 text-sm">
            <div>
              <dt className="text-muted-foreground">招待先</dt>
              <dd className="break-all">{command.email}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">呼び名</dt>
              <dd className="break-words">{command.display_label}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">参加期限</dt>
              <dd>{invitationDate(command.participation_expires_at)}</dd>
            </div>
          </dl>
          <FormApiError error={mutation.error} />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => {
                mutation.reset();
                setCommand(null);
              }}
            >
              入力に戻る
            </Button>
            <Button
              type="button"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate(command)}
            >
              {mutation.isPending
                ? "招待を処理しています…"
                : "招待メールを送る"}
            </Button>
          </div>
        </section>
      ) : null}
    </>
  );
}

export function GuestInvitationsPanel({
  projectId,
  page,
  onPageChange,
  newInvitationId,
}: {
  projectId: number;
  page: number;
  onPageChange: (page: number) => void;
  newInvitationId?: string;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ["guest-invitations", projectId, page],
    queryFn: () => list(projectId, { page, page_size: 20 }),
    retry: false,
  });
  const refresh = () => refreshInvitations(cache, projectId);
  return (
    <section className="flex min-w-0 flex-col gap-4" aria-label="招待状況">
      <h2 className="text-base font-semibold">招待状況</h2>
      {newInvitationId ? (
        <p role="status" className="text-sm">
          招待を作成しました。送信状態をご確認ください。
        </p>
      ) : null}
      {query.isPending ? (
        <p role="status">招待を読み込んでいます…</p>
      ) : query.error ? (
        <DataLoadError
          resourceName="招待"
          error={query.error}
          isRetrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <EntityListTable
            projectId={projectId}
            preference="guest-invitations"
            label="ゲストの招待"
            sortParam="inviteSort"
            rows={query.data.items}
            identifier="person"
            title="person"
            pinnable="state"
            {...listColumns<InvitationRead, "person" | "state" | "expires">(
              "page",
              {
                person: {
                  label: "招待先",
                  width: 240,
                  required: true,
                  text: (row) => row.display_label + " " + row.email,
                  render: (row) => (
                    <div className="whitespace-normal break-all">
                      <p>{row.display_label}</p>
                      <p className="text-xs text-muted-foreground break-all">
                        {row.email}
                      </p>
                    </div>
                  ),
                },
                state: {
                  label: "招待・送信状態",
                  width: 164,
                  required: true,
                  text: (row) =>
                    invitationStateLabel(row.state) +
                    " " +
                    deliveryStateLabel(row.delivery_state),
                  render: (row) => (
                    <div className="whitespace-normal">
                      <Badge variant="secondary">
                        {invitationStateLabel(row.state)}
                      </Badge>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {deliveryStateLabel(row.delivery_state)}
                      </p>
                    </div>
                  ),
                },
                expires: {
                  label: "返答・参加期限",
                  width: 229,
                  text: (row) =>
                    invitationDate(row.expires_at) +
                    " 参加：" +
                    invitationDate(row.participation_expires_at),
                  sortBy: (row) => row.expires_at,
                  render: (row) => (
                    <div className="whitespace-normal">
                      <p>{invitationDate(row.expires_at)}</p>
                      <p className="text-xs text-muted-foreground">
                        参加：{invitationDate(row.participation_expires_at)}
                      </p>
                    </div>
                  ),
                },
              },
            )}
            getRowProps={(row) => ({
              "data-state": row.id === newInvitationId ? "selected" : undefined,
            })}
            actionWidth={222}
            rowActions={(row) => (
              <InvitationActions
                row={row}
                projectId={projectId}
                onRefresh={refresh}
                showEvents={expanded.has(row.id)}
                onToggle={() =>
                  setExpanded((previous) => {
                    const next = new Set(previous);
                    if (next.has(row.id)) next.delete(row.id);
                    else next.add(row.id);
                    return next;
                  })
                }
              />
            )}
            rowDetails={(row) =>
              expanded.has(row.id) && (
                <InvitationHistory row={row} projectId={projectId} />
              )
            }
            emptyMessage="まだ招待はありません。"
          />
          <DataPagination
            page={page}
            pageSize={20}
            total={query.data.total}
            currentCount={query.data.items.length}
            onPageChange={onPageChange}
          />
        </>
      )}
    </section>
  );
}

function InvitationActions({
  row,
  projectId,
  onRefresh,
  showEvents,
  onToggle,
}: {
  row: InvitationRead;
  projectId: number;
  onRefresh: () => Promise<unknown>;
  showEvents: boolean;
  onToggle: () => void;
}) {
  const attempt = useRef<ReturnType<typeof invitationCommand> | null>(null);
  const sending = useMutation({
    mutationFn: () => {
      if (attempt.current?.version !== row.version)
        attempt.current = invitationCommand(row);
      return resend(projectId, row.id, attempt.current!);
    },
    onSuccess: async () => {
      attempt.current = null;
      await onRefresh();
    },
  });

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {row.state === "pending" ? (
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={sending.isPending}
              onClick={() => sending.mutate()}
            >
              再送する
            </Button>
            <RevokeAccessDialog
              label="招待を取り消す"
              description="この招待と確認中のリンクを無効にします。既に受諾済みの参加資格はここでは停止できません。"
              version={row.version}
              onConfirm={(data) => revoke(projectId, row.id, data)}
              onRefresh={onRefresh}
            />
          </>
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={showEvents}
          onClick={onToggle}
        >
          {showEvents ? "履歴を閉じる" : "履歴"}
        </Button>
      </div>
      <FormApiError error={sending.error} />
    </>
  );
}
function InvitationHistory({
  row,
  projectId,
}: {
  row: InvitationRead;
  projectId: number;
}) {
  const [eventPage, setEventPage] = useState(1);
  const query = useQuery({
    queryKey: [
      "guest-invitation-events",
      projectId,
      row.id,
      row.version,
      eventPage,
    ],
    queryFn: () =>
      events(projectId, row.id, { page: eventPage, page_size: 20 }),

    retry: false,
  });
  const eventLabel = (kind: string) =>
    ({
      created: "招待を作成",
      resent: "新リンクで再送",
      delivery_sent: "送信を受付",
      delivery_unknown: "送信結果不明",
      delivery_failed: "送信失敗",
      registered: "本人が初回設定",
      accepted: "本人が参加",
      declined: "参加を辞退",
      revoked: "招待を取消",
      expired: "招待期限切れ",
    })[kind] ?? "招待の記録";

  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-medium">{row.display_label}への招待履歴</h3>
      {query.isPending ? (
        <p>履歴を読み込んでいます…</p>
      ) : query.error ? (
        <DataLoadError
          resourceName="招待履歴"
          error={query.error}
          isRetrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <ol aria-label="招待履歴" className="min-w-0 ps-1">
            {query.data.items.map((event) => (
              <ActivityTimelineItem
                key={event.id}
                actorLabel={invitationActorLabel(event)}
                occurredAt={event.occurred_at}
                timeLabel={invitationDate(event.occurred_at)}
                actionLabel={eventLabel(event.kind)}
                description={
                  event.reason ? (
                    <span className="basis-full whitespace-pre-wrap text-muted-foreground">
                      {event.reason}
                    </span>
                  ) : undefined
                }
              />
            ))}
          </ol>
          <DataPagination
            page={eventPage}
            pageSize={20}
            total={query.data.total}
            currentCount={query.data.items.length}
            onPageChange={setEventPage}
          />
        </>
      )}
    </div>
  );
}

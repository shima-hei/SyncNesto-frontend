"use client";

import { useDialogReturnFocus } from "@/components/shared/dialogs/use-dialog-return-focus";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { useListReturnKey } from "@/hooks/use-list-return-focus";
import { useGuestHistoryReturn } from "../hooks/use-guest-history-return";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import {
  guestHistoryKey,
  guestHistoryScope,
  guestHistoryTarget,
  type HistoryTab,
} from "../lib/guest-history";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { listColumns } from "@/components/shared/grids/list-columns";
import { onGridDialogEscape } from "@/components/shared/grids/use-table-grid";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import {
  MutationFeedback,
  mutationFailure,
} from "@/components/shared/forms/mutation-feedback";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { PaginatedEmptyState } from "@/components/shared/navigation/paginated-empty-state";
import { displayDate } from "@/features/artifact-releases/lib/display";
import type {
  GuestParticipationRead,
  GuestPublicationGrantRead,
  PublicationGrantRead,
  PublicationEventRead,
  PublicationPublish,
  PublicationRead,
  PublicationRevoke,
} from "@/lib/api/generated/model";
import {
  addGrants,
  listEvents,
  listGrants,
  listParticipations,
  listParticipationGrants,
  updateParticipationExpiry,
  listRecipients,
  publishPublication,
  revokeGrant,
  revokeParticipation,
  withdrawPublication,
} from "../lib/access-api";
import { ParticipationDecisions } from "./participation-decisions";
import { readPublication } from "../lib/api";

export const publicationStateLabel = (state: string) =>
  ({ prepared: "未公開", published: "公開中", withdrawn: "公開停止" })[state] ??
  state;
const participationLabel = (state: string) =>
  ({ active: "有効", revoked: "失効済み", expired: "期限切れ" })[state] ??
  state;
const eventLabel = (kind: string) =>
  ({
    published: "公開を確定",
    publication_published: "公開中へ変更",
    grants_added: "公開相手を追加",
    grant_created: "閲覧を許可",
    grant_revoked: "閲覧許可を失効",
    participation_created: "参加資格を登録",
    participation_revoked: "参加資格を失効",
    publication_withdrawn: "公開停止へ変更",
    withdrawn: "公開全体を停止",
  })[kind] ?? "公開許可の記録";
const reasonLabel = (reason: string | null | undefined) =>
  ({
    source_deleted: "元の情報が削除されたため",
    source_purged: "元の情報が完全削除されたため",
    user_unavailable: "本人の利用停止・削除のため",
    internal_membership_created: "同じ組織の社内メンバーになったため",
    project_deleted: "プロジェクトが削除されたため",
    tenant_unavailable: "組織の利用が停止されたため",
    publication_withdrawn: "公開全体が停止されたため",
    confirmed_publication: "固定内容と公開相手を確認",
  })[reason ?? ""] ??
  reason ??
  "—";

const eventActor = (event: PublicationEventRead) =>
  event.actor_kind === "system_guard"
    ? "システムによる停止・記録"
    : `${event.actor_label ?? "記録された本人"}（ID ${event.actor_id}）`;
export function RevokeAccessDialog({
  label,
  description,
  version,
  onConfirm,
  onRefresh,
}: {
  label: string;
  description: string;
  version: number;
  onConfirm: (data: PublicationRevoke) => Promise<unknown>;
  onRefresh: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const attempt = useRef<PublicationRevoke | null>(null);
  const mutation = useMutation({
    mutationFn: () => {
      if (
        !attempt.current ||
        attempt.current.reason !== reason.trim() ||
        attempt.current.version !== version
      ) {
        attempt.current = {
          request_id: crypto.randomUUID(),
          version,
          reason: reason.trim(),
        };
      }
      return onConfirm(attempt.current);
    },
    onSuccess: async () => {
      await onRefresh();
      setOpen(false);
      setReason("");
      attempt.current = null;
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) {
          setOpen(next);
          if (!next) mutation.reset();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor={reasonId}>理由</FieldLabel>
          <Textarea
            id={reasonId}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={1000}
          />
        </Field>
        <FormApiError error={mutation.error} />
        {mutation.error ? (
          <Button variant="outline" onClick={() => void onRefresh()}>
            入力を残して最新状態を確認
          </Button>
        ) : null}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={mutation.isPending}
            onClick={() => setOpen(false)}
          >
            戻る
          </Button>
          <Button
            variant="destructive"
            disabled={!reason.trim() || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "処理中…" : label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type SelectedRecipient = {
  participant: GuestParticipationRead;
  expires: string;
};
const defaultExpiry = (limit: string) => {
  const date = new Date(Math.min(Date.parse(limit), Date.now() + 86_400_000));
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
};

export function PublicationAccessPanel({
  projectId,
  publication,
  fullContentReady,
}: {
  projectId: number;
  publication: PublicationRead;
  fullContentReady: boolean;
}) {
  const cache = useQueryClient();
  const [recipientPage, setRecipientPage] = useUrlFilterState(
    "recipientPage",
    1,
  );
  const [filteredPage, setFilteredPage] = useState(1);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  // A recipient name and the page of its search results stay inside this panel.
  const page = search ? filteredPage : recipientPage;
  const [selected, setSelected] = useState<Record<string, SelectedRecipient>>(
    {},
  );
  const [ack, setAck] = useState(false);
  const [downloadAllowed, setDownloadAllowed] = useState(false);
  const [commentAllowed, setCommentAllowed] = useState(false);
  const [confirmation, setConfirmation] = useState<PublicationPublish | null>(
    null,
  );
  const identity = publication.content.id;
  const state = publication.state ?? "prepared";
  const [grantPage, setGrantPage] = useUrlFilterState("grantPage", 1);
  const [eventPage, setEventPage] = useUrlFilterState("eventPage", 1);
  const recipients = useQuery({
    queryKey: [
      "publication-access",
      projectId,
      identity,
      "recipients",
      search,
      page,
    ],
    queryFn: () =>
      listRecipients(projectId, { q: search, page, page_size: 20 }),
    enabled: state !== "withdrawn",
    retry: false,
  });
  const grants = useQuery({
    queryKey: ["publication-access", projectId, identity, "grants", grantPage],
    queryFn: () =>
      listGrants(projectId, identity, { page: grantPage, page_size: 20 }),
    retry: false,
  });
  const events = useQuery({
    queryKey: ["publication-access", projectId, identity, "events", eventPage],
    queryFn: () =>
      listEvents(projectId, identity, { page: eventPage, page_size: 20 }),
    retry: false,
  });
  const refresh = async () => {
    await Promise.all([
      cache.invalidateQueries({
        queryKey: ["publication-access", projectId, identity],
      }),
      cache.invalidateQueries({
        queryKey: ["publication", projectId, identity],
      }),
      cache.invalidateQueries({ queryKey: ["publications", projectId] }),
    ]);
  };
  const mutation = useMutation({
    retry: false,
    mutationFn: () => {
      if (!confirmation) throw new Error("公開内容を確認してください");
      return confirmation.expected_state === "published"
        ? addGrants(projectId, identity, confirmation)
        : publishPublication(projectId, identity, confirmation);
    },
    onSuccess: async () => {
      await refresh();
      setConfirmation(null);
      setSelected({});
      setAck(false);
      setDownloadAllowed(false);
      setCommentAllowed(false);
    },
  });
  const outcomeUnknown =
    mutation.isError && mutationFailure(mutation.error) === "unknown";
  const reconcilePublication = useMutation({
    mutationFn: () => readPublication(projectId, identity),
    onSuccess: async (latest) => {
      const expectedVersion =
        confirmation?.publication_version ?? publication.publication_version;
      cache.setQueryData(["publication", projectId, identity], latest);
      await refresh();
      if (latest.publication_version !== expectedVersion) {
        setSelected({});
        setDownloadAllowed(false);
        setCommentAllowed(false);
      }
      mutation.reset();
      setConfirmation(null);
      setAck(false);
    },
  });
  const checkPublication = (
    <Button
      variant="outline"
      disabled={reconcilePublication.isPending}
      onClick={() => reconcilePublication.mutate()}
    >
      公開結果を確認
    </Button>
  );
  const values = Object.values(selected);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);
  const valid =
    values.length > 0 &&
    values.length <= 20 &&
    values.every(
      ({ participant, expires }) =>
        Number.isFinite(Date.parse(expires)) &&
        Date.parse(expires) > now &&
        Date.parse(expires) <= Date.parse(participant.expires_at),
    );
  const prepare = () => {
    mutation.reset();
    setConfirmation({
      request_id: crypto.randomUUID(),
      expected_state: state === "published" ? "published" : "prepared",
      publication_version: publication.publication_version ?? 1,
      public_digest: publication.content.public_digest,
      confirmed_full_content: true,
      recipients: values.map(({ participant, expires }) => ({
        participation_id: participant.id,
        version: participant.version,
        expires_at: new Date(expires).toISOString(),
        download_allowed: downloadAllowed,
        comment_allowed: commentAllowed,
      })),
    });
  };
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>3. 公開先と期限を指定</CardTitle>
          <CardDescription>
            指定した本人だけが、この固定本文と添付一覧を閲覧できます。公開は合意・正式承認とは別です。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex min-w-0 flex-col gap-4">
          <Badge variant="secondary" role="status" aria-atomic="true">
            {publicationStateLabel(state)}
          </Badge>
          {state === "withdrawn" ? (
            <Alert>
              <AlertTitle>この版の公開は停止しました</AlertTitle>
              <AlertDescription>
                同じ版を再公開しません。再度共有する場合は、新しい公開準備版を作ります。
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  setSearch(q);
                  setFilteredPage(1);
                  setRecipientPage(1);
                }}
              >
                <Field className="min-w-48 flex-1">
                  <FieldLabel htmlFor="publication-recipient-search">
                    公開相手を検索
                  </FieldLabel>
                  <Input
                    id="publication-recipient-search"
                    value={q}
                    onChange={(event) => setQ(event.target.value)}
                    placeholder="参加時の表示名"
                    maxLength={200}
                  />
                </Field>
                <Button type="submit" variant="outline">
                  検索
                </Button>
              </form>
              {recipients.isPending ? (
                <Skeleton className="h-24" />
              ) : recipients.error ? (
                <DataLoadError
                  resourceName="公開先候補"
                  error={recipients.error}
                  isRetrying={recipients.isFetching}
                  onRetry={() => void recipients.refetch()}
                />
              ) : (
                <>
                  {!recipients.data.items.length ? (
                    <p className="text-sm text-muted-foreground">
                      公開先を選ぶには、案件のメンバー画面で外部の関係者を招待し、本人の参加が完了する必要があります。
                    </p>
                  ) : (
                    <EntityListTable
                      projectId={projectId}
                      preference="publication-recipients"
                      label="公開先候補"
                      sortParam="recipientSort"
                      rows={recipients.data.items}
                      identifier="person"
                      title="person"
                      pinnable="expires"
                      {...listColumns<
                        GuestParticipationRead,
                        "person" | "expires"
                      >("page", {
                        person: {
                          label: "相手",
                          width: 232,
                          required: true,
                          text: (part) => part.display_label,
                          render: (part) => (
                            <div className="whitespace-normal break-words">
                              {part.display_label}
                            </div>
                          ),
                        },
                        expires: {
                          label: "参加期限",
                          width: 201,
                          required: true,
                          text: (part) => displayDate(part.expires_at),
                          sortBy: (part) => part.expires_at,
                        },
                      })}
                      actionLabel="選択"
                      actionWidth={74}
                      rowActions={(part) => (
                        <Checkbox
                          aria-label={`${part.display_label}を公開先に選択`}
                          checked={!!selected[part.id]}
                          disabled={!selected[part.id] && values.length >= 20}
                          onCheckedChange={(checked) => {
                            setAck(false);
                            setSelected((previous) => {
                              const next = { ...previous };
                              if (checked === true)
                                next[part.id] = {
                                  participant: part,
                                  expires: defaultExpiry(part.expires_at),
                                };
                              else delete next[part.id];
                              return next;
                            });
                          }}
                        />
                      )}
                      emptyMessage="公開先の候補はありません。"
                    />
                  )}
                  <DataPagination
                    page={page}
                    pageSize={20}
                    total={recipients.data.total}
                    currentCount={recipients.data.items.length}
                    onPageChange={search ? setFilteredPage : setRecipientPage}
                  />
                </>
              )}
              <FieldGroup>
                {values.map(({ participant, expires }) => (
                  <Field key={participant.id}>
                    <FieldLabel htmlFor={`expiry-${participant.id}`}>
                      {participant.display_label}への公開期限
                    </FieldLabel>
                    <Input
                      id={`expiry-${participant.id}`}
                      type="datetime-local"
                      value={expires}
                      onChange={(event) => {
                        setAck(false);
                        setSelected((previous) => ({
                          ...previous,
                          [participant.id]: {
                            participant,
                            expires: event.target.value,
                          },
                        }));
                      }}
                    />
                    <FieldDescription>
                      参加期限以内の日時を指定します。
                    </FieldDescription>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setAck(false);
                        setSelected((previous) => {
                          const next = { ...previous };
                          delete next[participant.id];
                          return next;
                        });
                      }}
                    >
                      選択を解除
                    </Button>
                  </Field>
                ))}
              </FieldGroup>
              <Field orientation="horizontal">
                <Checkbox
                  id="publication-comment-allowed"
                  checked={commentAllowed}
                  onCheckedChange={(value) => {
                    setCommentAllowed(value === true);
                    setAck(false);
                  }}
                />
                <FieldLabel htmlFor="publication-comment-allowed">
                  選択したゲストに共有コメントの投稿・返信を許可
                </FieldLabel>
              </Field>
              <Field orientation="horizontal">
                <Checkbox
                  id="publication-download-allowed"
                  checked={downloadAllowed}
                  onCheckedChange={(value) => {
                    setDownloadAllowed(value === true);
                    setAck(false);
                  }}
                />
                <FieldLabel htmlFor="publication-download-allowed">
                  選択したゲストに添付ファイルのダウンロードを許可
                </FieldLabel>
              </Field>
              <Field orientation="horizontal">
                <Checkbox
                  id="publication-full-ack"
                  checked={ack}
                  onCheckedChange={(value) => setAck(value === true)}
                  disabled={!fullContentReady}
                />
                <FieldLabel
                  htmlFor="publication-full-ack"
                  className="peer-disabled:opacity-70"
                >
                  本文全体・設計・テストデータ・全添付構成を確認し、この相手への公開に問題がないことを確認しました
                </FieldLabel>
              </Field>
              {!fullContentReady ? (
                <p role="status" className="text-sm text-muted-foreground">
                  本文とテスト内容の表示が揃うまで公開操作はできません。
                </p>
              ) : null}
              {values.length && !valid ? (
                <p role="alert" className="text-sm text-destructive">
                  公開期限を未来かつ参加期限以内に設定してください。
                </p>
              ) : null}
            </>
          )}
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2">
          {state !== "withdrawn" ? (
            <>
              {outcomeUnknown ? (
                <>
                  {checkPublication}
                  <FormApiError error={reconcilePublication.error} />
                </>
              ) : (
                <Button
                  disabled={!ack || !valid || !fullContentReady}
                  onClick={prepare}
                >
                  {state === "published"
                    ? "公開相手の追加を確認"
                    : "公開する内容と相手を確認"}
                </Button>
              )}
              {state === "published" ? (
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        new URL(
                          `/shared/publications/${identity}`,
                          window.location.origin,
                        ).href,
                      );
                      toast.success(
                        "共有用リンクをコピーしました。許可された本人のログインが必要です。",
                      );
                    } catch {
                      toast.error("リンクをコピーできませんでした。");
                    }
                  }}
                >
                  共有用リンクをコピー
                </Button>
              ) : null}
              <RevokeAccessDialog
                label="公開全体を停止"
                description="全員の閲覧許可を停止し、同じ版は再公開しません。社内の固定内容・履歴は残ります。"
                version={publication.publication_version ?? 1}
                onConfirm={(data) =>
                  withdrawPublication(projectId, identity, data)
                }
                onRefresh={refresh}
              />
            </>
          ) : null}
        </CardFooter>
      </Card>
      <Dialog
        open={!!confirmation}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending && !reconcilePublication.isPending)
            setConfirmation(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>公開内容の最終確認</DialogTitle>
            <DialogDescription>
              指定したゲストが固定本文と採用済み添付を閲覧できるようになります。
            </DialogDescription>
          </DialogHeader>
          <p className="font-semibold">{publication.content.title}</p>
          <p className="text-sm">
            {publication.content.node_count}部分の本文全体・添付
            {publication.content.files.length}件
          </p>
          <ul className="flex flex-col gap-1 text-sm">
            {publication.content.files.map((file) => (
              <li key={file.id}>{file.filename}</li>
            ))}
          </ul>
          <ul className="flex flex-col gap-2 text-sm">
            {confirmation?.recipients.map((recipient) => (
              <li key={recipient.participation_id}>
                {
                  selected[recipient.participation_id]?.participant
                    .display_label
                }
                ：{displayDate(recipient.expires_at)}まで
                <p className="text-xs text-muted-foreground">
                  {recipient.comment_allowed
                    ? "コメント投稿可"
                    : "コメント閲覧のみ"}
                  ・
                  {recipient.download_allowed
                    ? "ダウンロード可"
                    : "ダウンロード不可"}
                </p>
              </li>
            ))}
          </ul>
          <MutationFeedback
            state={
              mutation.isPending || reconcilePublication.isPending
                ? "pending"
                : outcomeUnknown
                  ? "unknown"
                  : "idle"
            }
            label={
              reconcilePublication.isPending
                ? "公開結果を確認中…"
                : mutation.isPending
                  ? "公開処理中…"
                  : outcomeUnknown
                    ? "公開結果を確認してください。"
                    : undefined
            }
          />
          <FormApiError
            error={outcomeUnknown ? reconcilePublication.error : mutation.error}
          />
          {outcomeUnknown ? (
            checkPublication
          ) : mutation.error ? (
            <Button
              variant="outline"
              onClick={async () => {
                await refresh();
                setConfirmation(null);
                setAck(false);
              }}
            >
              入力を残して再確認へ戻る
            </Button>
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={mutation.isPending || reconcilePublication.isPending}
              onClick={() => setConfirmation(null)}
            >
              戻る
            </Button>
            <Button
              disabled={
                mutation.isPending || outcomeUnknown || !fullContentReady
              }
              onClick={() => mutation.mutate()}
            >
              {mutation.isPending ? "処理中…" : "確認した内容を公開する"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <section
        className="flex min-w-0 flex-col gap-3"
        aria-label="公開許可の一覧"
      >
        <h3 className="font-semibold">公開相手と許可の状態</h3>
        {grants.isPending ? (
          <Skeleton className="h-20" />
        ) : grants.error ? (
          <DataLoadError
            resourceName="公開許可"
            error={grants.error}
            isRetrying={grants.isFetching}
            onRetry={() => void grants.refetch()}
          />
        ) : (
          <>
            <EntityListTable
              projectId={projectId}
              preference="publication-grants"
              label="閲覧許可"
              sortParam="grantSort"
              rows={grants.data.items}
              identifier="person"
              title="person"
              pinnable="state"
              {...listColumns<
                PublicationGrantRead,
                "person" | "state" | "scope"
              >("page", {
                person: {
                  label: "相手",
                  width: 200,
                  required: true,
                  text: (grant) => grant.display_label,
                  render: (grant) => (
                    <div className="whitespace-normal break-words">
                      {grant.display_label}
                    </div>
                  ),
                },
                state: {
                  label: "状態・期限",
                  width: 203,
                  required: true,
                  text: (grant) =>
                    participationLabel(grant.effective_status) +
                    " " +
                    displayDate(grant.expires_at) +
                    "まで",
                  render: (grant) => (
                    <div className="whitespace-normal">
                      {participationLabel(grant.effective_status)}
                      <p className="text-xs text-muted-foreground">
                        {displayDate(grant.expires_at)}まで
                      </p>
                    </div>
                  ),
                },
                scope: {
                  label: "許可の範囲",
                  width: 220,
                  required: true,
                  text: (grant) =>
                    [
                      grant.decision_only
                        ? "判断依頼に付随する共有"
                        : "資料の共有",
                      grant.comment_allowed ? "投稿可" : "閲覧のみ",
                      grant.download_allowed === false
                        ? "ダウンロード不可"
                        : "ダウンロード可",
                    ].join("・"),
                  render: (grant) => (
                    <div className="whitespace-normal">
                      <p className="text-xs text-muted-foreground">
                        {grant.decision_only
                          ? "判断依頼に付随する共有"
                          : "資料の共有"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {grant.comment_allowed ? "投稿可" : "閲覧のみ"}・
                        {grant.download_allowed === false
                          ? "ダウンロード不可"
                          : "ダウンロード可"}
                      </p>
                    </div>
                  ),
                },
              })}
              actionWidth={236}
              rowActions={(grant) => (
                <div className="whitespace-normal break-words [&_button]:h-auto [&_button]:max-w-full [&_button]:whitespace-normal">
                  {grant.status === "active" ? (
                    <RevokeAccessDialog
                      label={`${grant.display_label}への許可を停止`}
                      description="この許可だけを停止します。他の相手への許可には影響しません。"
                      version={grant.version}
                      onConfirm={(data) =>
                        revokeGrant(projectId, identity, grant.id, data)
                      }
                      onRefresh={refresh}
                    />
                  ) : (
                    reasonLabel(grant.revocation_reason)
                  )}
                </div>
              )}
              emptyMessage="閲覧許可はまだありません。"
            />

            <DataPagination
              page={grantPage}
              pageSize={20}
              total={grants.data.total}
              currentCount={grants.data.items.length}
              onPageChange={setGrantPage}
            />
          </>
        )}
      </section>
      <section
        className="flex min-w-0 flex-col gap-3"
        aria-label="公開と失効の業務履歴"
      >
        <h3 className="font-semibold">公開・失効の履歴</h3>
        {events.isPending ? (
          <Skeleton className="h-20" />
        ) : events.error ? (
          <DataLoadError
            resourceName="公開履歴"
            error={events.error}
            isRetrying={events.isFetching}
            onRetry={() => void events.refetch()}
          />
        ) : (
          <>
            <EntityListTable
              projectId={projectId}
              preference="publication-events"
              label="閲覧許可の記録"
              sortParam="eventSort"
              rows={events.data.items}
              identifier="time"
              title="action"
              pinnable="action"
              {...listColumns<
                PublicationEventRead,
                "time" | "action" | "reason"
              >("page", {
                time: {
                  label: "日時",
                  width: 194,
                  required: true,
                  text: (event) => displayDate(event.occurred_at),
                  sortBy: (event) => event.occurred_at,
                },
                action: {
                  label: "操作・判断者",
                  width: 263,
                  required: true,
                  text: (event) =>
                    eventLabel(event.event_kind) + " " + eventActor(event),
                  render: (event) => (
                    <div className="whitespace-normal break-words">
                      {eventLabel(event.event_kind)}
                      <p className="text-xs text-muted-foreground">
                        {eventActor(event)}
                      </p>
                    </div>
                  ),
                },
                reason: {
                  label: "理由",
                  width: 278,
                  text: (event) => reasonLabel(event.reason),
                  render: (event) => (
                    <div className="whitespace-normal break-words">
                      {reasonLabel(event.reason)}
                    </div>
                  ),
                },
              })}
              emptyMessage="閲覧許可の記録はありません。"
            />
            <DataPagination
              page={eventPage}
              pageSize={20}
              total={events.data.total}
              currentCount={events.data.items.length}
              onPageChange={setEventPage}
            />
          </>
        )}
      </section>
    </div>
  );
}

export function GuestParticipationsPanel({
  projectId,
  canManage,
  active,
}: {
  projectId: number;
  canManage: boolean;
  active: boolean;
}) {
  const [page, setPage] = useUrlFilterState("guestPage", 1);
  const panel = useRef<HTMLElement>(null);
  const dialogFocus = useDialogReturnFocus();
  const readKey = useListReturnKey(guestHistoryScope(projectId));
  const [history, setHistory] = useState<{
    id: string;
    tab: HistoryTab;
    pages: Record<HistoryTab, number>;
    restore?: boolean;
  }>();
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ["guest-participations", projectId, page],
    queryFn: () => listParticipations(projectId, { page, page_size: 20 }),
    enabled: canManage,
    retry: false,
  });
  const selected =
    active && query.isSuccess
      ? query.data.items.find((row) => row.id === history?.id)
      : undefined;
  const restore = useEffectEvent(() => {
    const key = readKey();
    if (
      !key ||
      !active ||
      !panel.current ||
      !query.isSuccess ||
      query.isFetching ||
      history
    )
      return;
    const target = guestHistoryTarget(key, query.data.items);
    const trigger =
      target &&
      Array.from(
        panel.current.querySelectorAll<HTMLButtonElement>(
          "button[data-guest-history]",
        ),
      ).find((button) => button.dataset.guestHistory === target.id);
    if (
      !trigger ||
      !target ||
      (document.activeElement && panel.current.contains(document.activeElement))
    ) {
      readKey(true);
      return;
    }
    dialogFocus.remember(trigger);
    setHistory({
      id: target.id,
      tab: target.tab,
      pages: { grants: 1, decisions: 1, [target.tab]: target.page },
      restore: true,
    });
  });
  useEffect(() => {
    if (
      !active ||
      !canManage ||
      !query.isSuccess ||
      query.isFetching ||
      !readKey()
    )
      return;
    // Wait for the authorized rows and their dialog triggers to be mounted.
    const frame = requestAnimationFrame(() => restore());
    return () => cancelAnimationFrame(frame);
  }, [
    active,
    canManage,
    query.isSuccess,
    query.isFetching,
    query.data,
    readKey,
  ]);
  if (!canManage) return null;
  return (
    <section
      ref={panel}
      className="flex min-w-0 flex-col gap-3"
      aria-label="外部ゲストの参加資格"
    >
      <h2 className="text-base font-semibold">外部ゲストの参加資格</h2>
      <p className="text-sm text-muted-foreground">
        参加資格と資料ごとの閲覧許可は別です。ここでは参加資格全体を失効できます。再参加しても以前の閲覧許可は復活しません。
      </p>
      {query.isPending ? (
        <Skeleton className="h-20" />
      ) : query.error ? (
        <DataLoadError
          resourceName="外部参加資格"
          error={query.error}
          isRetrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      ) : page > 1 && !query.data.items.length ? (
        <PaginatedEmptyState
          page={page}
          total={query.data.total}
          message="登録された外部参加資格はありません。"
          isFetching={query.isFetching}
          onPageChange={setPage}
        />
      ) : (
        <>
          <EntityListTable
            projectId={projectId}
            preference="guest-participations"
            label="外部ゲストの参加資格"
            sortParam="guestSort"
            rows={query.data.items}
            identifier="person"
            title="person"
            pinnable="state"
            {...listColumns<
              GuestParticipationRead,
              "person" | "state" | "expires"
            >("page", {
              person: {
                label: "本人・世代",
                width: 248,
                required: true,
                text: (part) =>
                  part.display_label + "・参加" + part.generation + "回目",
                render: (part) => (
                  <div className="whitespace-normal break-words">
                    {part.display_label}・参加{part.generation}回目
                  </div>
                ),
              },
              state: {
                label: "状態",
                width: 114,
                required: true,
                text: (part) => participationLabel(part.effective_status),
              },
              expires: {
                label: "参加期限",
                width: 198,
                text: (part) => displayDate(part.expires_at),
                sortBy: (part) => part.expires_at,
              },
            })}
            actionWidth={334}
            rowActions={(part) => (
              <div className="flex flex-wrap items-center gap-2 whitespace-normal break-words [&_button]:h-auto [&_button]:max-w-full [&_button]:whitespace-normal">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-guest-history={part.id}
                  onClick={(event) => {
                    dialogFocus.remember(event.currentTarget);
                    setHistory({
                      id: part.id,
                      tab: "grants",
                      pages: { grants: 1, decisions: 1 },
                    });
                  }}
                >
                  共有資料・判断履歴
                </Button>
                {part.effective_status === "active" && (
                  <ParticipationExpiryDialog
                    key={part.version}
                    projectId={projectId}
                    participant={part}
                    onRefresh={() => query.refetch()}
                  />
                )}
                {part.status === "active" ? (
                  <RevokeAccessDialog
                    label={`${part.display_label}の参加を失効`}
                    description="この参加世代への閲覧許可もすべて失効します。"
                    version={part.version}
                    onConfirm={(data) =>
                      revokeParticipation(projectId, part.id, data)
                    }
                    onRefresh={async () => {
                      await Promise.all([
                        query.refetch(),
                        cache.invalidateQueries({
                          queryKey: [
                            "guest-participation-grants",
                            projectId,
                            part.id,
                          ],
                        }),
                      ]);
                    }}
                  />
                ) : (
                  reasonLabel(part.revocation_reason)
                )}
              </div>
            )}
            emptyMessage="登録された外部参加資格はありません。"
          />

          <DataPagination
            page={page}
            pageSize={20}
            total={query.data.total}
            currentCount={query.data.items.length}
            onPageChange={setPage}
          />
        </>
      )}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) {
            readKey(true);
            setHistory(undefined);
          }
        }}
      >
        {selected && history && (
          <DialogContent
            onOpenAutoFocus={(event) => {
              if (
                history.restore &&
                event.currentTarget instanceof HTMLElement
              ) {
                event.preventDefault();
                event.currentTarget.focus();
              }
            }}
            onCloseAutoFocus={dialogFocus.onCloseAutoFocus}
            onEscapeKeyDown={onGridDialogEscape}
            className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl"
          >
            <DialogHeader>
              <DialogTitle className="pr-8 leading-snug wrap-anywhere">
                {selected.display_label}の共有資料・判断履歴
              </DialogTitle>
              <DialogDescription>
                参加{selected.generation}回目
              </DialogDescription>
            </DialogHeader>
            <Tabs
              defaultValue={history.tab}
              key={selected.id}
              onValueChange={() => readKey(true)}
            >
              <TabsList aria-label="ゲストの共有と判断">
                <TabsTrigger value="grants">共有資料</TabsTrigger>
                <TabsTrigger value="decisions">判断依頼</TabsTrigger>
              </TabsList>
              <TabsContent value="grants">
                <ParticipationGrants
                  projectId={projectId}
                  participationId={selected.id}
                  page={history.pages.grants}
                  onPageChange={(grants) =>
                    setHistory({
                      ...history,
                      pages: { ...history.pages, grants },
                    })
                  }
                />
              </TabsContent>
              <TabsContent value="decisions">
                <ParticipationDecisions
                  projectId={projectId}
                  participationId={selected.id}
                  page={history.pages.decisions}
                  onPageChange={(decisions) =>
                    setHistory({
                      ...history,
                      pages: { ...history.pages, decisions },
                    })
                  }
                />
              </TabsContent>
            </Tabs>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}

function ParticipationGrants({
  projectId,
  participationId,
  page,
  onPageChange,
}: {
  projectId: number;
  participationId: string;
  page: number;
  onPageChange: (page: number) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const query = useQuery({
    queryKey: ["guest-participation-grants", projectId, participationId, page],
    queryFn: ({ signal }) =>
      listParticipationGrants(
        projectId,
        participationId,
        { page, page_size: 20 },
        { signal },
      ),
    retry: false,
  });
  const remember = useGuestHistoryReturn(
    root,
    projectId,
    participationId,
    "grants",
    page,
    query.isSuccess && !query.isFetching,
  );
  const keyFor = (grant: GuestPublicationGrantRead) =>
    guestHistoryKey(participationId, "grants", page, grant.id);
  if (query.isError)
    return (
      <DataLoadError
        resourceName="共有資料"
        error={query.error}
        isRetrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  if (!query.data) return <Skeleton className="h-16" />;
  if (!query.data.items.length)
    return (
      <PaginatedEmptyState
        page={page}
        total={query.data.total}
        message="共有された資料はありません。"
        isFetching={query.isFetching}
        onPageChange={onPageChange}
      />
    );
  return (
    <div ref={root} className="grid min-w-0 gap-3">
      <EntityListTable
        projectId={projectId}
        preference="guest-grants"
        onNavigate={(grant) => remember(keyFor(grant))}
        label="共有資料"
        sortParam="guestGrantSort"
        rows={query.data.items}
        identifier="title"
        title="title"
        pinnable="state"
        {...listColumns<GuestPublicationGrantRead, "title" | "state">("page", {
          title: {
            label: "固定版",
            width: 270,
            required: true,
            text: (grant) =>
              grant.publication_title +
              " " +
              displayDate(grant.captured_at) +
              "の版",
            render: (grant) => (
              <div className="whitespace-normal break-words">
                <Link
                  href={`/projects/joined/${projectId}/artifact-publications?publication=${grant.publication_id}`}
                  data-list-return={keyFor(grant)}
                  onNavigate={() => remember(keyFor(grant))}
                  className="underline underline-offset-4"
                >
                  {grant.publication_title}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {displayDate(grant.captured_at)}の版
                </p>
              </div>
            ),
          },
          state: {
            label: "許可の状態",
            width: 190,
            required: true,
            text: (grant) =>
              participationLabel(grant.effective_status) +
              " " +
              (grant.decision_only ? "判断依頼に付随する共有" : "資料の共有"),
            render: (grant) => (
              <div className="whitespace-normal">
                {participationLabel(grant.effective_status)}
                <p className="text-xs text-muted-foreground">
                  {grant.decision_only
                    ? "判断依頼に付随する共有"
                    : "資料の共有"}
                </p>
              </div>
            ),
          },
        })}
        getHref={(grant) =>
          `/projects/joined/${projectId}/artifact-publications?publication=${grant.publication_id}`
        }
        linkOnly
        emptyMessage="共有された資料はありません。"
      />
      {query.data.total > 20 && (
        <DataPagination
          page={page}
          total={query.data.total}
          currentCount={query.data.items.length}
          pageSize={20}
          onPageChange={onPageChange}
        />
      )}
    </div>
  );
}

function ParticipationExpiryDialog({
  projectId,
  participant,
  onRefresh,
}: {
  projectId: number;
  participant: GuestParticipationRead;
  onRefresh: () => Promise<unknown>;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const attempt = useRef<
    { expires_at: string; reason: string; request_id: string } | undefined
  >(undefined);
  const mutation = useMutation({
    mutationFn: (data: {
      expires_at: string;
      reason: string;
      request_id: string;
    }) =>
      updateParticipationExpiry(projectId, participant.id, {
        ...data,
        version: participant.version,
      }),
    onSuccess: async () => {
      await onRefresh();
      setOpen(false);
      toast.success("参加期限を変更しました");
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          期限を変更
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{participant.display_label}の参加期限を変更</DialogTitle>
          <DialogDescription>
            現在の期限は {displayDate(participant.expires_at)} です。
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (mutation.isPending) return;
            const input = new FormData(event.currentTarget);
            const date = new Date(String(input.get("expires_at")));
            const reason = String(input.get("reason")).trim();
            if (!Number.isFinite(date.getTime()) || !reason) return;
            const expires_at = date.toISOString();
            if (
              attempt.current?.expires_at !== expires_at ||
              attempt.current?.reason !== reason
            )
              attempt.current = {
                expires_at,
                reason,
                request_id: crypto.randomUUID(),
              };
            mutation.mutate(attempt.current);
          }}
        >
          <Field>
            <FieldLabel htmlFor={id}>新しい参加期限</FieldLabel>
            <Input name="expires_at" type="datetime-local" id={id} required />
          </Field>
          <Field>
            <FieldLabel htmlFor={id + "-reason"}>変更理由</FieldLabel>
            <Textarea
              name="reason"
              id={id + "-reason"}
              maxLength={1000}
              required
            />
          </Field>
          <FormApiError error={mutation.error} />
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              期限を保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

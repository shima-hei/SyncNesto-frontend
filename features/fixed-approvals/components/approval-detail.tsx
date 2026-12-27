"use client";

import { ActivityTimelineItem } from "@/components/shared/detail/activity-timeline-item";
import { ApprovalNextActions } from "@/features/notifications/components/approval-next-actions";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { PageHeader } from "@/components/shared/layout/page-header";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { LoadingState } from "@/components/shared/feedback/loading-state";
import { SectionLinks } from "@/components/shared/navigation/section-links";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldSet,
  FieldLegend,
} from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { approvalKindLabels } from "@/features/guest-fixed-approvals/lib/display";
import { SnapshotContent } from "@/features/artifact-releases/components/snapshot-content";
import { downloadFile } from "@/features/artifact-releases/lib/api";
import { formatDateTime } from "@/lib/format/date";
import type { ApprovalDecisionPreview } from "@/lib/api/generated/model";
import {
  allBasis,
  readApproval,
  previewDecision,
  decideApproval,
  cancelApproval,
} from "../lib/api";
import {
  approvalPath,
  approvalUserLabel,
  basisLabels,
  numberValue,
  recordValue,
  statusLabels,
  textValue,
} from "../lib/display";
import { ChoiceField } from "./choice-field";
import { LegacyOriginCard } from "./legacy-origin-card";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { ApiError } from "@/lib/api/error";
import {
  approvalRecovery,
  type ApprovalAttempt,
} from "../lib/approval-recovery";
import { useApprovalDraftGuard } from "../hooks/use-approval-draft-guard";

function ConfirmationField({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <Field orientation="horizontal">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
      />
      <FieldLabel htmlFor={id}>{children}</FieldLabel>
    </Field>
  );
}

export function ApprovalDetail({
  projectId,
  approvalId,
}: {
  projectId: number;
  approvalId: string;
}) {
  const { user } = useAuth();
  const cache = useQueryClient();
  const [showContent, setShowContent] = useState(false);
  const [page, setPage] = useState(1);
  const [review, setReview] = useState<ApprovalDecisionPreview | null>(null);
  const [decision, setDecision] = useState("approve");
  const [comment, setComment] = useState("");
  const [fixed, setFixed] = useState(false);
  const [changed, setChanged] = useState(false);
  const [exceptions, setExceptions] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [recoveryHidden, setRecoveryHidden] = useState(false);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const approvalKey = ["approval", projectId, approvalId];
  const [downloadError, setDownloadError] = useState("");
  const query = useQuery({
    queryKey: approvalKey,
    queryFn: () => readApproval(projectId, approvalId),
    retry: false,
  });
  const historySection = useRef<HTMLDetailsElement>(null);
  const loadedId = query.data?.id;
  useEffect(() => {
    // Direct links can arrive before the requested approval has loaded.
    if (!loadedId || window.location.hash !== "#fixed-approval-history") return;
    const section = historySection.current;
    if (section) {
      section.open = true;
      section.focus({ preventScroll: true });
      section.scrollIntoView({ block: "start" });
    }
  }, [loadedId]);
  const basis = useQuery({
    queryKey: ["approval-fixed-basis", projectId, approvalId],
    queryFn: () => allBasis(projectId, { approval_id: approvalId }),
    enabled: query.data?.target_kind === "requirement_document",
    retry: false,
  });
  function startReview(value: ApprovalDecisionPreview) {
    setReview(value);
    setFixed(false);
    setChanged(false);
    setExceptions(false);
  }
  const begin = useMutation({
    mutationFn: () => previewDecision(projectId, approvalId),
    onSuccess: startReview,
  });
  const save = useMutation({
    retry: false,
    mutationFn: ({ projectId, id, input }: ApprovalAttempt) =>
      "decision" in input
        ? decideApproval(projectId, id, input)
        : cancelApproval(projectId, id, input),
    onSuccess: async (saved) => {
      guard.markSaved();
      setComment("");
      setCancelReason("");
      setReview(null);
      setCancelOpen(false);
      await cache.cancelQueries({ queryKey: approvalKey });
      cache.setQueryData(approvalKey, saved);
      await cache.invalidateQueries({
        queryKey: ["approval-history", projectId],
      });
    },
  });
  const check = useMutation({
    retry: false,
    mutationFn: async (attempt: ApprovalAttempt) => {
      const latest = await readApproval(projectId, approvalId);
      const state = approvalRecovery(attempt, latest);
      if (state === "mismatch")
        throw new Error("同じ依頼の固定内容を確認できません。");
      const preview =
        state === "review" && "decision" in attempt.input
          ? await previewDecision(projectId, approvalId)
          : null;
      if (
        preview &&
        (preview.approval_id !== latest.id ||
          preview.version !== latest.version)
      )
        throw new Error("判断対象の版が変わりました。");
      return { latest, state, preview };
    },
    onSuccess: async ({ latest, state, preview }) => {
      await cache.cancelQueries({ queryKey: approvalKey });
      cache.setQueryData(approvalKey, latest);
      if (state === "review") {
        if (preview) startReview(preview);
        save.reset();
      } else if (state === "closed") {
        await cache.invalidateQueries({
          queryKey: ["approval-history", projectId],
        });
      }
    },
  });
  const failure = save.error && mutationFailure(save.error);
  const recovering =
    failure === "unknown" ||
    failure === "conflict" ||
    (save.error instanceof ApiError && save.error.status === 403);
  const busy = save.isPending || check.isPending;
  const locked = busy || recovering;
  useEffect(() => {
    if (recovering && !busy && !recoveryHidden) feedbackRef.current?.focus();
  }, [busy, recovering, recoveryHidden]);
  const guard = useApprovalDraftGuard(
    Boolean(
      recovering ||
      comment ||
      cancelReason ||
      (review && (decision !== "approve" || fixed || changed || exceptions)),
    ),
    busy,
  );
  if (query.error)
    return (
      <DataLoadError
        error={query.error}
        resourceName="固定内容への依頼"
        onRetry={() => void query.refetch()}
      />
    );
  if (!query.data)
    return <LoadingState message="判断対象を読み込んでいます…" />;
  const row = query.data;
  function record(input: ApprovalAttempt["input"]) {
    if (!query.data || locked) return;
    check.reset();
    save.mutate({
      id: query.data.id,
      projectId,
      scope: query.data.scope_digest,
      input,
    });
  }
  function dismiss() {
    if (busy) return;
    if (recovering) {
      setRecoveryHidden(true);
      return;
    }
    save.reset();
    check.reset();
    setCancelOpen(false);
    setReview(null);
  }
  const current = check.data?.latest;
  const closed = check.data?.state === "closed";
  const historyEvent = current?.events?.find(
    (event) => event.action === current.status,
  );
  const feedback = recovering ? (
    <Alert
      ref={feedbackRef}
      tabIndex={-1}
      className="min-w-0 gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <AlertTitle>
        {current
          ? "現在の状態　" + (statusLabels[current.status] ?? current.status)
          : failure === "unknown"
            ? "保存結果を確認できません"
            : "依頼の状態と権限を確認してください"}
      </AlertTitle>
      <AlertDescription className="min-w-0">
        {closed ? (
          <>
            <p>依頼は確定済みです。送信内容と履歴を照合してください。</p>
            <p
              className="max-h-28 overflow-y-auto whitespace-pre-wrap wrap-anywhere"
              tabIndex={0}
            >
              {historyEvent?.actor_name || "操作者不明"} ／{" "}
              {historyEvent?.reason || "理由・メモなし"}
            </p>
          </>
        ) : current ? (
          "版または操作権限が変わったため、この入力は送信できません。"
        ) : (
          "入力を保持しています。最新の状態を確認するまで再送しません。"
        )}
      </AlertDescription>
      <FormApiError
        error={check.error}
        fallbackMessage="最新の状態を取得できませんでした。"
      />
      {closed ? (
        <Button
          variant="outline"
          onClick={() => {
            setComment("");
            setCancelReason("");
            setReview(null);
            setCancelOpen(false);
            save.reset();
            check.reset();
            const section = historySection.current;
            if (section) section.open = true;
            requestAnimationFrame(() => section?.focus());
          }}
        >
          入力を閉じて履歴へ
        </Button>
      ) : (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => {
            if (save.variables && !busy) check.mutate(save.variables);
          }}
        >
          {check.isPending ? "確認しています…" : "依頼の最新状態を確認"}
        </Button>
      )}
    </Alert>
  ) : save.error ? (
    <FormApiError error={save.error} />
  ) : check.data?.state === "review" ? (
    <p className="text-sm text-muted-foreground" role="status">
      判断待ちです。送信前に内容をもう一度確認してください。
    </p>
  ) : null;
  const title = textValue(row.scope_manifest.title, "固定した判断対象");
  const files = Array.isArray(row.scope_manifest.files)
    ? row.scope_manifest.files.map(recordValue)
    : [];
  const exceptionCount = numberValue(row.scope_manifest.exception_count);
  const changedBody = review?.observation.body_comparison !== "equal";
  const ready =
    !!review &&
    fixed &&
    (!changedBody || changed) &&
    (!review.exception_count || exceptions) &&
    (decision !== "reject" || !!comment.trim());
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title={title}
        description={approvalKindLabels[row.target_kind] ?? "固定内容への判断"}
        actions={
          <Button asChild variant="outline">
            <Link href={approvalPath(projectId)}>依頼一覧へ</Link>
          </Button>
        }
      />
      <SectionLinks
        sections={[
          { id: "fixed-approval-request", name: "依頼と判断" },
          { id: "fixed-approval-content", name: "固定本文・添付" },
          { id: "fixed-approval-history", name: "判断履歴" },
        ]}
      />
      <Card id="fixed-approval-request" tabIndex={-1} className="scroll-mt-20">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">
              {statusLabels[row.status] ?? row.status}
            </Badge>
            保存時の版 {numberValue(row.scope_manifest.source_version)}
          </CardTitle>
          <CardDescription>
            判断は保存時の内容に残ります。最新版へは引き継ぎません。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex min-w-0 flex-col gap-4">
          <dl className="grid min-w-0 gap-3 sm:grid-cols-3">
            <div className="min-w-0">
              <dt className="text-sm text-muted-foreground">承認者</dt>
              <dd className="break-words">
                {approvalUserLabel(
                  row.approver_name,
                  row.approver_id,
                  user?.id,
                )}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-sm text-muted-foreground">申請者</dt>
              <dd className="break-words">
                {approvalUserLabel(
                  row.requester_name,
                  row.requester_id,
                  user?.id,
                )}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-sm text-muted-foreground">申請日時</dt>
              <dd>{formatDateTime(row.created_at)}</dd>
            </div>
          </dl>
          {exceptionCount ? (
            <Alert>
              <AlertTitle>例外 {exceptionCount}件を含む依頼</AlertTitle>
              <AlertDescription>
                下の合意根拠と例外理由を確認してください。文書を承認しても、個別要件は未合意のまま残ります。
              </AlertDescription>
            </Alert>
          ) : null}
          {row.request_note ? (
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-sm text-muted-foreground">申請メモ</p>
              <p
                className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-sm"
                tabIndex={0}
              >
                {row.request_note}
              </p>
            </div>
          ) : null}
          <FormApiError error={begin.error} />
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2">
          {recoveryHidden ? (
            <Button onClick={() => setRecoveryHidden(false)}>
              送信内容と依頼の状態を確認
            </Button>
          ) : row.can_decide ? (
            <Button
              type="button"
              disabled={begin.isPending}
              onClick={() => begin.mutate()}
            >
              対象を確認して判断する
            </Button>
          ) : row.status === "requested" ? (
            <p className="text-sm text-muted-foreground">
              {row.guest_context && !row.guest_context.can_access
                ? "判断停止中。公開内容・共有先を確認してください。"
                : "このアカウントでは判断できません。指定先と閲覧権限を確認してください。"}
            </p>
          ) : null}
          {!recoveryHidden && row.can_cancel ? (
            <Button
              type="button"
              variant="outline"
              disabled={begin.isPending}
              onClick={() => {
                begin.reset();
                setCancelOpen(true);
              }}
            >
              申請を取り消す
            </Button>
          ) : null}
        </CardFooter>
      </Card>
      <ApprovalNextActions
        projectId={projectId}
        approvalId={approvalId}
        version={row.version}
      />
      {row.guest_context ? (
        <Alert>
          <AlertTitle>
            外部参加者への依頼
            {!row.guest_context.can_access && row.status === "requested"
              ? " · 判断停止中"
              : ""}
          </AlertTitle>
          <AlertDescription>
            <p>
              指定された承認者が、共有画面から判断します。社内画面から代わりに判断することはできません。
            </p>
            {!row.guest_context.can_access && row.status === "requested" ? (
              <p>{row.guest_context.blocked_reason}</p>
            ) : null}
            <Button asChild variant="outline" size="sm">
              <Link
                href={`/projects/joined/${projectId}/artifact-publications?publication=${row.guest_context.publication_id}`}
              >
                公開内容・共有先と再依頼を確認
              </Link>
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {row.legacy_import_id ? (
        <LegacyOriginCard
          projectId={projectId}
          importId={row.legacy_import_id}
        />
      ) : null}
      {row.legacy_import_id ? (
        <p className="text-sm text-muted-foreground">
          従来履歴を引き継いだ今回の依頼です。過去の判断日時と今回の判断日時は別に保持します。
        </p>
      ) : null}
      <Card id="fixed-approval-content" tabIndex={-1} className="scroll-mt-20">
        <CardHeader>
          <CardTitle>判断対象の本文・設計・添付</CardTitle>
          <CardDescription>
            {row.target_kind === "requirement"
              ? "対象はこの個別要件と同梱した設計・添付です。文書内の他の要件は参考表示です。"
              : row.target_kind === "requirement_document"
                ? "保存した文書・章・要件と、明示して同梱した設計・テスト設計・添付を確認します。"
                : "選択した設計またはテスト設計と添付が承認対象です。その他の本文は参考資料です。"}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex min-w-0 flex-col gap-4">
          <Button
            type="button"
            variant="outline"
            aria-expanded={showContent}
            aria-controls="fixed-approval-snapshot"
            onClick={() => setShowContent(!showContent)}
          >
            {showContent
              ? "固定本文を閉じる"
              : "固定本文・設計・マトリクスを表示"}
          </Button>
          <div id="fixed-approval-snapshot" hidden={!showContent}>
            {showContent ? (
              <SnapshotContent
                projectId={projectId}
                releaseId={row.release_id}
              />
            ) : null}
          </div>
          <p className="text-sm">
            判断に含む添付：
            {files.length ? `${files.length}件（保全済み）` : "添付なし"}
          </p>
          {files.map((file) => (
            <div
              key={textValue(file.file_id)}
              className="flex min-w-0 flex-wrap items-center gap-2"
            >
              <span className="min-w-0 truncate text-sm">
                {textValue(file.filename)}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setDownloadError("");
                  if (!row.preservation_id) return;
                  void downloadFile(
                    projectId,
                    row.release_id,
                    row.preservation_id,
                    textValue(file.file_id),
                  )
                    .then((result) => window.location.assign(result.url))
                    .catch((error) =>
                      setDownloadError(
                        error instanceof Error
                          ? error.message
                          : "取得できませんでした",
                      ),
                    );
                }}
              >
                保全したファイルを取得
              </Button>
              <span className="break-all text-xs text-muted-foreground">
                SHA-256 {textValue(file.content_digest)}
              </span>
            </div>
          ))}
          {downloadError ? (
            <p role="alert" className="text-sm">
              {downloadError}
            </p>
          ) : null}
        </CardContent>
      </Card>
      {row.target_kind === "requirement_document" ? (
        <Card>
          <CardHeader>
            <CardTitle>個別要件の合意根拠と例外</CardTitle>
            <CardDescription>
              {exceptionCount
                ? `${exceptionCount}件を例外として含む申請です。文書を承認しても、個別要件は未合意のまま残ります。`
                : "全件の合意だけでは文書を自動承認しません。対象要件0件は合意率100%とは扱いません。"}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {basis.error ? (
              <DataLoadError
                resourceName="合意根拠と例外"
                error={basis.error}
                isRetrying={basis.isFetching}
                onRetry={() => void basis.refetch()}
              />
            ) : basis.isPending ? (
              <p>要件ごとの根拠を読み込んでいます…</p>
            ) : basis.data?.length ? (
              <>
                {basis.data.slice((page - 1) * 20, page * 20).map((item) => (
                  <div
                    key={item.node_id}
                    className="flex flex-col gap-1 border-b pb-3"
                  >
                    <p className="text-sm font-medium">
                      {item.title}{" "}
                      <Badge variant="outline">
                        {basisLabels[item.state] ?? item.state}
                      </Badge>
                    </p>
                    {item.reason ? (
                      <p className="whitespace-pre-wrap text-sm">
                        例外理由：{item.reason}
                      </p>
                    ) : null}
                    {item.agreed_approval_id ? (
                      <Link
                        className="text-sm underline"
                        href={approvalPath(projectId, item.agreed_approval_id)}
                      >
                        この本文に合意した記録を確認
                      </Link>
                    ) : null}
                  </div>
                ))}
                {basis.data.length > 20 ? (
                  <DataPagination
                    page={page}
                    pageSize={20}
                    total={basis.data.length}
                    currentCount={
                      basis.data.slice((page - 1) * 20, page * 20).length
                    }
                    onPageChange={setPage}
                  />
                ) : null}
              </>
            ) : (
              <p className="text-sm">
                対象要件なし。文書本文への明示的な判断です。
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}
      <details
        ref={historySection}
        tabIndex={-1}
        className="scroll-mt-20"
        open={row.status === "rejected" || row.status === "cancelled"}
      >
        <summary className="cursor-pointer rounded-sm text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          申請・判断の履歴（{row.events?.length ?? 0}件）
        </summary>
        <Card
          id="fixed-approval-history"
          tabIndex={-1}
          className="mt-3 scroll-mt-32"
        >
          <CardHeader>
            <CardTitle>申請・判断の履歴</CardTitle>
            <CardDescription>
              誰が、いつ、どの内容について判断したかを残します。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol aria-label="申請・判断の履歴" className="min-w-0 ps-1">
              {row.events?.map((event) => (
                <ActivityTimelineItem
                  key={event.id}
                  actorLabel={event.actor_name?.trim() || "操作者不明"}
                  occurredAt={event.occurred_at}
                  timeLabel={formatDateTime(event.occurred_at)}
                  actionLabel={statusLabels[event.action] ?? event.action}
                  description={
                    event.reason ? (
                      <span className="basis-full whitespace-pre-wrap">
                        {event.reason}
                      </span>
                    ) : undefined
                  }
                />
              ))}
            </ol>
          </CardContent>
        </Card>
      </details>
      <details>
        <summary className="cursor-pointer rounded-sm text-sm text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          記録の識別情報
        </summary>
        <p className="mt-3 break-all text-xs text-muted-foreground">
          対象ID {row.source_id} ／ 承認記録ID {row.id}
        </p>
      </details>
      <Dialog
        open={review !== null && !recoveryHidden}
        onOpenChange={(open) => {
          if (!open) dismiss();
        }}
      >
        <DialogContent
          className="max-h-[90dvh] overflow-y-auto"
          showCloseButton={!busy}
        >
          <DialogHeader>
            <DialogTitle>固定した内容への判断</DialogTitle>
            <DialogDescription>
              この判断は保存した対象にだけ残ります。最新版、タスク、テストの状態は変更されません。
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Alert>
              <AlertTitle>
                {review?.observation.body_comparison === "equal"
                  ? "確認時点の本文は固定時点と一致しています"
                  : review?.observation.body_comparison === "changed"
                    ? "申請後に元の本文が変わっています"
                    : "現在の本文との一致を確認できません"}
              </AlertTitle>
              <AlertDescription>
                対象：保存時の版{" "}
                {numberValue(review?.observation.fixed_source_version)} ／
                現在：
                {numberValue(review?.observation.current_source_version) ||
                  "確認できません"}
                。添付は保全したファイルを判断し、現在の添付ファイルと内容が同じかは確認していません。
              </AlertDescription>
            </Alert>
            <ChoiceField
              label="判断"
              compact
              value={decision}
              onChange={setDecision}
              choices={[
                {
                  value: "approve",
                  label: exceptionCount ? "例外あり正式承認" : "合意・承認する",
                },
                { value: "reject", label: "差し戻す" },
              ]}
              disabled={locked}
            />
            <Field>
              <FieldLabel htmlFor="decision-comment">
                {decision === "reject"
                  ? "差し戻し理由（必須）"
                  : "判断メモ（任意）"}
              </FieldLabel>
              <Textarea
                id="decision-comment"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                maxLength={2000}
                readOnly={recovering}
                disabled={busy}
              />
            </Field>
            <FieldSet disabled={locked}>
              <FieldLegend>判断前の確認</FieldLegend>
              <FieldGroup>
                <ConfirmationField checked={fixed} onChange={setFixed}>
                  固定した本文・設計・保全添付を判断対象として確認しました
                </ConfirmationField>
                {changedBody ? (
                  <ConfirmationField checked={changed} onChange={setChanged}>
                    変更・一致未確認を理解し、最新版へ引き継がない判断として確認しました
                  </ConfirmationField>
                ) : null}
                {review?.exception_count ? (
                  <ConfirmationField
                    checked={exceptions}
                    onChange={setExceptions}
                  >
                    例外となる全要件と理由を確認し、個別要件が未合意のまま残ることを確認しました
                  </ConfirmationField>
                ) : null}
              </FieldGroup>
            </FieldSet>
            {feedback}
          </FieldGroup>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={dismiss}>
              {recovering ? "閉じる" : "判断をやめる"}
            </Button>
            <Button
              disabled={!ready || locked}
              onClick={() =>
                review &&
                record({
                  version: review.version,
                  operation_id: crypto.randomUUID(),
                  expected_review_digest: review.review_digest,
                  decision: decision === "reject" ? "reject" : "approve",
                  comment: comment.trim() || null,
                  confirm_fixed_scope: fixed,
                  confirm_changed_or_unknown: changed,
                  confirm_exceptions: exceptions,
                })
              }
            >
              {save.isPending ? "保存しています…" : "この判断を記録する"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={cancelOpen && !recoveryHidden}
        onOpenChange={(open) => {
          if (!open) dismiss();
        }}
      >
        <DialogContent
          className="max-h-[90dvh] overflow-y-auto"
          showCloseButton={!busy}
        >
          <DialogHeader>
            <DialogTitle>未判断の依頼を取り消す</DialogTitle>
            <DialogDescription>
              依頼と対象内容は履歴として保持します。
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="cancel-reason">取消理由</FieldLabel>
            <Textarea
              id="cancel-reason"
              value={cancelReason}
              readOnly={recovering}
              disabled={busy}
              onChange={(event) => setCancelReason(event.target.value)}
              maxLength={2000}
            />
          </Field>
          {feedback}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={dismiss}>
              {recovering ? "閉じる" : "戻る"}
            </Button>
            <Button
              disabled={!cancelReason.trim() || locked}
              onClick={() =>
                record({
                  version: row.version,
                  operation_id: crypto.randomUUID(),
                  reason: cancelReason.trim(),
                })
              }
            >
              {save.isPending ? "取り消しています…" : "理由を残して取り消す"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog {...guard.dialogProps} />
    </div>
  );
}

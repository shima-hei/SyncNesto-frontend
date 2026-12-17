"use client";

import { UserDisplay } from "@/components/shared/display/user-avatar";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api/error";
import { toast } from "sonner";
import { PaperclipIcon, UploadCloudIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  deleteTestEvidenceProjectsProjectIdTestDesignsDesignIdCasesCaseIdExecutionsExecutionIdEvidenceEvidenceIdDelete as deleteEvidence,
  downloadTestEvidenceProjectsProjectIdTestDesignsDesignIdCasesCaseIdExecutionsExecutionIdEvidenceEvidenceIdDownloadGet as downloadEvidence,
  listTestEvidenceProjectsProjectIdTestDesignsDesignIdCasesCaseIdExecutionsExecutionIdEvidenceGet as listEvidence,
  listTestExecutionsProjectsProjectIdTestDesignsDesignIdCasesCaseIdExecutionsGet as listExecutions,
  uploadTestEvidenceProjectsProjectIdTestDesignsDesignIdCasesCaseIdExecutionsExecutionIdEvidencePost as uploadEvidence,
  planTestEvidenceUploadProjectsProjectIdTestDesignsDesignIdCasesCaseIdExecutionsExecutionIdEvidenceUploadPlanPost as planEvidenceUpload,
  completeTestEvidenceUploadProjectsProjectIdTestDesignsDesignIdCasesCaseIdExecutionsExecutionIdEvidenceUploadCompletePost as completeEvidenceUpload,
} from "@/lib/api/generated/test-collaboration/test-collaboration";
import { fileUploadMetadata, uploadWithPlan } from "@/lib/api/file-upload";
import { formatDateTime } from "@/lib/format/date";
import type { TestCaseRead, TestEvidenceRead } from "@/lib/api/generated/model";
import { issueOrigin } from "../../lib/case-location";
import { CaseIssues } from "./case-issues";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";

import { ChangeLogDiffRows } from "@/components/shared/change-log/change-log-card";
import {
  getCaseDesignSummary,
  getCaseDesignDiff,
  type CaseSource,
} from "../../lib/case-diff";
import { useConfirmAction } from "../../hooks/use-confirm-action";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";

const labels: Record<string, string> = {
  not_run: "未実行",
  in_progress: "実施中",
  passed: "成功",
  failed: "失敗",
  blocked: "保留",
  not_applicable: "対象外",
};

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_FILES = 20;
const allowedTypes = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
  "text/plain",
  "application/json",
  "application/zip",
]);
type PendingFile = {
  id: string;
  file: File;
  state: "pending" | "uploading" | "failed" | "unknown";
  error?: string;
  attempt?: UploadAttempt;
  matches?: TestEvidenceRead[];
};

type UploadAttempt =
  { mode: "direct"; token: string } | { mode: "server"; knownIds: Set<string> };

function EvidenceThumbnail({
  projectId,
  designId,
  caseId,
  executionId,
  evidenceId,
  name,
}: {
  projectId: number;
  designId: number;
  caseId: string;
  executionId: string;
  evidenceId: string;
  name: string;
}) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: [
      "test-evidence-url",
      projectId,
      designId,
      caseId,
      executionId,
      evidenceId,
    ],
    queryFn: () =>
      downloadEvidence(projectId, designId, caseId, executionId, evidenceId),
  });
  return (
    <>
      <button
        type="button"
        className="h-16 w-20 overflow-hidden rounded border bg-muted"
        aria-label={`${name}を拡大表示`}
        onClick={() => setOpen(true)}
      >
        {query.data?.url ? (
          // 署名付きURLは短期有効で、Next Imageの最適化キャッシュを経由しない。
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={query.data.url}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="text-xs">画像</span>
        )}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{name}</DialogTitle>
            <DialogDescription>
              実行 #{executionId.slice(0, 8)} のエビデンス
            </DialogDescription>
          </DialogHeader>
          {query.data?.url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={query.data.url}
              alt={name}
              className="max-h-[75vh] w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function EvidenceFiles({
  projectId,
  designId,
  caseId,
  executionId,
  editable,
  current = true,
  savingResult = false,
  onPendingChange,
}: {
  projectId: number;
  designId: number;
  caseId: string;
  executionId: string;
  editable: boolean;
  current?: boolean;
  savingResult?: boolean;
  onPendingChange?: (value: boolean) => void;
}) {
  const client = useQueryClient();
  const { user } = useAuth();
  const { confirm, confirmDialogProps } = useConfirmAction();
  const fileInput = useRef<HTMLInputElement>(null);
  const writing = useRef(false);
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const hasUnknown = pending.some(({ state }) => state === "unknown");
  useEffect(() => {
    onPendingChange?.(pending.length > 0 || busy);
    return () => onPendingChange?.(false);
  }, [onPendingChange, pending.length, busy]);
  const key = ["test-evidence", projectId, designId, caseId, executionId];
  const query = useQuery({
    queryKey: key,
    queryFn: () => listEvidence(projectId, designId, caseId, executionId),
    // 保存中に旧履歴が届いたとき、移動元の添付を新たに読み始めない。
    enabled: (entry) => !savingResult || entry.state.data !== undefined,
  });
  const readEvidence = () =>
    listEvidence(projectId, designId, caseId, executionId);
  const complete = (upload_token: string) =>
    completeEvidenceUpload(projectId, designId, caseId, executionId, {
      upload_token,
    });
  const updatePending = (id: string, update: Partial<PendingFile>) =>
    setPending((current) =>
      current.map((item) => (item.id === id ? { ...item, ...update } : item)),
    );
  const removePending = (id: string) =>
    setPending((current) => current.filter((item) => item.id !== id));
  async function refresh() {
    await client.invalidateQueries({ queryKey: key });
    await client.invalidateQueries({
      queryKey: ["test-executions", projectId, designId, caseId],
    });
  }
  async function run(action: () => Promise<unknown>) {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    try {
      await action();
      await refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "エビデンスを操作できませんでした",
      );
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  function addFiles(files: File[]) {
    if (!current || writing.current || hasUnknown) return;
    const available = MAX_FILES - (query.data?.length ?? 0) - pending.length;
    if (files.length > available) {
      toast.error(`1回の実行に添付できるファイルは${MAX_FILES}件までです`);
    }
    const valid = files.slice(0, Math.max(0, available)).filter((file) => {
      if (file.size > MAX_BYTES || !allowedTypes.has(file.type)) {
        toast.error(`${file.name}: 形式またはサイズを確認してください`);
        return false;
      }
      return true;
    });
    setPending((current) => [
      ...current,
      ...valid.map((file) => ({
        id: crypto.randomUUID(),
        file,
        state: "pending" as const,
      })),
    ]);
  }
  async function uploadPending() {
    if (!current || writing.current || !pending.length || hasUnknown) return;
    writing.current = true;
    setBusy(true);
    try {
      let serverKnownIds: Set<string> | undefined;
      for (const item of pending) {
        updatePending(item.id, { state: "uploading" });
        let attempt: UploadAttempt | undefined;
        try {
          const plan = await planEvidenceUpload(
            projectId,
            designId,
            caseId,
            executionId,
            fileUploadMetadata(item.file, item.file.name),
          );
          const saved = await uploadWithPlan(
            item.file,
            plan,
            async () => {
              serverKnownIds ??= new Set(
                (await readEvidence()).map(({ id }) => id),
              );
              attempt = { mode: "server", knownIds: serverKnownIds };
              return uploadEvidence(projectId, designId, caseId, executionId, {
                file: item.file,
              });
            },
            (token) => {
              attempt = { mode: "direct", token };
              return complete(token);
            },
          );
          serverKnownIds?.add(saved.id);
          removePending(item.id);
        } catch (error) {
          if (attempt && mutationFailure(error) === "unknown") {
            updatePending(item.id, {
              state: "unknown",
              attempt,
              matches: undefined,
            });
            break;
          }
          updatePending(item.id, {
            state: "failed",
            error:
              error instanceof Error
                ? error.message
                : "アップロードできませんでした",
          });
        }
      }
      await refresh();
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  async function reconcile(item: PendingFile) {
    const attempt = item.attempt;
    if (!attempt) return;
    await run(async () => {
      if (attempt.mode === "direct") {
        // 同じトークンで確定を照合すると、既存の証跡IDが返る。
        const saved = await complete(attempt.token);
        if (saved.execution_id !== executionId)
          throw new Error("実行IDを確認できませんでした。");
        removePending(item.id);
        return;
      }
      const rows = await readEvidence();
      updatePending(item.id, {
        matches: rows.filter(
          (row) =>
            !attempt.knownIds.has(row.id) &&
            row.execution_id === executionId &&
            row.filename === item.file.name.trim() &&
            row.uploaded_by === user?.id &&
            row.content_type === item.file.type &&
            row.byte_size === item.file.size,
        ),
      });
    });
  }
  return (
    <div className="space-y-2 border-t pt-2 text-sm">
      <p className="font-medium">
        エビデンス{query.data && ` ${query.data.length}件`}
      </p>
      {query.isPending && (
        <p className="text-muted-foreground">
          {savingResult && !query.isFetching ? "結果を保存中…" : "読み込み中…"}
        </p>
      )}
      {query.error && <p role="alert">エビデンスを読み込めませんでした。</p>}
      {query.data?.map((evidence) => (
        <div
          key={evidence.id}
          className="flex flex-wrap items-center gap-3 rounded border p-2"
        >
          {evidence.content_type.startsWith("image/") && (
            <EvidenceThumbnail
              projectId={projectId}
              designId={designId}
              caseId={caseId}
              executionId={executionId}
              evidenceId={evidence.id}
              name={evidence.filename}
            />
          )}
          <button
            type="button"
            className="max-w-64 break-all text-left underline"
            onClick={async () => {
              const tab = window.open("", "_blank");
              try {
                const result = await downloadEvidence(
                  projectId,
                  designId,
                  caseId,
                  executionId,
                  evidence.id,
                );
                if (tab) tab.location.href = result.url;
                else window.location.href = result.url;
              } catch (error) {
                tab?.close();
                toast.error(
                  error instanceof Error
                    ? error.message
                    : "ファイルを開けませんでした",
                );
              }
            }}
          >
            {evidence.filename}
          </button>
          <span className="text-xs text-muted-foreground">
            {evidence.content_type} · {Math.ceil(evidence.byte_size / 1024)} KB
            · {evidence.uploaded_by_name ?? `ユーザー ${evidence.uploaded_by}`}{" "}
            · {formatDateTime(evidence.uploaded_at)}
          </span>
          {editable && current && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy || hasUnknown}
              onClick={() =>
                confirm({
                  title: "エビデンスを削除しますか？",
                  description: `「${evidence.filename}」を一覧から削除します。`,
                  confirmLabel: "削除",
                  destructive: true,
                  onConfirm: () =>
                    void run(() =>
                      deleteEvidence(
                        projectId,
                        designId,
                        caseId,
                        executionId,
                        evidence.id,
                      ),
                    ),
                })
              }
            >
              削除
            </Button>
          )}
        </div>
      ))}
      {editable && current && (
        <div
          tabIndex={busy || hasUnknown ? -1 : 0}
          role="button"
          aria-disabled={busy || hasUnknown}
          aria-label="エビデンスを追加。クリック、ドロップ、または画像を貼り付け"
          className={`space-y-2 rounded-lg border-2 border-dashed p-5 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring ${dragging ? "border-primary bg-accent" : "border-muted-foreground/40"}`}
          onClick={(event) => {
            if (!busy && !hasUnknown && event.target !== fileInput.current)
              fileInput.current?.click();
          }}
          onKeyDown={(event) => {
            if (
              !busy &&
              !hasUnknown &&
              (event.key === "Enter" || event.key === " ")
            ) {
              event.preventDefault();
              fileInput.current?.click();
            }
          }}
          onDragEnter={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node))
              setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            addFiles(Array.from(event.dataTransfer.files));
          }}
          onPaste={(event) => {
            const images = Array.from(event.clipboardData.files)
              .filter((file) => file.type.startsWith("image/"))
              .map((file, index) => {
                const extension =
                  file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
                return new File(
                  [file],
                  `screenshot-${Date.now()}-${index + 1}.${extension}`,
                  { type: file.type },
                );
              });
            if (images.length) {
              event.preventDefault();
              addFiles(images);
            }
          }}
        >
          <UploadCloudIcon className="mx-auto size-7" aria-hidden="true" />
          <p className="font-medium">
            <PaperclipIcon className="mr-1 inline size-4" />
            ファイルをここに追加
          </p>
          <p className="text-muted-foreground">
            クリックして選択・ドラッグ＆ドロップ・画像を貼り付け
          </p>
          <p className="text-xs text-muted-foreground">
            1件20MBまで / 1回20件まで
          </p>
          <input
            ref={fileInput}
            type="file"
            aria-label="エビデンスを選択"
            className="sr-only"
            multiple
            disabled={busy || hasUnknown}
            accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.json,.zip"
            onChange={(event) => {
              addFiles(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
        </div>
      )}
      {editable && pending.length > 0 && (
        <div className="space-y-2 rounded border p-3">
          <p className="font-medium">添付予定 {pending.length}件</p>
          {pending.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center gap-2">
              <span className="break-all">{item.file.name}</span>
              <span className="text-xs text-muted-foreground">
                {item.state === "uploading"
                  ? "アップロード中"
                  : item.state === "failed"
                    ? `失敗: ${item.error}`
                    : item.state === "unknown"
                      ? "添付結果不明"
                      : "添付前"}
              </span>
              {item.state === "unknown" ? (
                <div className="w-full space-y-2">
                  <p role="status">
                    添付結果を照合するまで再送とケース移動を停止しています。
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void reconcile(item)}
                  >
                    添付結果を照合
                  </Button>
                  {item.matches && (
                    <div className="space-y-2">
                      <p role="status">
                        {item.matches.length
                          ? `同じ情報の新しい証跡が${item.matches.length}件あります。一覧でファイルを開いて確認してください。`
                          : "同じ情報の新しい証跡をまだ確認できません。"}
                      </p>
                      {item.matches.length === 1 && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => removePending(item.id)}
                        >
                          ファイルを確認して完了
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                !busy && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => removePending(item.id)}
                  >
                    取り消す
                  </Button>
                )
              )}
            </div>
          ))}
          <Button
            size="sm"
            disabled={!current || busy || hasUnknown}
            onClick={() => void uploadPending()}
          >
            {busy && !hasUnknown ? "添付中…" : "まとめて添付"}
          </Button>
        </div>
      )}
      <ConfirmDialog {...confirmDialogProps} />
    </div>
  );
}

function ExecutionSpecification({
  snapshot,
  currentSource,
  isActive,
}: {
  snapshot: unknown;
  currentSource: CaseSource;
  isActive: boolean;
}) {
  const [open, setOpen] = useState(false);
  const source = snapshot as CaseSource | undefined;
  if (!source?.item?.id) return null;
  const fields = open ? getCaseDesignSummary(source) : [];
  const changes =
    open && isActive ? getCaseDesignDiff(source, currentSource) : [];
  if (open && isActive && source.item.code !== currentSource.item.code) {
    changes.unshift({
      field: "code",
      label: "項目番号",
      oldValue: source.item.code,
      newValue: currentSource.item.code,
    });
  }
  return (
    <details
      className="rounded-sm border-t pt-2"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring">
        実行時の仕様
      </summary>
      <p className="mt-2 text-xs text-muted-foreground">
        実行時の項目 {source.item.code} {source.pattern?.code}
      </p>
      {open &&
        (!isActive ? (
          <p className="mt-2 text-xs">
            現在の設計にはこのケースの生成元がありません。
          </p>
        ) : changes.length ? (
          <div className="mt-3 grid min-w-0 gap-2">
            <h4 className="text-xs font-semibold">現在のケースとの差分</h4>
            <ChangeLogDiffRows
              rows={changes}
              oldLabel="実行時"
              newLabel="現在のケース"
            />
            <h4 className="pt-2 text-xs font-semibold">実行時の内容</h4>
          </div>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">
            表示項目は現在のケースと同じです。
          </p>
        ))}
      <dl className="mt-2 grid gap-1.5 text-xs">
        {fields.map(({ key, label, value }) => (
          <div key={key} className="space-y-0.5">
            <dt className="font-medium">{label}</dt>
            <dd className="whitespace-pre-wrap wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function PastExecutionEvidence({
  count,
  initiallyOpen,
  ...identity
}: {
  count: number;
  initiallyOpen: boolean;
  projectId: number;
  designId: number;
  caseId: string;
  executionId: string;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  if (count === 0)
    return <p className="text-xs text-muted-foreground">証跡 0件</p>;
  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring">
        証跡 {count}件
      </summary>
      {open && <EvidenceFiles {...identity} editable={false} />}
    </details>
  );
}

export function CaseExecutionHistory({
  projectId,
  designId,
  testCase,
  currentSource,
  editable,
  savingResult,
  initialExecutionId,
  onPendingChange,
}: {
  projectId: number;
  designId: number;
  testCase: TestCaseRead;
  currentSource: CaseSource;
  editable: boolean;
  savingResult: boolean;
  initialExecutionId?: string;
  onPendingChange?: (value: boolean) => void;
}) {
  const {
    id: caseId,
    version,
    active: isActive,
    executed_at: caseExecutedAt,
  } = testCase;
  const [history, setHistory] = useState<{
    target?: string;
    open: boolean;
    focusId?: string;
  }>();
  const [attachmentPending, setAttachmentPending] = useState(false);
  const handleAttachmentPending = useCallback(
    (pending: boolean) => {
      setAttachmentPending(pending);
      onPendingChange?.(pending);
    },
    [onPendingChange],
  );
  const selection =
    history?.target === initialExecutionId ? history : undefined;
  const historyOpen = selection?.open ?? !!initialExecutionId;
  const executionId = selection?.focusId ?? initialExecutionId;
  const query = useQuery({
    queryKey: ["test-executions", projectId, designId, caseId, version],
    queryFn: () => listExecutions(projectId, designId, caseId),
    retry: false,
  });
  const found =
    !!executionId &&
    query.isSuccess &&
    query.data.some((row) => row.id === executionId);
  useEffect(() => {
    if (!historyOpen || !found) return;
    const card = document.getElementById(`test-execution-${executionId}`);
    if (selection?.focusId) card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "center" });
  }, [historyOpen, executionId, found, selection]);
  const origin = issueOrigin(
    testCase,
    query.isSuccess && !query.isFetching ? query.data : undefined,
  );
  const latest = query.isSuccess ? query.data[0] : undefined;
  const matchesDisplayedCase =
    !!latest && latest.executed_at === caseExecutedAt;
  // 別の実行が追加されても、照合中は開始時の実行IDを保持する。
  const target = matchesDisplayedCase
    ? latest
    : attachmentPending
      ? query.data?.find(({ executed_at }) => executed_at === caseExecutedAt)
      : undefined;
  const evidenceHeading =
    target && !matchesDisplayedCase ? "確認中の実行の証跡" : "最新の実行の証跡";
  return (
    <>
      <section aria-label={evidenceHeading} className="space-y-2 border-t pt-3">
        <h4 className="text-sm font-semibold">{evidenceHeading}</h4>
        {target ? (
          <>
            <p className="text-xs text-muted-foreground">
              保存済みの実行 #{target.run_number} ·{" "}
              {formatDateTime(target.executed_at)}
            </p>
            {!matchesDisplayedCase && (
              <p role="status" className="text-sm">
                新しい実行が追加されました。表示中の実行の添付結果を確認し、未送信のファイルは取り消してください。
              </p>
            )}
            <EvidenceFiles
              key={target.id}
              projectId={projectId}
              designId={designId}
              caseId={caseId}
              executionId={target.id}
              editable={editable}
              savingResult={savingResult && !attachmentPending}
              current={matchesDisplayedCase}
              onPendingChange={handleAttachmentPending}
            />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {query.isPending
              ? "最新の実行を読み込み中…"
              : query.isError
                ? "最新の実行を取得できませんでした。"
                : latest
                  ? "実行履歴が更新されています。ケース一覧から開き直してください。"
                  : "実行結果を保存すると証跡を添付できます。"}
          </p>
        )}
      </section>
      <details
        open={historyOpen}
        onToggle={(event) => {
          const open = event.currentTarget.open;
          if (open !== historyOpen)
            setHistory({ target: initialExecutionId, open });
        }}
        className="border-t pt-3"
      >
        <summary className="cursor-pointer rounded-sm text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring">
          実行履歴 {query.isSuccess ? query.data.length : ""}
        </summary>
        <section aria-label="実行履歴" className="mt-3 space-y-3">
          {query.isLoading && <p className="text-sm">読み込み中…</p>}
          {query.isSuccess && executionId && !found && (
            <p role="status" className="text-sm">
              指定された実行はこのケースの履歴にありません。
            </p>
          )}
          {query.isSuccess && !query.data.length && (
            <p className="text-sm text-muted-foreground">
              実行結果を保存すると履歴が作成されます。
            </p>
          )}
          {historyOpen &&
            query.isSuccess &&
            query.data.map((execution, index) => (
              <div
                key={execution.id}
                id={`test-execution-${execution.id}`}
                tabIndex={-1}
                className={`space-y-2 rounded-md border p-3 text-sm wrap-anywhere focus-visible:outline-2 focus-visible:outline-ring ${executionId === execution.id ? "border-primary ring-1 ring-primary" : ""}`}
              >
                <p className="font-medium">
                  実行 #{execution.run_number} ·{" "}
                  {labels[execution.status] ?? execution.status}
                  {index === 0 ? " · 最新" : " · 過去"}
                </p>
                <p className="text-xs text-muted-foreground">
                  <UserDisplay
                    name={execution.executed_by_name}
                    emptyLabel="実行者不明"
                  />{" "}
                  · {formatDateTime(execution.executed_at)}
                  <span className="block">
                    保存時の設計書版{" "}
                    {execution.design_version_at_execution == null
                      ? "記録なし"
                      : `v${execution.design_version_at_execution}`}
                  </span>
                </p>
                <p className="whitespace-pre-wrap">
                  実際の結果: {execution.actual_result || "－"}
                </p>
                {execution.notes && (
                  <p className="whitespace-pre-wrap">備考: {execution.notes}</p>
                )}
                <ExecutionSpecification
                  snapshot={execution.source}
                  currentSource={currentSource}
                  isActive={isActive}
                />
                {index > 0 && (
                  <PastExecutionEvidence
                    key={executionId}
                    count={execution.evidence_count}
                    initiallyOpen={executionId === execution.id}
                    projectId={projectId}
                    designId={designId}
                    caseId={caseId}
                    executionId={execution.id}
                  />
                )}
              </div>
            ))}
        </section>
      </details>
      {query.isError && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          {query.error instanceof ApiError && query.error.status === 403
            ? "実行履歴を閲覧する権限がありません。"
            : "実行履歴を読み込めませんでした。"}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            実行履歴を再取得
          </Button>
        </div>
      )}
      <CaseIssues
        projectId={projectId}
        designId={designId}
        testCase={testCase}
        source={currentSource}
        editable={editable}
        origin={origin}
        onShowExecution={(id) =>
          setHistory({ target: initialExecutionId, open: true, focusId: id })
        }
      />
    </>
  );
}

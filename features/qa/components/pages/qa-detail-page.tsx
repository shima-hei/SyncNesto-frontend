"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeftIcon, PencilIcon } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import {
  InspectorFormRegistration,
  useInspectorFormGuard,
} from "@/components/shared/detail/inspector-form-guard";
import { StatusIndicator } from "@/components/shared/display/status-badge";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { LoadingState } from "@/components/shared/feedback/loading-state";
import { MarkdownPreview } from "@/components/shared/forms/markdown-textarea";
import { PageHeader } from "@/components/shared/layout/page-header";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/providers/auth-provider";
import {
  canCreateQa,
  canLinkQaRequirement,
  canManageQa,
  canViewRequirement,
} from "@/features/auth/utils/authorization";
import { RequirementTargetCommentsSection } from "@/features/requirements/components/sections/requirement-target-comments-section";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { useListNavigation } from "@/hooks/use-list-navigation";
import { isVersionConflictError } from "@/lib/api/conflict";
import {
  acceptQaItemProjectsProjectIdQaItemsQaIdAcceptPost as acceptQaItem,
  returnQaItemProjectsProjectIdQaItemsQaIdReturnPost as returnQaItem,
  reopenQaItemProjectsProjectIdQaItemsQaIdReopenPost as reopenQaItem,
  withdrawQaItemProjectsProjectIdQaItemsQaIdWithdrawPost as withdrawQaItem,
} from "@/lib/api/generated/qa/qa";
import type { QaItemRead } from "@/lib/api/generated/model";

import { useQaItem } from "../../hooks/use-qa-item";
import {
  QA_STATUS_LABELS,
  QA_STATUS_TONES,
  QA_VISIBILITY_LABELS,
  qaListHref,
} from "../../lib/qa";
import { qaKeys } from "../../lib/qa-keys";
import { QaEditForm } from "../forms/qa-edit-form";
import {
  QaActionDialog,
  type QaActionRequest,
} from "../sections/qa-action-dialog";
import { QaActivity } from "../sections/qa-activity";
import { QaAnswerSection } from "../sections/qa-answer-section";
import { QaAttributes } from "../sections/qa-attributes";
import { QaRelatedWork } from "../sections/qa-related-work";

export function QaDetailPage({
  projectId,
  qaId,
}: {
  projectId: number;
  qaId: number;
}) {
  const query = useQaItem(projectId, qaId);
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const { user } = useAuth();
  const cache = useQueryClient();
  const guard = useInspectorFormGuard();
  const { returnTo } = useListNavigation(qaListHref(projectId));
  const [editing, setEditing] = useState(false);
  // 編集を終えたら、再び表示した「編集」へフォーカスを戻す。
  const refocusEdit = useRef(false);
  const stopEditing = () => {
    refocusEdit.current = true;
    setEditing(false);
  };
  const [action, setAction] = useState<QaActionRequest | null>(null);

  if (query.error)
    return (
      <DataLoadError
        error={query.error}
        resourceName="Q&A"
        isRetrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  const item = query.data;
  if (!item) return <LoadingState message="Q&Aを読み込み中です。" />;

  const canWrite = canCreateQa(currentProjectRole);
  const canManage = canManageQa(currentProjectRole);
  const isAsker = item.asker?.id === user?.id;
  const askerOrManager = canWrite && (isAsker || canManage);
  const permissions = {
    canEditQuestion: askerOrManager,
    canManage,
    canLinkRequirement: canLinkQaRequirement(currentProjectRole),
  };
  const canEdit =
    permissions.canEditQuestion ||
    permissions.canManage ||
    permissions.canLinkRequirement;

  const refresh = async (saved?: QaItemRead) => {
    if (saved) cache.setQueryData(qaKeys.detail(projectId, qaId), saved);
    await cache.invalidateQueries({ queryKey: qaKeys.all(projectId) });
  };
  const run = (call: (version: number) => Promise<QaItemRead>) => async () => {
    try {
      // ダイアログを開いた後に読み直した場合も、送信時点の最新版で操作する。
      const latest =
        cache.getQueryData<QaItemRead>(qaKeys.detail(projectId, qaId)) ?? item;
      await refresh(await call(latest.version));
    } catch (error) {
      // 版が古い場合は最新を読み直し、内容を確かめてからもう一度操作してもらう。
      if (isVersionConflictError(error)) await refresh();
      throw error;
    }
  };
  const open =
    item.status === "awaiting_answer" ||
    item.status === "awaiting_confirmation";
  const actions: {
    key: string;
    label: string;
    primary?: boolean;
    request: QaActionRequest;
  }[] = [];
  if (
    item.status === "awaiting_confirmation" &&
    canWrite &&
    (isAsker || canManage)
  )
    actions.push({
      key: "accept",
      label: "了承して解決",
      primary: true,
      request: {
        title: "回答を了承しますか？",
        description: isAsker
          ? "Q&Aを解決済みにします。"
          : "質問者に代わって解決済みにします。理由を残してください。",
        label: "理由",
        submitLabel: "了承する",
        required: !isAsker,
        run: (reason) =>
          run((version) =>
            acceptQaItem(projectId, qaId, { version, reason: reason || null }),
          )(),
      },
    });
  if (item.status === "awaiting_confirmation" && askerOrManager)
    actions.push({
      key: "return",
      label: "差し戻す",
      request: {
        title: "回答を差し戻しますか？",
        description:
          "回答待ちに戻し、追加で確認したい内容をコメントとして残します。",
        label: "追加の質問・差し戻しの理由",
        submitLabel: "差し戻す",
        required: true,
        run: (comment) =>
          run((version) =>
            returnQaItem(projectId, qaId, { version, comment }),
          )(),
      },
    });
  if (open && askerOrManager)
    actions.push({
      key: "withdraw",
      label: "取り下げ",
      request: {
        title: "質問を取り下げますか？",
        description:
          "回答が不要になった質問を取り下げます。あとで再開できます。",
        label: "取り下げの理由",
        submitLabel: "取り下げる",
        required: true,
        run: (reason) =>
          run((version) =>
            withdrawQaItem(projectId, qaId, { version, reason }),
          )(),
      },
    });
  if (!open && askerOrManager)
    actions.push({
      key: "reopen",
      label: "再開",
      request: {
        title: "質問を再開しますか？",
        description: "回答待ちに戻します。これまでの回答は残ります。",
        label: "再開の理由",
        submitLabel: "再開する",
        required: false,
        run: (reason) =>
          run((version) =>
            reopenQaItem(projectId, qaId, { version, reason: reason || null }),
          )(),
      },
    });

  return (
    <InspectorFormRegistration value={guard.register}>
      <div className="@container flex min-w-0 flex-col gap-4">
        <Link
          href={returnTo}
          className="inline-flex w-fit items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ArrowLeftIcon className="size-4" aria-hidden />
          Q&A一覧へ戻る
        </Link>
        <PageHeader
          title={item.title}
          metadata={
            <span className="flex flex-wrap items-center gap-2 text-sm">
              <span className="tabular-nums text-muted-foreground">
                {item.qa_code}
              </span>
              <StatusIndicator tone={QA_STATUS_TONES[item.status]}>
                {QA_STATUS_LABELS[item.status]}
              </StatusIndicator>
              <span className="text-muted-foreground">
                {QA_VISIBILITY_LABELS[item.visibility]}
              </span>
            </span>
          }
          actions={
            actions.length ? (
              <div className="flex flex-wrap gap-2">
                {actions.map(({ key, label, primary, request }) => (
                  <Button
                    key={key}
                    type="button"
                    variant={primary ? "default" : "outline"}
                    onClick={() => setAction(request)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            ) : null
          }
        />
        <div className="grid min-w-0 grid-cols-1 gap-6 @5xl:grid-cols-[minmax(0,1fr)_minmax(22rem,28rem)]">
          <div className="grid min-w-0 grid-cols-1 content-start gap-6">
            <section
              aria-labelledby="qa-question"
              className="grid grid-cols-1 gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="qa-question" className="text-base font-semibold">
                  質問
                </h2>
                {canEdit && !editing ? (
                  <Button
                    ref={(node) => {
                      if (!node || !refocusEdit.current) return;
                      refocusEdit.current = false;
                      node.focus();
                    }}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditing(true)}
                  >
                    <PencilIcon data-icon="inline-start" />
                    編集
                  </Button>
                ) : null}
              </div>
              {editing ? (
                <QaEditForm
                  projectId={projectId}
                  item={item}
                  permissions={permissions}
                  onSaved={async (saved) => {
                    stopEditing();
                    await refresh(saved);
                  }}
                  onCancel={() => {
                    if (guard.allowLeave()) stopEditing();
                  }}
                />
              ) : (
                <>
                  <QaAttributes projectId={projectId} item={item} />
                  {item.question.trim() ? (
                    <MarkdownPreview
                      value={item.question}
                      className="min-h-0"
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      質問内容はありません。
                    </p>
                  )}
                </>
              )}
            </section>
            <QaAnswerSection
              projectId={projectId}
              item={item}
              canWrite={canWrite}
              userId={user?.id}
              onSaved={refresh}
            />
          </div>
          <div className="grid min-w-0 grid-cols-1 content-start gap-6">
            <QaRelatedWork
              projectId={projectId}
              item={item}
              involved={
                canWrite &&
                (isAsker || item.answerer?.id === user?.id || canManage)
              }
            />
            <QaActivity
              projectId={projectId}
              item={item}
              canComment={canWrite}
            />
            {/* 廃止した未決事項（OI-003）へのレビューコメントを、移行先で閲覧だけできる。 */}
            {item.legacy_open_issue_id &&
            canViewRequirement(currentProjectRole) ? (
              <RequirementTargetCommentsSection
                projectId={projectId}
                targetType="open_issue"
                targetId={item.legacy_open_issue_id}
                title={`移行元の未決事項（${item.legacy_open_issue_code ?? ""}）へのコメント`}
                canComment={false}
              />
            ) : null}
          </div>
        </div>
      </div>
      <QaActionDialog request={action} onClose={() => setAction(null)} />
    </InspectorFormRegistration>
  );
}

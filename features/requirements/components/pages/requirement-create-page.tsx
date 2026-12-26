"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/layout/page-header";
import Link from "next/link";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { canCreateRequirement } from "@/features/auth/utils/authorization";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";

import { RequirementForm } from "../forms/requirement-form";
import {
  getDuplicatedRequirementFormValues,
  initialRequirementValues,
  requirementCreateScope,
} from "../../constants/requirement-form";
import { useCreateRequirement } from "../../hooks/use-create-requirement";
import { useRequirement } from "../../hooks/use-requirement";

type RequirementCreatePageProps = {
  projectId: number;
  documentId: number;
  duplicateFromRequirementId?: number | null;
  initialSectionId?: number | null;
};

export function RequirementCreatePage({
  projectId,
  documentId,
  duplicateFromRequirementId,
  initialSectionId,
}: RequirementCreatePageProps) {
  const role = useCurrentProjectRole(projectId);
  const canCreate = canCreateRequirement(role.currentProjectRole);
  const scope = requirementCreateScope(
    projectId,
    documentId,
    duplicateFromRequirementId,
  );
  const { createRequirement, isPending, error } = useCreateRequirement(
    projectId,
    documentId,
  );
  const {
    requirement: duplicateSource,
    isLoading: isDuplicateSourceLoading,
    error: duplicateSourceError,
    refetch,
    isFetching,
  } = useRequirement(projectId, duplicateFromRequirementId ?? 0, {
    enabled: canCreate && Boolean(duplicateFromRequirementId),
  });
  const baseInitialValues = duplicateSource
    ? getDuplicatedRequirementFormValues(duplicateSource)
    : initialRequirementValues;
  const initialValues = {
    ...baseInitialValues,
    sectionId: initialSectionId
      ? String(initialSectionId)
      : baseInitialValues.sectionId,
  };

  if (role.isLoading || isDuplicateSourceLoading) {
    return <RequirementCreateSkeleton />;
  }

  if (role.error && !role.currentProjectRole)
    return (
      <DataLoadError
        resourceName="案件ロール"
        error={role.error}
        onRetry={() => void role.refetch()}
        isRetrying={role.isFetching}
      />
    );
  if (!canCreate) {
    return (
      <div className="space-y-3">
        <p role="alert">要件を作成する権限がありません。</p>
        <Link
          className="underline"
          href={`/projects/joined/${projectId}/requirements/${documentId}?tab=requirements`}
        >
          要件一覧へ戻る
        </Link>
      </div>
    );
  }
  if (duplicateSourceError && !duplicateSource)
    return (
      <DataLoadError
        resourceName="複製元の要件"
        error={duplicateSourceError}
        onRetry={() => void refetch()}
        isRetrying={isFetching}
      />
    );

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title={duplicateSource ? "要件を複製" : "要件を作成"}
        description={
          duplicateSource
            ? `複製元は${duplicateSource.requirement_code}です。新しい要件として登録し、承認・履歴・関連は引き継ぎません。`
            : "まず要件名と内容を記入し、分類や担当者は後から設定できます。"
        }
      />
      <RequirementForm
        key={scope}
        projectId={projectId}
        documentId={documentId}
        mode="create"
        initialValues={initialValues}
        initialOwner={duplicateSource?.owner ?? null}
        draftScope={scope}
        isPending={isPending}
        error={error}
        onSubmit={createRequirement}
      />
    </div>
  );
}

function RequirementCreateSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-96 w-full max-w-4xl" />
    </div>
  );
}

"use client";

import { useState } from "react";
import type { RequirementDocumentRead } from "@/lib/api/generated/model";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/layout/page-header";
import { createDraftScope } from "@/lib/draft/draft-key";

import { getRequirementDocumentFormValues } from "../../constants/requirement-form";
import { useRequirementDocument } from "../../hooks/use-requirement-document";
import { useUpdateRequirementDocument } from "../../hooks/use-update-requirement-document";
import { RequirementDocumentForm } from "../forms/requirement-document-form";

type RequirementDocumentEditPageProps = {
  projectId: number;
  documentId: number;
};

export function RequirementDocumentEditPage({
  projectId,
  documentId,
}: RequirementDocumentEditPageProps) {
  const { document, isLoading, error } = useRequirementDocument(
    projectId,
    documentId,
  );
  if (isLoading) {
    return <RequirementDocumentEditSkeleton />;
  }

  if (error || !document) {
    return (
      <div className="text-sm text-muted-foreground">
        要件定義書を取得できませんでした。
      </div>
    );
  }

  return (
    <RequirementDocumentEditor
      key={`${projectId}:${documentId}`}
      projectId={projectId}
      initial={document}
    />
  );
}

function RequirementDocumentEditor({
  projectId,
  initial,
}: {
  projectId: number;
  initial: RequirementDocumentRead;
}) {
  // A background refresh must not replace input or advance its edit version.
  const [document, setDocument] = useState(initial);
  const documentId = document.id;
  const {
    updateRequirementDocument,
    conflictCurrent,
    resetConflict,
    isPending,
    error: updateError,
  } = useUpdateRequirementDocument(projectId, documentId);

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader title="要件定義書編集" description={document.title} />
      <RequirementDocumentForm
        key={document.version}
        projectId={projectId}
        overviewHref={`/projects/joined/${projectId}`}
        mode="update"
        initialValues={getRequirementDocumentFormValues(document)}
        draftScope={createDraftScope(
          "requirements",
          "documents",
          "update",
          projectId,
          documentId,
        )}
        draftResourceId={documentId}
        sourceVersion={document.version}
        conflictVersion={conflictCurrent?.version}
        initialUsers={{
          author: document.author ?? null,
          reviewer: document.reviewer ?? null,
          approver: document.approver ?? null,
        }}
        isPending={isPending}
        error={updateError}
        conflictValues={
          conflictCurrent
            ? getRequirementDocumentFormValues(conflictCurrent)
            : null
        }
        onCloseConflict={resetConflict}
        onResolveConflict={(values) => {
          if (!conflictCurrent) {
            return Promise.resolve();
          }

          return updateRequirementDocument(
            values,
            conflictCurrent.version,
          ).then(setDocument);
        }}
        onSubmit={(values) =>
          updateRequirementDocument(values, document.version).then(setDocument)
        }
      />
    </div>
  );
}

function RequirementDocumentEditSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-96 w-full max-w-3xl" />
    </div>
  );
}

"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { getConflictCurrent } from "@/lib/api/conflict";
import type { RequirementDocumentRead } from "@/lib/api/generated/model";
import {
  useUpdateRequirementDocumentProjectsProjectIdRequirementDocumentsDocumentIdPatch,
  readRequirementDocumentProjectsProjectIdRequirementDocumentsDocumentIdGet as readCurrent,
  updateRequirementDocumentProjectsProjectIdRequirementDocumentsDocumentIdPatch as saveChanges,
} from "@/lib/api/generated/requirements/requirements";
import { getRequirementDocumentFormValues } from "../constants/requirement-form";
import {
  hasRequirementChanges,
  requirementChanges,
} from "../lib/requirement-edit";

import { REQUIREMENT_MESSAGES } from "../constants/requirement-messages";
import {
  invalidateRequirementChangeLogs,
  invalidateRequirementDocumentList,
  setRequirementDocumentDetailCache,
} from "../lib/requirement-cache";
import { toRequirementDocumentUpdate } from "../lib/requirement-mappers";
import type { RequirementDocumentFormValues } from "../types/requirement-document-form";

export function useUpdateRequirementDocument(
  projectId: number,
  documentId: number,
) {
  const queryClient = useQueryClient();
  const [conflictCurrent, setConflictCurrent] =
    useState<RequirementDocumentRead | null>(null);
  const updateDocumentMutation =
    useUpdateRequirementDocumentProjectsProjectIdRequirementDocumentsDocumentIdPatch(
      {
        mutation: {
          mutationFn: ({ projectId, documentId, data }) =>
            hasRequirementChanges(data)
              ? saveChanges(projectId, documentId, data)
              : readCurrent(projectId, documentId),
          onSuccess: async (document, { data }) => {
            setConflictCurrent(null);
            setRequirementDocumentDetailCache(
              queryClient,
              projectId,
              documentId,
              document,
            );
            await Promise.all([
              queryClient.invalidateQueries({
                queryKey: ["project-objectives"],
              }),
              invalidateRequirementDocumentList(queryClient, projectId),
              invalidateRequirementChangeLogs(queryClient, projectId),
            ]);
            if (hasRequirementChanges(data))
              toast.success(REQUIREMENT_MESSAGES.document.updateSuccess);
            else toast.info("変更がないため、最新の内容を読み込みました。");
          },
          onError: (error) => {
            const current = getConflictCurrent<RequirementDocumentRead>(error);

            if (current) {
              setConflictCurrent(current);
              toast.error(REQUIREMENT_MESSAGES.conflict);
              return;
            }

            toast.error(REQUIREMENT_MESSAGES.document.updateError);
          },
        },
      },
    );

  const updateRequirementDocument = async (
    values: RequirementDocumentFormValues,
    base: RequirementDocumentRead,
  ) => {
    return updateDocumentMutation.mutateAsync({
      projectId,
      documentId,
      data: requirementChanges(
        toRequirementDocumentUpdate(
          getRequirementDocumentFormValues(base),
          base.version,
        ),
        toRequirementDocumentUpdate(values, base.version),
      ),
    });
  };

  const resetConflict = () => {
    setConflictCurrent(null);
  };

  return {
    updateRequirementDocument,
    conflictCurrent,
    resetConflict,
    isConflict: Boolean(conflictCurrent),
    isPending: updateDocumentMutation.isPending,
    error: updateDocumentMutation.error,
  };
}

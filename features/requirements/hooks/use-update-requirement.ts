"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { getConflictCurrent } from "@/lib/api/conflict";
import type { RequirementRead } from "@/lib/api/generated/model";
import {
  useUpdateRequirementProjectsProjectIdRequirementsRequirementIdPatch,
  readRequirementProjectsProjectIdRequirementsRequirementIdGet as readCurrent,
  updateRequirementProjectsProjectIdRequirementsRequirementIdPatch as saveChanges,
} from "@/lib/api/generated/requirements/requirements";
import { getRequirementFormValues } from "../constants/requirement-form";
import {
  hasRequirementChanges,
  requirementChanges,
} from "../lib/requirement-edit";

import { REQUIREMENT_MESSAGES } from "../constants/requirement-messages";
import {
  invalidateRequirementChangeLogs,
  invalidateRequirementList,
  invalidateRequirementSummary,
  setRequirementDetailCache,
} from "../lib/requirement-cache";
import { toRequirementUpdate } from "../lib/requirement-mappers";
import type { RequirementFormValues } from "../types/requirement-form";

export function useUpdateRequirement(projectId: number, requirementId: number) {
  const queryClient = useQueryClient();
  const [conflictCurrent, setConflictCurrent] =
    useState<RequirementRead | null>(null);
  const updateRequirementMutation =
    useUpdateRequirementProjectsProjectIdRequirementsRequirementIdPatch({
      mutation: {
        mutationFn: ({ projectId, requirementId, data }) =>
          hasRequirementChanges(data)
            ? saveChanges(projectId, requirementId, data)
            : readCurrent(projectId, requirementId),
        onSuccess: async (requirement, { data }) => {
          setConflictCurrent(null);
          setRequirementDetailCache(
            queryClient,
            projectId,
            requirementId,
            requirement,
          );
          await Promise.all([
            invalidateRequirementList(queryClient, projectId),
            invalidateRequirementSummary(queryClient, projectId, requirementId),
            invalidateRequirementChangeLogs(queryClient, projectId),
          ]);
          if (hasRequirementChanges(data))
            toast.success(REQUIREMENT_MESSAGES.requirement.updateSuccess);
          else toast.info("変更がないため、最新の内容を読み込みました。");
        },
        onError: (error) => {
          const current = getConflictCurrent<RequirementRead>(error);

          if (current) {
            setConflictCurrent(current);
            toast.error(REQUIREMENT_MESSAGES.conflict);
            return;
          }

          toast.error(REQUIREMENT_MESSAGES.requirement.updateError);
        },
      },
    });

  const updateRequirement = async (
    values: RequirementFormValues,
    base: RequirementRead,
  ) => {
    return updateRequirementMutation.mutateAsync({
      projectId,
      requirementId,
      data: requirementChanges(
        toRequirementUpdate(getRequirementFormValues(base), base.version),
        toRequirementUpdate(values, base.version),
      ),
    });
  };

  const resetConflict = () => {
    setConflictCurrent(null);
  };

  return {
    updateRequirement,
    conflictCurrent,
    resetConflict,
    isConflict: Boolean(conflictCurrent),
    isPending: updateRequirementMutation.isPending,
    error: updateRequirementMutation.error,
  };
}

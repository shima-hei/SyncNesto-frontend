"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";

import { getConflictCurrent } from "@/lib/api/conflict";
import type { UserRead } from "@/lib/api/generated/model";
import { useUpdateUserUsersUserIdPatch } from "@/lib/api/generated/users/users";

import { USER_MESSAGES } from "../constants/user-messages";
import { invalidateUserList, setUserDetailCache } from "../lib/user-cache";
import { toUserUpdate } from "../lib/user-mappers";
import type { UserFormValues } from "../types/user-form";

export function useUpdateUser(userId: number) {
  const queryClient = useQueryClient();
  const [conflictCurrent, setConflictCurrent] = useState<UserRead | null>(null);
  const updateUserMutation = useUpdateUserUsersUserIdPatch({
    mutation: {
      retry: false,
      onSuccess: async (user) => {
        setConflictCurrent(null);
        setUserDetailCache(queryClient, userId, user);
        toast.success(USER_MESSAGES.updateSuccess);
        await invalidateUserList(queryClient);
        await queryClient.invalidateQueries({
          queryKey: ["system-management"],
        });
      },
      onError: (error) => {
        const current = getConflictCurrent<UserRead>(error);

        setConflictCurrent(current);
        if (current) {
          toast.error(USER_MESSAGES.conflict);
          return;
        }

        if (mutationFailure(error) !== "unknown")
          toast.error(USER_MESSAGES.updateError);
      },
    },
  });

  const updateUser = async (values: UserFormValues, version: number) => {
    return updateUserMutation.mutateAsync({
      userId,
      data: toUserUpdate(values, version),
    });
  };

  const resetConflict = () => {
    setConflictCurrent(null);
  };

  return {
    updateUser,
    conflictCurrent,
    resetConflict,
    isConflict: Boolean(conflictCurrent),
    isPending: updateUserMutation.isPending,
    error: updateUserMutation.error,
  };
}

"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/providers/auth-provider";
import {
  readMyWaitingHomeWaitingGet as readWaiting,
  readMyWorkHomeMyWorkGet as readMyWork,
} from "@/lib/api/generated/home/home";
import type {
  ReadMyWaitingHomeWaitingGetParams,
  ReadMyWorkHomeMyWorkGetParams,
} from "@/lib/api/generated/model";

// 業務の変更後はHOMEと同じ["home"]で読み直す。
const queryOptions = {
  staleTime: 30_000,
  refetchInterval: 60_000,
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: true,
  placeholderData: keepPreviousData,
};

export function useTimezone() {
  const [timezone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  return timezone;
}

export function useMyWork(
  params: ReadMyWorkHomeMyWorkGetParams,
  enabled = true,
) {
  const { user } = useAuth();
  return useQuery({
    ...queryOptions,
    queryKey: ["home", user?.id, "my-work", params],
    queryFn: ({ signal }) => readMyWork(params, { signal }),
    enabled: Boolean(user) && enabled,
  });
}

export function useWaiting(params: ReadMyWaitingHomeWaitingGetParams) {
  const { user } = useAuth();
  return useQuery({
    ...queryOptions,
    queryKey: ["home", user?.id, "waiting", params],
    queryFn: ({ signal }) => readWaiting(params, { signal }),
    enabled: Boolean(user),
  });
}

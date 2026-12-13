"use client";

import { useDraftLeaveGuard } from "@/components/shared/navigation/use-draft-leave-guard";

export function useApprovalDraftGuard(dirty: boolean) {
  return useDraftLeaveGuard(
    dirty,
    "例外理由や判断メモをまだ保存していません。移動すると入力が失われます。",
  );
}

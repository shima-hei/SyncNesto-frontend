"use client";

import { useDraftLeaveGuard } from "@/components/shared/navigation/use-draft-leave-guard";

export function useApprovalDraftGuard(dirty: boolean, pending = false) {
  return useDraftLeaveGuard(
    dirty,
    "移動すると、判断内容や取消理由など、保存前の入力が失われます。",
    pending,
  );
}

import { ApiError } from "@/lib/api/error";
import type { ScreenListBatch } from "@/lib/api/generated/model";
import { saveScreenListEdits } from "./workspace";

export type ScreenListFailure = {
  request: ScreenListBatch;
  message: string;
  status?: number;
  unknown: boolean;
};

export function isUncertainScreenSave(error: Error | undefined) {
  return Boolean(
    error &&
    (!(error instanceof ApiError) ||
      error.status === 408 ||
      error.status >= 500),
  );
}

export const screenSaveCheckMessage =
  "送信結果を確認できませんでした。同じ内容で再試行してください。";

export async function saveScreenListRows(
  projectId: number,
  requests: ScreenListBatch[],
) {
  const failed: ScreenListFailure[] = [];
  const savedIds: number[] = [];
  for (const request of requests) {
    try {
      const saved = await saveScreenListEdits(projectId, request);
      savedIds.push(...saved.map((row) => row.id));
    } catch (error) {
      failed.push({
        request,
        status: error instanceof ApiError ? error.status : undefined,
        unknown: isUncertainScreenSave(
          error instanceof Error ? error : new Error(),
        ),
        message:
          error instanceof Error ? error.message : "保存できませんでした。",
      });
    }
  }
  return { failed, saved: requests.length - failed.length, savedIds };
}

import type { ScreenListBatch } from "@/lib/api/generated/model";
import { saveScreenListEdits } from "./workspace";

export type ScreenListFailure = { request: ScreenListBatch; message: string };

export async function saveScreenListRows(
  projectId: number,
  requests: ScreenListBatch[],
) {
  const failed: ScreenListFailure[] = [];
  for (const request of requests) {
    try {
      await saveScreenListEdits(projectId, request);
    } catch (error) {
      failed.push({
        request,
        message:
          error instanceof Error ? error.message : "保存できませんでした。",
      });
    }
  }
  return { failed, saved: requests.length - failed.length };
}

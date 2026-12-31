import { TENANT_SELECTION_PREFIX } from "@/lib/tenants/selection-key";
import { DRAFT_STORAGE_PREFIX } from "./draft-key";

const userKeys = (userId: number) =>
  Object.keys(window.localStorage).filter((key) =>
    key.startsWith(`${DRAFT_STORAGE_PREFIX}:user:${userId}:`),
  );

/** 入力内容を持つ下書きがあるか。復元先の版だけを覚えた記録は数えない。 */
export const hasBrowserDrafts = (userId: number) =>
  userKeys(userId).some((key) => !key.endsWith(":last-draft-version"));

/** 下書きと、このタブに残した保存待ちの入力を消す。組織の選択は次回も使うため残す。 */
export function removeBrowserDrafts(userId: number) {
  for (const key of userKeys(userId)) window.localStorage.removeItem(key);
  for (const key of Object.keys(window.sessionStorage))
    if (!key.startsWith(TENANT_SELECTION_PREFIX))
      window.sessionStorage.removeItem(key);
}

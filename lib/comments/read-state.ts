import { dataLoadFailure } from "@/lib/messages/api-error-message";

// 再取得が拒否された後は、キャッシュに残った本文や件数を参照させない。
export function commentReadState<T>(query: { data?: T[]; error: unknown }) {
  const unavailable =
    !!query.error &&
    (!query.data || !dataLoadFailure("コメント", query.error).canRetry);
  return {
    unavailable,
    comments: unavailable ? [] : (query.data ?? []),
  };
}

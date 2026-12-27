/** 依頼先の承認を別の人が記録したことを、版履歴と依頼一覧で同じ文にする。 */
export function proxyApprovalSummary({
  reviewer_name,
  recorded_by_name,
}: {
  reviewer_name: string;
  recorded_by_name: string;
}) {
  return `${reviewer_name}さんの承認を、${recorded_by_name}さんが代理で記録`;
}

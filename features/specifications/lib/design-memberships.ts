export const changedMembershipMessage =
  "新しい所属が追加されています。一覧で対象を確認してから、置き換えをやり直してください。";

export function hasUnconfirmedMembershipRemoval(
  current: readonly string[],
  confirmed: readonly string[],
  destination: string,
) {
  return current.some((id) => id !== destination && !confirmed.includes(id));
}

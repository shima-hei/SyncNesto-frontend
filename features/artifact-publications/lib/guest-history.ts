export type HistoryTab = "grants" | "decisions";

export function guestHistoryScope(projectId: number) {
  return "guest-history:" + projectId;
}

// This is a history-entry key, not a route. Never store a title or a guest name.
export function guestHistoryKey(
  participationId: string,
  tab: HistoryTab,
  page: number,
  rowId: string,
) {
  return [participationId, tab, page, rowId].join("/");
}

export function guestHistoryTarget(
  key: string,
  rows: readonly { id: string }[],
) {
  const [id, tab, rawPage, rowId, extra] = key.split("/");
  const page = Number(rawPage);
  if (
    !rowId ||
    extra !== undefined ||
    (tab !== "grants" && tab !== "decisions") ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 2147483647 ||
    !rows.some((row) => row.id === id)
  )
    return;
  return { id, tab, page } as const;
}

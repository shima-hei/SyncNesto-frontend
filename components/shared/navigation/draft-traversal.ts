export function draftTraversal(
  event: NavigateEvent,
  current: Location,
  approval?: object,
) {
  if (
    event.navigationType !== "traverse" ||
    !event.cancelable ||
    event.defaultPrevented ||
    (approval !== undefined && event.info === approval) ||
    !event.destination.sameDocument ||
    !event.destination.key
  )
    return;

  const url = new URL(event.destination.url);
  // ページ内の目次移動ではフォームが残る。
  if (url.pathname === current.pathname && url.search === current.search)
    return;
  return { url, entryKey: event.destination.key };
}

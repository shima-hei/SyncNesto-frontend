// Only a primary click that replaces this tab can discard a draft.
export function sameTabLink(event: MouseEvent) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.shiftKey ||
    !(event.target instanceof Element)
  )
    return;
  const link = event.target.closest<HTMLAnchorElement>("a[href]");
  if (
    !link ||
    link.hasAttribute("download") ||
    (link.target && link.target !== "_self")
  )
    return;
  const destination = new URL(link.href);
  if (destination.href === window.location.href) return;
  const local =
    destination.origin === window.location.origin &&
    destination.pathname === window.location.pathname;
  return { link, destination, local };
}

export type DesignTarget = "table" | "item";

export function designTargetHref(
  path: string,
  target: DesignTarget,
  id: string,
) {
  const url = new URL(path, "https://syncnesto.invalid");
  const params = url.searchParams;
  if (target === "item") {
    params.delete("table");
    params.delete("tab");
    params.delete("case");
    params.delete("execution");
  }
  params.set(target, id);
  return url.pathname + url.search;
}

import { safeListReturn, withListReturn } from "./list-return";

export function managementReturn(source: string, list: string) {
  const safe = safeListReturn(source, list);
  const params = new URLSearchParams(safe.split("?")[1]);
  const allowed = new URLSearchParams();
  for (const key of [
    "q",
    "page",
    "listSort",
    "status",
    "active",
    "membership",
  ]) {
    const value = params.get(key);
    if (value) allowed.set(key, value);
  }
  return allowed.size ? list + "?" + allowed : list;
}

export function managementHref(href: string, list: string, returnTo: string) {
  return returnTo === list ? href : withListReturn(href, returnTo);
}

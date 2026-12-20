"use client";

import type { RefObject } from "react";
import { useListReturnFocus } from "./use-list-return-focus";

// A resource can occur in several sections on one page. Include the location
// in the key so that Back returns to the exact link the user followed.
export function useListReturnLinks(
  root: RefObject<HTMLElement | null>,
  scope: string,
  ready: boolean,
  anchorPrefix?: string,
) {
  const remember = useListReturnFocus(root, scope, ready, anchorPrefix);
  return (key: string) => ({
    "data-list-return": key,
    onNavigate: () => remember(key),
  });
}

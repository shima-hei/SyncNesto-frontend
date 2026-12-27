"use client";

import { useRef } from "react";

// A controlled dialog shared by table rows has no single DialogTrigger.
export function useDialogReturnFocus() {
  const trigger = useRef<HTMLElement | null>(null);

  function remember(element: HTMLElement) {
    trigger.current = element;
  }

  function onCloseAutoFocus(event: Event) {
    const target = trigger.current;
    trigger.current = null;
    if (!target?.isConnected || target.matches(":disabled")) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
  }

  return { remember, onCloseAutoFocus };
}

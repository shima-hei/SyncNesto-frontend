"use client";

import Link from "next/link";
import type { HTMLAttributes } from "react";

type Props = Omit<HTMLAttributes<HTMLElement>, "onClick"> & {
  href?: string;
  active: boolean;
  onSelectItem: (multiple: boolean) => void;
  onOpen?: () => void;
};

export function DesignTreeItem({
  href,
  active,
  onSelectItem,
  onOpen,
  onKeyDown,
  ...props
}: Props) {
  if (!href) {
    return (
      <button
        {...props}
        type="button"
        aria-pressed={active}
        onClick={(event) => onSelectItem(event.shiftKey)}
        onDoubleClick={onOpen}
        onKeyDown={onKeyDown}
      />
    );
  }
  return (
    <Link
      {...props}
      href={href}
      prefetch={false}
      aria-current={active ? "page" : undefined}
      onNavigate={(event) => {
        // Keep the workspace's departure guard and scroll behavior for this tab.
        event.preventDefault();
        onSelectItem(false);
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (
          event.key === " " &&
          !event.defaultPrevented &&
          !event.altKey &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.shiftKey
        ) {
          event.preventDefault();
          if (!event.repeat) event.currentTarget.click();
        }
      }}
    />
  );
}
